import type {Town,Point,BuildingInfo} from '../shared/types'
import {basis,siteOf} from '../shared/roof-basis'
import {pantheonPlan} from './pantheon'
import {worship,cultural,masonry} from './assembly'
import {structuralShafts} from './structural-shafts'

// A landmark can consist of hundreds of individually mapped courses,
// roofs, towers and decks. Read the assembly once, before drawing any part.
// The rules refer to geometry and building use, never a list of addresses.
export type Detail={
  use:'sanctuary'|'tower'|'monument'|'hall'|'keep'|'structure'
  form?:'dome'|'pyramidal'|'gabled'|'barrel'|'hipped'|'mansard'
  hall?:'wing'|'pavilion'|'drum'|'dome'|'lantern'|'ridge'
  gilded?:boolean
  capColour?:number
  rise?:number
  pointed?:boolean
  colonnades?:number[]
  shaft?:boolean
  clock?:boolean
  dialPanel?:boolean
  foundation?:boolean
  structure?:'chimney'|'mast'
  spire?:boolean
  taper?:{low:number;scale:number}
  stem?:number
  alabaster?:boolean
  onion?:boolean
  hallHeight?:number
  tracery?:boolean
}
const cache=new WeakMap<Town,Map<number,Detail>>()
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)

function measure(i:number,ring:Point[],info:BuildingInfo){
  let area=0,perimeter=0
  let prev=ring[ring.length-1]
  for(const p of ring){
    area+=p.x*prev.y-p.y*prev.x
    perimeter+=distance(p,prev)
    prev=p
  }
  const {c,s,u0,u1,v0,v1}=basis(ring)
  const x=(c*(u1+u0)-s*(v1+v0))/2,y=(s*(u1+u0)+c*(v1+v0))/2
  const width=Math.min(u1-u0,v1-v0),length=Math.max(u1-u0,v1-v0)
  const k=2*Math.PI*Math.abs(area)/(perimeter*perimeter||1)
  const round=k>.855&&length<1.25*width&&ring.length>=6
  const top=info.height??(info.levels??0)*3.3,base=info.base??0
  return {i,x,y,width,length,round,n:ring.length,top,base,rise:top-base,info}
}
type Part=ReturnType<typeof measure>
const above=(p:Part,q:Part)=>q.top>p.top+.5&&q.width>=p.width*.77&&
  distance(p,q)<Math.max(1.25,p.width*.15)
const landmark=/^(tower|monument|memorial|historic|attraction|castle|lighthouse)$/
const coaxial=(p:Part,q:Part)=>distance(p,q)<Math.max(1.25,Math.min(p.width,q.width)*.16)
const isCap=(p:Part)=>p.round&&p.width>3&&p.top>=10&&p.rise>.17*p.width
const hardEvidence=(p:Part)=>!!(p.info.holes?.length||p.info.survey||p.info.levels||p.info.material==='glass')

// A series of progressively smaller outlines can all have min_height=0.
// Treat the exposed intervals as a continuous profile. Never smooth a
// survey, an explicit roof, a non-circular floor or a single setback.
function taper(parts:Part[],result:Map<number,Detail>){
  const volumes=parts.filter(p=>!p.base&&p.round&&p.top>20&&p.width>=2&&!hardEvidence(p))
    .sort((a,b)=>a.top-b.top)
  for(const p of volumes){
    if(p.info.roofShape||p.top<p.width*2.2)continue
    const column=volumes.filter(q=>coaxial(p,q))
    if(column.length<3)continue
    const i=column.indexOf(p),prev=column[i-1],next=column[i+1]
    if(!prev||!next||prev.width<p.width*.98||next.width>=p.width*.98||
       next.width<p.width*.48||p.top-prev.top<2||next.top-p.top<2)continue
    const detail=result.get(p.i)
    if(!detail)continue
    detail.taper={low:prev.top,scale:next.width/p.width}
    detail.shaft=true
    delete detail.form
    delete detail.rise
  }
}

// Look for a family of related roofs, not just a cultural POI. A theatre
// can occupy an office block. Require either a supported circular cap, or
// several mapped traditional roof forms on a low, multi-wing complex.
function civicHall(parts:Part[],result:Map<number,Detail>){
  if(parts.length<3||parts.some(p=>p.top>80||(p.info.levels??0)>8||
     (!p.base||p.width>10)&&/^(glass|steel|metal|concrete|curtain_wall)$/.test(p.info.material??'')))return
  const roofs=parts.filter(p=>/^(gabled|hipped|mansard|pyramidal|dome|onion)$/.test(p.info.roofShape??''))
  const supports=new Map<Part,Part>()
  for(const p of parts){
    if(!p.round||!p.base||p.width<5||result.get(p.i)?.form!=='dome')continue
    const drum=parts.find(q=>q.round&&Math.abs(q.top-p.base)<1.5&&q.width>=p.width*.92&&
      q.width<p.width*1.55&&coaxial(p,q))
    if(drum)supports.set(p,drum)
  }
  const caps=[...supports.keys()]
  const grand=caps.length>=2||roofs.some(p=>p.info.roofShape==='dome'&&p.width>12)
  if(!caps.length&&!(roofs.length>=2&&
      (grand||roofs.some(p=>/^(hipped|mansard|pyramidal)$/.test(p.info.roofShape!)))))return
  const wings=parts.filter(p=>!p.base&&!p.round&&p.rise>=10&&p.top<=46&&p.width>=8&&p.length>=16)
  if(!wings.some(p=>p.length>=24&&p.width>=12))return

  // Prefer evidence shared by the caps to a coarse pixel that includes
  // the main roof. Choose the largest eligible sample, independent of order.
  const metal=caps.slice().sort((a,b)=>b.width-a.width||a.x-b.x||a.y-b.y)
    .map(p=>p.info.roofColour??p.info.imageColour)
    .find(c=>c!=null&&((c>>8)&255)>(c>>16)*1.2&&(c&255)>(c>>16)*1.12)
  for(const p of parts){
    const d=result.get(p.i),{info,base,rise,width,length}=p
    if(!d||info.survey||info.holes?.length||(info.levels??0)>4)continue
    const cap=caps.find(c=>supports.get(c)===p)
    if(supports.has(p)){
      d.hall='dome'
      if(!info.roofMaterial&&info.roofColour==null&&metal!=null)d.capColour=metal
    }else if(cap)d.hall=base?'drum':'pavilion'
    else if(p.round&&base&&caps.some(c=>coaxial(c,p)&&width<c.width*.38&&
        base>=c.top-c.rise*.25&&base<=c.top+width*1.5)){
      d.hall='lantern'
      if(!info.roofShape&&!hardEvidence(p)){
        d.form='dome'
        d.rise=Math.min(rise*.56,width*.35)
      }
    }else if(wings.includes(p)){
      d.hall='wing'
      // A long, upper wing nested within lower wings may carry several
      // separate roofs. Fold its exposed edges within its measured height.
      if(!info.roofShape&&!hardEvidence(p)&&grand&&length>width*1.35&&
          parts.some(q=>q!==p&&!q.base&&q.width>width*1.1&&q.top<p.top)&&
          caps.some(q=>q.width>width*.35&&distance(p,q)<width*.55)){
        d.form='mansard'
        d.rise=Math.min(width*.13,rise*.23)
      }
    }else if(grand&&base>=8&&p.n===4&&width>=9&&length>width*1.2&&rise>width*.18&&
        rise<width*1.25&&(!info.roofShape||info.roofShape==='gabled')&&!hardEvidence(p)&&
        wings.some(q=>Math.abs(q.top-base)<rise*.45&&distance(q,p)<q.length*.55)){
      d.hall='ridge'
      if(!info.roofShape){
        d.form='gabled'
        d.rise=Math.min(width*.4,rise*.55)
      }
    }
    if(d.hall&&caps.length>=2)d.gilded=true
  }
}

function classify(parts:Part[],result:Map<number,Detail>,town:Town){
  const root=parts.find(p=>p.i===p.info.group)
  const kind=root?.info.kind??parts.find(p=>p.info.kind)?.info.kind??''
  const high=Math.max(...parts.map(p=>p.top))
  const lanterns=parts.filter(p=>p.round&&p.width>=8&&p.base>0)
  const tall=parts.filter(p=>p.width>1.5&&p.length<22&&p.top>24&&p.rise>p.length*2.2)
  const religious=worship.test(kind)
  // Attraction tags frequently replace the use of a church. In that case
  // require both intersecting raised ridges and a thin projecting pinnacle.
  const ridges=parts.filter(p=>p.n===4&&p.base>12&&p.rise>3&&p.length>1.65*p.width)
  const gothic=kind==='attraction'&&parts.length>=10&&ridges.length>=2&&
    tall.some(p=>p.round&&p.top>60&&p.width<10)
  // Generic tourist labels can obscure the building's purpose. Require
  // corroborating roof geometry before choosing an arcaded facade.
  const domes=parts.filter(p=>p.info.roofShape==='dome'||p.info.roofShape==='onion')
  const domed=landmark.test(kind)&&domes.length>=3&&domes.some(p=>p.width>12)&&
    domes.some(p=>p.base>0)&&high<170&&!parts.some(p=>p.info.material==='glass')
  const sanctuary=religious||gothic||domed
  const type=sanctuary?'sanctuary':cultural.test(kind)?'hall':
    kind==='castle'?'keep':
    kind==='tower'||kind==='lighthouse'||(landmark.test(kind)&&tall.length&&parts.every(p=>p.length<32))?'tower':
    kind==='monument'||kind==='memorial'?'monument':undefined
  const stacked=landmark.test(kind)&&lanterns.length>=4&&high>30&&parts.every(p=>p.length<35)
  const assembly=type??(stacked?'tower':undefined)
  const capGroup=sanctuary&&parts.filter(isCap).length>=3
  const spires=sanctuary?tall.filter(p=>p.round&&p.width>=2&&p.top>42&&
    p.top-(root!==p&&root&&root.width>p.width*2?root.top:0)>p.length*3.4):[]
  const cluster=spires.length>=3&&spires.some(p=>spires.filter(q=>!coaxial(p,q)).length>=2)
  const multipleDomes=domed||sanctuary&&!!root&&root.width>65&&parts.filter(p=>
    isCap(p)&&p.top>root.top&&p.top-root.top<p.width*1.8).length>=6
  for(const p of parts){
    const {i,width,length,round,base,top,rise,n,info}=p
    if(!(rise>0&&width>.15))continue
    const tag=info.roofShape
    const detail:Detail={use:assembly??'hall'}
    if(!assembly&&!tag)continue
    if(assembly)result.set(i,detail)
    if(multipleDomes)detail.alabaster=true
    if(info.holes?.length||info.survey?.steps?.length||info.survey?.form)continue
    const support=root&&root!==p&&root.width>width*1.65&&root.top<top&&!root.base?root.top:0
    const exposed=top-Math.max(base,support)
    const head=isCap(p)&&(sanctuary||type==='hall'&&masonry(kind))
    const terminal=head&&!parts.some(q=>above(p,q)||coaxial(p,q)&&q.top>top&&q.width>=width*.52)
    const clustered=cluster&&spires.includes(p)&&terminal&&!hardEvidence(p)
    const drum=head&&terminal&&!hardEvidence(p)&&width>=5&&width<=80&&exposed>=width*.2&&
      exposed<=width*1.9&&(base>=3||support>=7)&&
      (sanctuary&&capGroup||parts.some(q=>q.top<=Math.max(base,support)+1&&
        q.width>=width*.92&&q.width<width*1.75&&coaxial(p,q)))
    // A mapped roof type always beats guesses, including explicit flat roofs.
    if(tag){
      if(tag==='dome'||tag==='onion'){
        detail.form='dome'
        detail.onion=tag==='onion'
        detail.pointed=!detail.onion&&sanctuary&&!base&&n===8&&rise>=width*1.25&&width>15
      }else if(tag==='pyramidal'||tag==='pyramid'||tag==='cone'||tag==='conical'){
        detail.form='pyramidal'
        if(sanctuary&&round&&tall.includes(p))detail.shaft=true
        if(!assembly&&!kind&&round&&width<10&&rise>length*4&&!hardEvidence(p)){
          detail.use='structure'
          detail.shaft=true
        }
      }else continue
    }else if(info.survey||info.levels||info.material==='glass')continue
    else if(clustered){
      detail.form='pyramidal'
      detail.shaft=true
    }else if(drum){
      detail.form='dome'
    }else if(sanctuary&&round&&width>=6&&width<=80&&n>=7&&rise>=width*.19&&
      (base>=3||parts.length>=2&&top>20&&top>=high*.78&&width>=15)&&
      terminal&&!(exposed>width*3&&cluster)){
      detail.form='dome'
      detail.pointed=!base&&n===8&&rise>=width*1.25
    }else if(sanctuary&&tall.includes(p)&&round&&top>=high*.79&&
        (gothic||tall.length>=2)&&!parts.some(q=>above(p,q))){
      detail.form='pyramidal'
      detail.shaft=true
    }else if(sanctuary&&base&&width<7&&round&&rise>width&&top>30&&!parts.some(q=>above(p,q))){
      detail.form='pyramidal'
    }else if(sanctuary&&n===4&&width>=6&&length>=width*1.75&&
        (base>=8&&rise>=2&&rise<width*1.5||religious&&!base&&rise>8&&length>=24&&length<110)){
      detail.form='gabled'
    }else if(type==='keep'&&n===4&&!base&&width>=6&&length<width*1.7&&rise>length*.82&&
        !parts.some(q=>above(p,q))){
      detail.form='hipped'
      detail.rise=Math.min(width*.31,rise*.24)
      continue
    }
    if(detail.form){
      detail.spire=detail.form==='pyramidal'&&clustered&&p.top>width*4&&
        (!domes.length||spires.length>domes.length)&&!info.roofMaterial
      const guess=detail.form==='dome'?width*(detail.pointed?.94:.59):
        detail.form==='gabled'?width*.47:detail.spire?Math.min(exposed*.54,width*8):
          detail.shaft?Math.min(rise*.36,width*4.4):
          width*(base?1.65:.85)
      const declared=info.roofRise
      const limit=detail.form==='dome'?width*1.08:detail.form==='gabled'?width*1.3:rise
      const h=declared&&declared>0&&declared<=limit&&declared<rise+.5?declared:guess
      detail.rise=Math.min(rise*(base?.985:.89),!tag&&drum?Math.min(h,exposed*.94):h)
      result.set(i,detail)
    }
    if(!tag&&stacked&&round&&rise>18&&width>=6){
      // Repeated separate ledge heights around a narrower central core.
      const rows=lanterns.filter(q=>q.width>width*1.2&&q.width<width*2&&q.rise<3&&
        distance(p,q)<1.6&&q.top<=top).map(q=>q.top).sort((a,b)=>a-b)
      const decks=rows.filter((y,i)=>!i||y-rows[i-1]>2.5)
      if(decks.length>=4)detail.colonnades=decks
    }
  }
  if(type==='hall'&&masonry(kind)&&!parts.some(p=>town.buildings[p.i].some(q=>
      Math.max(Math.abs(q.x),Math.abs(q.y))>=town.radius)))civicHall(parts,result)
  if(sanctuary){
    if(cluster){
      taper(parts,result)
      // Some visible footprints are just a default-height slab. Estimate
      // the hall only when several separate spires spring above that slab,
      // with no intervening volume, roof, floor count or survey to contradict it.
      const peaks=spires.filter(p=>!p.base&&result.get(p.i)?.spire)
      if(root&&root.top<=5&&root.width>=25&&!hardEvidence(root)&&!root.info.roofShape&&
          peaks.length>=4&&peaks.some(p=>peaks.some(q=>distance(p,q)>root.width*.42))){
        const hall=result.get(root.i)
        const eaves=peaks.map(p=>p.top-result.get(p.i)!.rise!).sort((a,b)=>a-b)
        const max=Math.min(36,root.width*.43,eaves[Math.floor(eaves.length*.25)]*.73)
        if(hall&&max>14&&!parts.some(p=>p!==root&&p.width>root.width*.32&&p.top<=max)){
          hall.hallHeight=max
          hall.form='hipped'
          hall.rise=max*.22
          for(const p of parts){
            const d=result.get(p.i)
            if(d&&!p.base&&!hardEvidence(p)&&p.top>max*.85)d.tracery=true
          }
          hall.tracery=true
        }
      }
    }
    // Reconnect a mapped finial to its unique support when only the thin
    // connecting rod is missing. Do not extend the recorded summit.
    for(const p of parts){
      if(!p.base||p.width>3||p.length>5||p.rise>4||hardEvidence(p)||p.info.roofShape)continue
      const peaks=parts.filter(q=>q.top<p.base&&p.base-q.top<12&&q.width>p.width*1.3&&
        coaxial(p,q)&&result.get(q.i)?.form==='pyramidal')
      if(peaks.length===1&&result.get(p.i))result.get(p.i)!.stem=peaks[0].top
    }
  }
}

// A tower label sometimes belongs to the clock storey alone. Only connect
// a square chamber to a narrow shaft and upper tiers on the same axis.
function towers(town:Town,result:Map<number,Detail>){
  const marks=town.landmarks??[]
  for(const m of marks){
    if(m.building==null||!landmark.test(m.kind)||!town.buildings[m.building]?.length)continue
    if(!marks.some(p=>distance(p,m)<6&&/\b(tower|belfry|campanile|glockenturm|uhrturm|torre|clocher)\b/i.test(p.name)))continue
    const i=m.building,info=town.buildingInfo?.[i]
    if(!info||siteOf(town,info))continue
    const belt=measure(i,town.buildings[i],info)
    if(belt.n!==4||belt.base<18||belt.length>22||belt.length>belt.width*1.18)continue
    let shaft=-1
    const caps:Part[]=[],panels:Part[]=[]
    for(const [j,b] of (town.buildingInfo??[]).entries()){
      const r=town.buildings[j]
      if(!b||!r||r.length<3||i===j||distance(m,r[0])>23||siteOf(town,b))continue
      const part=measure(j,r,b)
      // Matching thin square slabs on several faces at the same height
      // are dial panels. Do not turn an ordinary bell tower into a clock.
      if(part.n===4&&part.width<.9&&Math.abs(part.top-belt.top)<1&&part.base>=belt.base&&
        part.length>belt.width*.43&&part.length<belt.length*.85&&Math.abs(part.rise-part.length)<2&&
        Math.abs(distance(part,belt)-belt.width/2)<1.1)panels.push(part)
      if(b.group!=null||b.landmark!=null)continue
      if(distance(part,belt)>1.6||part.length>belt.length*1.25||part.width<1)continue
      if(!part.base&&part.width>belt.width*.66&&Math.abs(part.top-belt.base)<5)shaft=j
      if(part.base>=belt.top-2&&part.top>belt.top&&part.length<part.width*1.35)caps.push(part)
    }
    if(shaft>=0&&panels.length>=2&&caps.length>=2&&belt.rise>belt.width*.62&&belt.rise<belt.width*1.32){
      for(const panel of panels)result.set(panel.i,{use:'tower',dialPanel:true})
      result.set(shaft,{use:'tower'})
      result.set(i,{use:'tower',clock:true})
      for(const p of caps){
        const cap=result.get(p.i)??{use:'tower'}
        cap.use='tower'
        if(!p.info.roofShape){cap.form='pyramidal';cap.rise=p.rise*.8}
        result.set(p.i,cap)
      }
    }else if(shaft<0&&info.group===i&&m.footprint&&m.footprint.length>4&&belt.rise<belt.width*.55&&
      belt.base>belt.width*2&&town.buildingInfo?.every((q,j)=>j===i||q?.group!==i)&&
      m.footprint.every(p=>distance(m,p)<belt.length*1.1)){
      // A shell with just one raised cap still has a mapped footprint.
      result.set(i,{...result.get(i),use:'tower',foundation:true})
    }
  }
}

// A lone footprint can still encode a public hall. Require a centered
// entrance block projecting from a broader wing with two equal returns.
// A rectangular block, courtyard, cropped plan or modern facade is not
// enough to infer a monumental gallery.
function entranceHall(ring:Point[],radius:number,info:BuildingInfo,d:Detail){
  const h=info.height
  if(d.use!=='hall'||!masonry(info.kind??'')||!h||info.base||h<15||h>60||
     info.survey||info.levels||info.holes?.length||info.group!=null||info.roofMaterial==='glass'||
     info.material&&!/^(stone|brick|marble|limestone|stucco|sandstone)$/.test(info.material)||
     ring.length<8||ring.length>160||ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>=radius))return
  const {c,s,u0,u1,v0,v1}=basis(ring),w=v1-v0
  if(w<18||u1-u0<w*1.15||u1-u0>4*w)return
  const poly=ring.map(p=>({u:p.x*c+p.y*s,v:p.y*c-p.x*s}))
  const n=poly.length
  for(let i=0;i<n;i++){
    const a=poly[i],b=poly[(i+1)%n],l=poly[(i+n-1)%n],r=poly[(i+2)%n]
    const span=Math.abs(a.v-b.v),depth=Math.abs(a.u-l.u)
    if(Math.min(Math.abs(a.u-u0),Math.abs(a.u-u1))>.8||Math.abs(a.u-b.u)>.8||
       span<w*.35||span>w*.8||Math.abs(a.v+b.v-v0-v1)>w*.11||
       depth<w*.08||depth>w*.38||Math.abs(l.u-r.u)>depth*.18||
       Math.max(Math.abs(l.v-a.v),Math.abs(r.v-b.v))>.85)continue
    d.hall='wing'
    if(!info.roofShape){
      d.form='hipped'
      d.rise=Math.min(w*.39,h*.38)
    }
    break
  }
}

export function landmarkShapes(town:Town){
  const known=cache.get(town)
  if(known)return known
  const result=new Map<number,Detail>(),groups=new Map<number,Part[]>()
  const pantheon=pantheonPlan(town)
  for(const [i,info] of (town.buildingInfo??[]).entries()){
    const ring=town.buildings[i]
    if(!ring||ring.length<3||!info||pantheon?.parts.has(i)||siteOf(town,info))continue
    // Without a parent, use a neutral solid shaft on exceptionally thin
    // round structures. Neither dozens of office floors nor a particular
    // architectural style are supported by these outlines.
    if(!info.kind&&info.group==null&&!info.roofShape&&!info.survey&&!info.levels&&
       (info.height??0)>22&&ring.length>=6&&ring.length<=48){
      const p=measure(i,ring,info)
      if(p.round&&p.width<6&&p.rise>p.length*7&&!hardEvidence(p))
        result.set(i,{use:'structure',shaft:true})
    }
    if(!info.roofShape&&info.group==null&&(!info.kind||!(
      worship.test(info.kind)||cultural.test(info.kind)||landmark.test(info.kind))))continue
    const key=info.group??i
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(measure(i,ring,info))
  }
  for(const group of groups.values()){
    classify(group,result,town)
    const p=group[0],detail=result.get(p.i)
    if(group.length===1&&detail)entranceHall(town.buildings[p.i],town.radius,p.info,detail)
  }
  towers(town,result)
  for(const [i,structure] of structuralShafts(town)){
    if(!result.get(i)?.form&&!result.get(i)?.shaft&&!pantheon?.parts.has(i))
      result.set(i,{use:'structure',structure,shaft:true})
  }
  cache.set(town,result)
  return result
}

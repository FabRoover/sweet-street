import type {Town,Point,BuildingInfo} from '../shared/types'
import {measure,contains} from '../shared/outlines'
import {siteOf} from '../shared/roof-basis'
import {pantheonPlan} from './pantheon'
import {omitEdgeFragments} from './edge-fragments'

export const worship=/^(place_of_worship|church|cathedral|chapel|temple|mosque|synagogue|basilica|religious|shrine|monastery)$/
export const cultural=/^(theatre|museum|town_hall|government|courthouse|marketplace|arts_centre|gallery|library|civic|railway|train_station)$/
const civicDome=/^(town_hall|government|courthouse|library|museum|theatre|arts_centre|civic)$/
export function masonry(kind:string){
  return worship.test(kind)||civicDome.test(kind)||/^(monument|memorial|castle|historic)$/.test(kind)
}

function anonymous(b:BuildingInfo){
  return b.group==null&&b.landmark==null&&!b.name&&!b.kind&&!b.survey&&!b.holes?.length&&
    !b.levels&&b.material!=='glass'&&b.material!=='steel'
}
const skipBoundary=(ring:Point[],r:number)=>ring.some(p=>Math.abs(p.x)>=r||Math.abs(p.y)>=r)
type Box=ReturnType<typeof measure>

// Estimate area, not the proportion of vertices. A rounded corner can have
// more vertices than the entire rest of a building. Intersect the interior
// spans on each scan line so concavities and narrow wings count correctly.
function covered(ring:Point[],box:Box,other:Point[]){
  function spans(shape:Point[],y:number){
    const xs:number[]=[]
    let a=shape[shape.length-1]
    for(const b of shape){
      if((a.y>y)!==(b.y>y))xs.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y))
      a=b
    }
    return xs.sort((a,b)=>a-b)
  }
  let total=0,inside=0
  for(let row=0;row<24;row++){
    const y=box.minY+(row+.5)*(box.maxY-box.minY)/24
    const a=spans(ring,y),b=spans(other,y)
    for(let i=0,j=0;i<a.length;i+=2){
      total+=a[i+1]-a[i]
      while(j<b.length&&b[j+1]<=a[i])j+=2
      for(let k=j;k<b.length&&b[k]<a[i+1];k+=2)
        inside+=Math.max(0,Math.min(a[i+1],b[k+1])-Math.max(a[i],b[k]))
    }
  }
  return total?inside/total:0
}

// A mapped multipart outline can exclude the tip of a projecting pavilion
// or stair. Require a second, vertical join with a mapped part in that group.
function stackedParts(town:Town,i:number,shell:Point[],boxes:(Box|undefined)[],candidates:number[]){
  const {buildings,radius}=town,info=town.buildingInfo!,root=info[i]
  if(shell.length<3||shell.length>1000||skipBoundary(shell,radius))return []
  const bounds=measure(shell)
  const siblings=info.flatMap((p,k)=>p?.group===i&&k!==i&&p.height&&boxes[k]&&
    (p.landmark==null||p.landmark===root.landmark)&&!p.holes?.length&&!p.survey&&
    buildings[k].length<=240&&!skipBoundary(buildings[k],radius)?[k]:[])
  if(!siblings.length)return []
  return candidates.filter(j=>{
    const child=info[j],q=boxes[j]!,shape=buildings[j],height=child.height!,base=child.base??0
    const pad=Math.min(8,Math.sqrt(q.area)*.1)
    if(height<=root.height!+1||height<=base||q.area<4||q.area>bounds.area*.9||shape.length>240||
      q.minX<bounds.minX-pad||q.maxX>bounds.maxX+pad||q.minY<bounds.minY-pad||q.maxY>bounds.maxY+pad||
      skipBoundary(shape,radius)||covered(shape,q,shell)<.84||
      root.holes?.some(h=>covered(shape,q,h)>.01))return false
    const onRoot=base<=root.height!+1&&covered(shape,q,buildings[i])>=.6
    return siblings.some(k=>{
      const p=info[k],a=boxes[k]!,part=buildings[k]
      // Either an elevated cap resting on its mapped support, or a wing
      // sharing the main footprint and carrying an already mapped cap.
      if(base>0&&Math.abs(base-p.height!)<=1&&covered(shape,q,part)>=.8)return true
      return onRoot&&!!p.base&&p.height!>height&&Math.abs(p.base-height)<=Math.min(4,height*.15)&&
        a.area>=q.area*.1&&a.area<=q.area*1.2&&covered(part,a,shape)>=.85
    })
  })
}

// Some providers export a low, visible footprint and detached roof volumes
// instead of the hidden parent used by multipart buildings. Reconnect only
// convincing matches on the display copy. Saved maps need the same repair.
export function assemble(town:Town):Town{
  town=omitEdgeFragments(town)
  const info=town.buildingInfo
  if(!info?.some(b=>b&&masonry(b.kind??'')))return town
  const owners=new Map<number,number[]>(),claims=new Map<number,number>()
  const stacked=new Set<number>()
  const halls=new Map<number,{height:number;peak:number;support:number}>()
  const exempt=pantheonPlan(town)?.parts
  const boxes=town.buildings.map(r=>r.length>=3?measure(r):undefined)
  const labelled=new Set(town.landmarks?.map(m=>m.building))
  for(const p of info)if(p?.group!=null)labelled.add(p.group)
  const candidates:number[]=[]
  for(const [i,b] of info.entries()){
    if(b&&boxes[i]&&anonymous(b)&&!labelled.has(i)&&!exempt?.has(i)&&b.height&&b.height>5)candidates.push(i)
  }
  for(const [i,b] of info.entries()){
    if(!b||!masonry(b.kind??'')||b.base||b.survey||b.group!=null&&b.group!==i||
        !b.height||siteOf(town,b)||exempt?.has(i))continue
    const ring=town.buildings[i],box=boxes[i]
    if(!box||box.area<90||box.area>150000||ring.length>1000||skipBoundary(ring,town.radius))continue
    const mark=town.landmarks?.[b.landmark??-1]
    const shell=b.group===i&&mark?.building===i?mark.footprint:undefined
    if(shell){
      const parts=stackedParts(town,i,shell,boxes,candidates)
      if(!parts.length)continue
      stacked.add(i)
      owners.set(i,parts)
      continue
    }
    const parent={ring,holes:b.holes}
    const matches:number[]=[]
    // A survey can give the entire church the maximum height of its spire.
    // Only split it if the map also supplies a matching peak and an
    // intermediate pitched volume at the same crossing.
    const inspectPeak=worship.test(b.kind??'')&&b.height>35&&box.area>400&&
      !b.levels&&!b.roofShape&&!b.holes?.length&&b.group==null
    let distinct=0
    for(const j of candidates){
      const child=info[j],q=boxes[j]!
      if((child.height!<=b.height+1&&(!inspectPeak||!child.roofShape||child.height!<b.height*.26))||
        q.area>box.area*.75||q.area<.4||
        q.minX<box.minX-1||q.maxX>box.maxX+1||q.minY<box.minY-1||q.maxY>box.maxY+1)continue
      const shape=town.buildings[j]
      const width=q.maxX-q.minX,depth=q.maxY-q.minY,span=Math.max(width,depth)
      if(!span||shape.length>240||skipBoundary(shape,town.radius))continue
      const raised=(child.base??0)>=b.height-1
      const cap=!!child.roofShape&&child.roofShape!=='flat'
      // Accept roof pieces, compact turrets and shafts. An arbitrary
      // freestanding block in a campus is insufficient evidence.
      const compact=shape.length>=6&&span<Math.min(width,depth)*1.6
      if(!raised&&!cap&&!compact&&!(span<17&&child.height!>span*3))continue
      const centre={x:(q.minX+q.maxX)/2,y:(q.minY+q.maxY)/2}
      if(!contains(parent,centre,0))continue
      let inside=0
      for(const [k,a] of shape.entries()){
        const z=shape[(k+1)%shape.length]
        if(contains(parent,a,.55))inside++
        if(contains(parent,{x:(a.x+z.x)/2,y:(a.y+z.y)/2},.55))inside++
      }
      if(inside<shape.length*1.65)continue
      matches.push(j)
      if(compact||cap||raised)distinct++
    }
    let hall=b.height
    if(inspectPeak){
      const peak=matches.find(j=>{
        const p=info[j],a=boxes[j]!,width=Math.max(a.maxX-a.minX,a.maxY-a.minY)
        return /^(pyramidal|pyramid|cone|conical)$/.test(p.roofShape??'')&&
          Math.abs(p.height!-b.height!)<=1&&width>1&&width*4<b.height!&&a.area<box.area*.06
      })
      if(peak!=null){
        const a=boxes[peak]!,tip={x:(a.minX+a.maxX)/2,y:(a.minY+a.maxY)/2}
        const support=matches.find(j=>j!==peak&&boxes[j]!.area>a.area*2&&
          info[j].height!<b.height!*.92&&info[j].height!>b.height!*.4&&
          /^(gabled|hipped|pyramidal)$/.test(info[j].roofShape??'')&&
          contains({ring:town.buildings[j]},tip,0))
        if(support!=null){
          const roof=info[support]
          const spring=roof.height!-(roof.roofRise??roof.height!*.2)
          hall=Math.max(9,Math.min(spring*.8,b.height*.4,Math.sqrt(box.area)*.78))
          halls.set(i,{height:hall,peak,support})
        }
      }
    }
    const above=matches.filter(j=>info[j].height!>hall+1)
    if(!distinct||!above.length||above.length===1&&!info[above[0]].roofShape)continue
    owners.set(i,above)
  }
  for(const [i,set] of owners)for(const j of set)claims.set(j,claims.has(j)?-1:i)
  let result:BuildingInfo[]|undefined
  for(const [i,set] of owners){
    const usable=set.filter(j=>claims.get(j)===i)
    if(!usable.length||usable.length===1&&!stacked.has(i)&&!info[usable[0]].roofShape)continue
    result??=info.slice()
    const parent=info[i]
    const hall=halls.get(i)
    if(hall&&(!usable.includes(hall.peak)||!usable.includes(hall.support)))continue
    result[i]=hall?{...parent,group:i,height:hall.height,roofShape:'gabled',roofRise:hall.height*.29}
      :{...parent,group:i}
    for(const j of usable){
      const child=info[j]
      result[j]={...child,group:i,kind:parent.kind,name:parent.name,landmark:parent.landmark,
        colour:child.colour??(child.material?undefined:parent.colour),material:child.material??parent.material}
    }
  }
  return result?{...town,buildingInfo:result}:town
}

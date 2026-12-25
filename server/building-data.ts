import type {BuildingInfo,Landmark,Point} from '../shared/types.js'
import {distance,roundPoint,type Network} from './maps-graph.js'
import {contains,measure} from '../shared/outlines.js'
export {contains,measure} from '../shared/outlines.js'

type Tags=Record<string,number|string|boolean>
export type SourcePlace=Landmark&{id?:number}
export type Outline={ring:Point[];holes?:Point[][];id?:number;facade?:BuildingInfo;complete?:boolean}
const colours:Record<string,number>={
  white:0xf8f5ed,black:0x363434,grey:0x999b9c,gray:0x999b9c,lightgrey:0xd6d7d7,lightgray:0xd6d7d7,
  darkgrey:0x62666a,brown:0x97654b,lightbrown:0xc1916a,darkbrown:0x77513a,redbrown:0xa75439,
  yellowbrown:0xcfa466,red:0xbc5d48,brick:0xbb674f,yellow:0xe5c477,cream:0xfff1ce,orange:0xe99152,
  beige:0xe3cfaf,sandstone:0xdcc39a,blue:0x6097bc,green:0x6da482,silver:0xbec8cc,
  gold:0xe0ba56,maroon:0x813639,pink:0xeab9bd,tan:0xd2b48c,salmon:0xfa8072,
  lightyellow:0xfffacd,lightblue:0xadd8e6,orangebrown:0xbe6a38
}
function colour(value:unknown){
  const key=String(value).toLowerCase().split(';')[0].replace(/[-_ ]/g,'')
  if(/^#[a-f0-9]{6}$/.test(key))return parseInt(key.slice(1),16)
  if(/^#[a-f0-9]{3}$/.test(key))return parseInt(key.slice(1).split('').map(k=>k+k).join(''),16)
  if(Object.hasOwn(colours,key))return colours[key]
}
function tag(value:unknown){
  if(typeof value==='string'&&/^[a-z][a-z_ -]{0,31}$/i.test(value))
    return value.toLowerCase().replace(/[ -]/g,'_')
}

// OpenMapTiles currently supplies render heights and facade colour. Preserve
// optional architectural tags when present, without inventing missing ones.
export function architecture(p:Tags):BuildingInfo{
  const info:BuildingInfo={}
  const height=Number(p.render_height??p.height),base=Number(p.render_min_height??p.min_height)
  if(height>0&&height<=1200)info.height=height
  if(base>0&&base<height)info.base=base
  const wall=colour(p.colour??p.color??p['building:colour']??p.building_colour)
  const roof=colour(p.roof_colour??p.roof_color??p['roof:colour']??p['roof:color'])
  const material=tag(p.material??p.building_material??p['building:material'])
  const roofShape=tag(p.roof_shape??p['roof:shape']),roofMaterial=tag(p.roof_material??p['roof:material'])
  const levels=Number(p.levels??p.building_levels??p['building:levels'])
  const kind=tag(p.building??p.subclass??p.class)
  if(wall!==undefined)info.colour=wall
  if(roof!==undefined)info.roofColour=roof
  if(material)info.material=material
  if(roofShape)info.roofShape=roofShape
  if(roofMaterial)info.roofMaterial=roofMaterial
  if(levels>0&&levels<=300)info.levels=levels
  if(kind&&['apartments','house','detached','terrace','residential','retail','industrial','office','commercial',
    'warehouse','garage','hotel','hospital','school','university','museum','cathedral','church','mosque',
    'synagogue','temple','chapel','train_station','stadium','tower','castle','public','civic'].includes(kind))
    info.kind=kind
  return info
}

const places=['tower','marketplace','attraction','castle','monument','museum','stadium','railway','town_hall',
  'place_of_worship','arts_centre','theatre','university','library','park','garden','square','hospital',
  'fountain','viewpoint','zoo','courthouse','school','historic','gallery','art_gallery','memorial',
  'government','cinema','lighthouse','aquarium','fire_station','police','hotel','college','artwork']
export function placeKind(p:Tags){
  if(p.subclass==='subway_entrance')return 'subway_entrance'
  if(p.subclass==='books')return
  if(p.class==='attraction'&&/\bmarket$/i.test(String(p.name)))return 'marketplace'
  return [p.subclass,p.class].map(String).find(k=>places.includes(k))
}

// A hidden 2D outline describes the perimeter of the detailed 3D parts.
// One tile feature ID can represent many unrelated polygons. Match each
// polygon by its actual boundary, including courtyards, never by ID alone.
function complexes(parts:Outline[],shells:Outline[],info:BuildingInfo[]){
  const boxes=parts.map(p=>measure(p.ring))
  const outlines=new Map<number,Outline>()
  const ordered=shells.map(outline=>({outline,...measure(outline.ring)})).sort((a,b)=>a.area-b.area)
  for(const shell of ordered){
    const members:number[]=[]
    for(let i=0;i<parts.length;i++){
      const box=boxes[i]
      if(info[i].group!==undefined||box.minX<shell.minX-1||box.maxX>shell.maxX+1||
        box.minY<shell.minY-1||box.maxY>shell.maxY+1||box.area>shell.area*1.05)continue
      const ring=parts[i].ring
      if(ring.filter(p=>contains(shell.outline,p,.75)).length>=ring.length*.7)members.push(i)
    }
    if(!members.length)continue
    const size=(i:number)=>boxes[i].area/(info[i].base?4:1)
    const main=members.reduce((a,b)=>size(a)>size(b)?a:b)
    for(const i of members){
      const b=info[i],facade=shell.outline.facade
      b.group=main
      if(!facade)continue
      if(facade.colour!==undefined)b.colour??=facade.colour
      if(facade.material)b.material??=facade.material
      if(facade.kind)b.kind??=facade.kind
    }
    outlines.set(main,shell.outline)
  }
  return {boxes,outlines}
}

// The Paris tile labels the viewing platforms individually. Use their
// measured positions and the mapped tower assembly, including its antenna.
function tower(marks:SourcePlace[],parts:Outline[],info:BuildingInfo[],outlines:Map<number,Outline>){
  const decks=marks.filter(p=>/^Tour Eiffel \d+(e|er|ème) étage$/i.test(p.name))
  const deck=decks[0]
  if(!deck||decks.length<2)return
  const top=parts.findIndex(({ring},i)=>(info[i].height??0)>=300&&distance(ring[0],deck)<20&&!!info[i].base)
  if(top<0||info[top].colour===undefined)return
  const bounds=measure(parts[top].ring)
  const centre=roundPoint({x:(bounds.minX+bounds.maxX)/2,y:(bounds.minY+bounds.maxY)/2})
  const members=parts.map((_,i)=>i).filter(i=>info[i].colour===info[top].colour&&
    parts[i].ring.every(q=>distance(centre,q)<100))
  const feet=members.filter(i=>!info[i].base)
  if(feet.length!==4)return
  // The four outer corners come straight from the mapped footings.
  const ring=feet.map(i=>parts[i].ring.reduce((a,b)=>distance(a,centre)>distance(b,centre)?a:b))
  const angle=(p:Point)=>Math.atan2(p.y-centre.y,p.x-centre.x)
  ring.sort((a,b)=>angle(a)-angle(b))
  const main=feet[0]
  for(const i of members)info[i].group=main
  outlines.set(main,{ring})
  marks.push({...centre,name:'Tour Eiffel',kind:'tower'})
  return decks
}

function near(p:Point,a:Point,b:Point,margin:number){
  const x=b.x-a.x,y=b.y-a.y,u=p.x-a.x,v=p.y-a.y
  const t=Math.max(0,Math.min(1,(x*u+y*v)/(x*x+y*y||1)))
  return (u-t*x)**2+(v-t*y)**2<=margin**2
}
function straddles(a:Point,b:Point,p:Point,q:Point,margin:number){
  const side=(s:Point)=>(b.x-a.x)*(s.y-a.y)-(b.y-a.y)*(s.x-a.x)
  const x=side(p),y=side(q),pad=margin*distance(a,b)
  return Math.min(x,y)<-pad&&Math.max(x,y)>pad
}

// Separate tile features can disagree by a fraction of a metre along a
// shared wall. Reject real overlap in either direction, including long thin
// parts crossing a hall without a single corner inside it.
function occupied(shell:Outline,mark:Point,others:Outline[],graph:Network){
  const box=measure(shell.ring)
  // Treat neighbouring courtyards as reserved space too.
  const inside=(s:Outline,p:Point)=>contains({ring:s.ring},p,0)&&
    !s.ring.some((a,i,r)=>near(p,a,r[(i+1)%r.length],.25))
  if(!inside(shell,mark))return true
  // A coincident wall can put every corner on an edge.
  const enters=(a:Point,b:Point,s:Outline)=>inside(s,a)||inside(s,{x:(a.x+b.x)/2,y:(a.y+b.y)/2})
  const crossing=(a:Point,b:Point,width=0)=>shell.ring.some((p,i,r)=>{
    const q=r[(i+1)%r.length],pad=width?0:.25
    if(straddles(a,b,p,q,pad)&&straddles(p,q,a,b,pad))return true
    return width>0&&(near(p,a,b,width/2)||near(a,p,q,width/2)||near(b,p,q,width/2))
  })
  for(const other of others){
    if(other===shell)continue
    const b=measure(other.ring)
    if(box.minX>b.maxX||box.maxX<b.minX||box.minY>b.maxY||box.maxY<b.minY)continue
    if(other.ring.some((p,i,r)=>enters(p,r[(i+1)%r.length],shell)||crossing(p,r[(i+1)%r.length]))||
      shell.ring.some((p,i,r)=>enters(p,r[(i+1)%r.length],other)))return true
  }
  const road=(a:Point,b:Point,width=4)=>contains(shell,a)||contains(shell,b)||crossing(a,b,width)
  return graph.edges.some(e=>road(graph.nodes[e.a],graph.nodes[e.b],e.width))||
    graph.context.some(e=>road(e.a,e.b,e.width))
}

export function identifyBuildings(parts:Outline[],shells:Outline[],info:BuildingInfo[],marks:SourcePlace[],radius:number,graph:Network){
  const {boxes,outlines}=complexes(parts,shells,info)
  const decks=tower(marks,parts,info,outlines)
  const seen=new Set<string>()
  const rank=(p:SourcePlace)=>places.indexOf(p.kind)+Math.hypot(p.x,p.y)/radius*6
  const labels=marks.filter(p=>p.kind!=='subway_entrance'&&!decks?.includes(p)).sort((a,b)=>rank(a)-rank(b)).filter(p=>{
    if(seen.has(p.name))return false
    seen.add(p.name);return true
  }).slice(0,60)
  const landmarks:Landmark[]=labels.map(({id,...mark})=>mark)
  const best=new Map<number,{index:number;score:number}>()
  for(const [index,mark] of labels.entries()){
    if(['garden','park','square','fountain','viewpoint','artwork','memorial'].includes(mark.kind))continue
    const positions=[mark]
    if(mark.kind==='railway')positions.push(...marks.filter(m=>m.kind==='subway_entrance'&&
      m.name===mark.name&&distance(m,mark)<25))
    let high=-Infinity,match:number|undefined
    for(let i=0;i<parts.length;i++){
      const main=info[i].group??i,shell=outlines.get(main)
      if(main!==i&&shell)continue
      const shape=shell??parts[i]
      const box=shell?measure(shape.ring):boxes[i]
      for(const point of positions){
        if(point.x<box.minX-.25||point.x>box.maxX+.25||point.y<box.minY-.25||point.y>box.maxY+.25||
          !contains(shape,point))continue
        const exact=mark.id!==undefined&&mark.id===shape.id
        // A subway station point can lie underneath an unrelated city block.
        if(mark.kind==='railway'&&!exact&&box.area>1600)continue
        const score=(exact?100:0)+(shell?20:0)+(point===mark?6:0)+Math.log1p(box.area)
        if(score>high){high=score;match=main}
      }
    }
    // A hall may contain other named venues. Give the mapped parent the
    // style, while retaining the other POIs at their individual locations.
    if(match!==undefined&&high>(best.get(match)?.score??-Infinity))best.set(match,{index,score:high})
  }
  for(const [main,{index}] of best){
    const m=landmarks[index]
    m.building=main
    const outline=outlines.get(main)
    if(outline)m.footprint=outline.ring
  }
  for(const [i,b] of info.entries()){
    const entry=best.get(b.group??i)
    if(!entry)continue
    const m=landmarks[entry.index]
    b.landmark=entry.index;b.name=m.name;b.kind=m.kind
  }
  // Some tiles suppress the parent for a few exterior steps or awnings,
  // leaving the entire interior empty. Recover only an unclaimed, complete
  // mapped volume. Never infer an outline from a label or a street block.
  const used=new Set(outlines.values())
  for(const [i,m] of landmarks.entries()){
    const id=labels[i].id
    if(m.building!==undefined||!id||!Number.isSafeInteger(id)||
      !/^(theatre|arts_centre|museum|library|town_hall|courthouse|cinema|place_of_worship)$/.test(m.kind))continue
    const matching=shells.filter(s=>s.id===id)
    if(matching.length!==1||marks.filter(p=>p.id===id).length!==1||parts.some(p=>p.id===id))continue
    const shell=matching[0],b=shell.facade
    if(!shell.complete||used.has(shell)||!b?.height||b.height<=5||b.height>100||measure(shell.ring).area<90)continue
    const worship=m.kind==='place_of_worship'&&/^(cathedral|church|mosque|synagogue|temple|chapel)$/.test(b.kind??'')
    if(b.kind&&b.kind!==m.kind&&b.kind!=='public'&&b.kind!=='civic'&&!worship)continue
    if(shells.some(s=>s!==shell&&contains(s,m))||occupied(shell,m,[...parts,...shells],graph))continue
    m.building=parts.length
    parts.push(shell)
    info.push({...b,landmark:i,name:m.name,kind:m.kind})
  }
  return landmarks
}

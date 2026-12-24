import type {Town,Point,BuildingInfo} from '../shared/types'
import {measure,contains} from '../shared/outlines'
import {siteOf} from '../shared/roof-basis'
import {pantheonPlan} from './pantheon'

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

// Some providers export a low, visible footprint and detached roof volumes
// instead of the hidden parent used by multipart buildings. Reconnect only
// convincing matches on the display copy. Saved maps need the same repair.
export function assemble(town:Town):Town{
  const info=town.buildingInfo
  if(!info?.some(b=>b&&masonry(b.kind??'')))return town
  const owners=new Map<number,number[]>(),claims=new Map<number,number>()
  const exempt=pantheonPlan(town)?.parts
  const boxes=town.buildings.map(r=>r.length>=3?measure(r):undefined)
  const candidates:number[]=[]
  for(const [i,b] of info.entries()){
    if(b&&boxes[i]&&anonymous(b)&&!exempt?.has(i)&&b.height&&b.height>5)candidates.push(i)
  }
  for(const [i,b] of info.entries()){
    if(!b||!masonry(b.kind??'')||b.base||b.survey||b.group!=null&&b.group!==i||
        !b.height||siteOf(town,b)||exempt?.has(i))continue
    const ring=town.buildings[i],box=boxes[i]
    if(!box||box.area<90||box.area>150000||ring.length>1000||skipBoundary(ring,town.radius))continue
    const parent={ring,holes:b.holes}
    const matches:number[]=[]
    let distinct=0
    for(const j of candidates){
      const child=info[j],q=boxes[j]!
      if(child.height!<=b.height+1||q.area>box.area*.75||q.area<.4||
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
    if(!distinct||matches.length<2&&!info[matches[0]].roofShape)continue
    owners.set(i,matches)
    for(const j of matches)claims.set(j,claims.has(j)?-1:i)
  }
  let result:BuildingInfo[]|undefined
  for(const [i,set] of owners){
    const usable=set.filter(j=>claims.get(j)===i)
    if(!usable.length||usable.length===1&&!info[usable[0]].roofShape)continue
    result??=info.slice()
    const parent=info[i]
    result[i]={...parent,group:i}
    for(const j of usable){
      const child=info[j]
      result[j]={...child,group:i,kind:parent.kind,name:parent.name,landmark:parent.landmark,
        colour:child.colour??(child.material?undefined:parent.colour),material:child.material??parent.material}
    }
  }
  return result?{...town,buildingInfo:result}:town
}

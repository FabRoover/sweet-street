import {contains,measure} from '../shared/outlines'
import type {Point,Town} from '../shared/types'

// A tower just outside the map can leave a tiny corner within it. Extruding
// that corner to the height of the whole tower creates a needle. Require the
// *widest* wall to lie on the crop, with both adjacent walls tapering inward.
// A narrow rectangle or a tower set back even slightly remains untouched.
function taperedCut(ring:Point[],radius:number,height:number){
  if(ring.length<3||!ring.some(p=>Math.abs(p.x)===radius||Math.abs(p.y)===radius))return false
  const {minX,maxX,minY,maxY,area}=measure(ring)
  const w=maxX-minX,h=maxY-minY
  if(!(area>0&&area<50&&area<.75*w*h))return false
  // Two perpendicular cuts can leave just a triangle at a map corner.
  if(ring.length===3&&Math.max(w,h)<10&&height>18*Math.max(w,h)){
    for(const p of ring){
      if(Math.abs(p.x)===radius&&Math.abs(p.y)===radius&&
        ring.some(q=>p!==q&&p.x===q.x)&&ring.some(q=>p!==q&&p.y===q.y))return true
    }
  }
  for(const axis of ['x','y'] as const){
    const along=axis==='x'?'y':'x'
    const [depth,span]=axis==='x'?[w,h]:[h,w]
    if(depth>4||height<=18*depth||span<depth*2||span>18)continue
    for(const [i,p] of ring.entries()){
      const q=ring[(i+1)%ring.length]
      if(Math.abs(p[axis])!==radius||q[axis]!==p[axis])continue
      const from=Math.min(p[along],q[along]),to=Math.max(p[along],q[along])
      if(ring.every(a=>a===p||a===q||
          Math.abs(a[axis])<radius&&a[along]>from+.2&&a[along]<to-.2))return true
    }
  }
  return false
}

export function edgeFragments(town:Town){
  const ids:number[]=[],info=town.buildingInfo
  if(!info)return ids
  for(const [i,b] of info.entries()){
    if(!b?.height||b.height<45||b.base||b.name||b.kind||b.group!=null||b.landmark!=null||
        b.levels||b.survey||b.roofShape||b.roofRise||b.holes?.length)continue
    const ring=town.buildings[i]
    if(!ring||!taperedCut(ring,town.radius,b.height))continue
    if(info.some(part=>part?.group===i)||town.landmarks?.some(p=>p.building===i||contains({ring},p)))continue
    ids.push(i)
  }
  return ids
}

// Use the same empty slots as joined tile seams. Keep every original index,
// street and landmark stable and leave the saved survey intact.
export function omitEdgeFragments(town:Town):Town{
  const ids=edgeFragments(town)
  if(!ids.length)return town
  const buildings=town.buildings.slice(),buildingInfo=town.buildingInfo!.slice()
  for(const i of ids){buildings[i]=[];buildingInfo[i]={}}
  return {...town,buildings,buildingInfo}
}

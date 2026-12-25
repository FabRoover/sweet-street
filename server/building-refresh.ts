import type {BuildingInfo, Point, Scenery, Town} from '../shared/types.js'
import {basis} from '../shared/roof-basis.js'
import {keepTerrain,validTerrain} from '../shared/terrain.js'

// Both extracts are in the same local, decimetre-rounded coordinates.
// A vector release may reorder buildings, reverse a contour or start it at
// another corner. Match the entire boundary, including any courtyards.
function contour(ring:Point[]){
  const points=ring.map(p=>p.x+','+p.y)
  let first=0
  for(let i=1;i<points.length;i++)if(points[i]<points[first])first=i
  const path=points.slice(first).concat(points.slice(0,first))
  if(path[1]>path[path.length-1])return [path[0],...path.slice(1).reverse()].join(';')
  return path.join(';')
}

function volumes(town:Town){
  const unique=new Map<string,number>()
  for(const [i,ring] of town.buildings.entries()){
    const b=town.buildingInfo?.[i]
    if(!b||ring.length<3)continue
    const key=[b.base??0,b.height,b.group!=null,contour(ring),...(b.holes??[]).map(contour).sort()].join('|')
    unique.set(key,unique.has(key)?-1:i)
  }
  return unique
}

function fillGaps(old:BuildingInfo,next:BuildingInfo,prior:Point[],ring:Point[]){
  if(old.name&&next.name&&old.name!==next.name||
     old.kind&&next.kind&&old.kind!==next.kind&&next.kind!=='attraction')return next
  const merged={...next}
  if(old.kind&&(!next.kind||next.kind==='attraction'))merged.kind=old.kind
  if(old.levels&&!next.levels)merged.levels=old.levels
  if(next.colour==null&&!next.material){
    if(old.colour!=null)merged.colour=old.colour
    if(old.material)merged.material=old.material
  }
  if(!next.roofShape&&old.roofShape)merged.roofShape=old.roofShape
  // A new roof type supersedes the whole previous roof profile.
  if(!next.roofShape||!old.roofShape||next.roofShape===old.roofShape){
    if(old.roofRise&&merged.roofShape===old.roofShape&&!next.roofRise)merged.roofRise=old.roofRise
    if(next.roofColour==null&&!next.roofMaterial){
      if(old.roofColour!=null)merged.roofColour=old.roofColour
      if(old.roofMaterial)merged.roofMaterial=old.roofMaterial
      if(old.imageColour!=null&&next.imageColour==null)merged.imageColour=old.imageColour
    }
    if(old.survey&&!next.survey){
      // Survey steps and ridge directions use the local longest-edge axes.
      // A tie between sides may resolve differently after a vertex reorder.
      const a=basis(prior),b=basis(ring)
      merged.survey=a.c===b.c&&a.s===b.s&&(!next.roofShape||next.roofShape===old.roofShape)?
        old.survey:{height:old.survey.height}
    }
  }
  return merged
}

function sameCrop(saved:Town,fresh:Town){
  const a=saved.grid,b=fresh.grid
  return !!a&&!!b&&saved.radius===fresh.radius&&
    Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.width-b.width))<1e-7
}

export function updateTerrain(saved:Town,fresh:Town):Town{
  const land=fresh.scenery?.terrain
  if(!land?.source||!land.version||!land.date||!validTerrain(land)||
     land.size!==33&&land.size!==65||land.heights[land.heights.length>>1]!==0||
     !sameCrop(saved,fresh)||keepTerrain(saved,fresh))return saved
  // A stale global terrain credit must not look like the source of a new
  // detailed grid. The English survey may also have supplied building data.
  const prior=saved.scenery
  const sources=new Set<Scenery['sources'][number]>((prior?.sources??[]).filter(s=>s!=='dem'&&s!=='mapterhorn'))
  sources.add(land.source)
  return {...saved,scenery:{
    ...(prior??{lawns:[],groves:[],trees:[],date:land.date}),terrain:land,sources:[...sources]
  }}
}

// Terrain and building refreshes can succeed independently. Replace the
// building and landmark index space as a unit, leaving saved routes intact.
export function updateBuildings(saved:Town,fresh:Town):Town{
  if(!sameCrop(saved,fresh))return saved
  // Legacy water omitted island contours. The indices refer to the
  // freshly extracted polygons, so copy them together even when there
  // are no buildings on the island or the roof survey is unavailable.
  const land=updateTerrain(saved,fresh)
  const upgraded=fresh.waterHoles?{...land,water:fresh.water,waterHoles:fresh.waterHoles}:land
  if(fresh.waterHoles&&!saved.waterHoles&&!saved.scenery?.trees.length&&fresh.scenery?.trees.length){
    const old=upgraded.scenery??{date:fresh.scenery.date,lawns:[],groves:[],sources:[]}
    const sources=new Set<Scenery['sources'][number]>(old.sources)
    sources.add('canopy')
    upgraded.scenery={...old,sources:[...sources],trees:fresh.scenery.trees}
  }
  const {buildings,buildingInfo,landmarks}=fresh
  if(!buildings.length||buildings.length*2<saved.buildings.length||
     buildingInfo?.length!==buildings.length||buildings.some(r=>r.length<3)||
     saved.landmarks?.length&&!landmarks?.length)return upgraded
  const prior=volumes(saved),current=volumes(fresh)
  const info=buildingInfo.slice()
  for(const [key,i] of current){
    const j=prior.get(key)
    if(i<0||j==null||j<0)continue
    info[i]=fillGaps(saved.buildingInfo![j],info[i],saved.buildings[j],buildings[i])
  }
  // Vegetation stays aligned with the saved street layer. A partial
  // survey can leave contributions from both vintages on the map.
  let scenery=upgraded.scenery
  const layers=fresh.scenery?.sources.filter(s=>s!=='canopy'&&s!=='dem'&&s!=='mapterhorn')
  if(layers?.length&&fresh.scenery){
    // A roof-colour sample can use a tree mask without loading any trees.
    // Claiming a new canopy layer would hide the old decorative park trees.
    const sources=new Set([...(scenery?.sources??[]),...layers])
    scenery={...(scenery??{lawns:[],groves:[],trees:[]}),sources:[...sources],date:fresh.scenery.date}
  }
  return {...upgraded,buildings,buildingInfo:info,landmarks,scenery}
}

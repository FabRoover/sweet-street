import type {Scenery,Town} from './types.js'

export const terrainVersion=1
type Terrain=NonNullable<Scenery['terrain']>

export function validTerrain(t?:Terrain):t is Terrain{
  return !!t&&Number.isInteger(t.size)&&t.size>=2&&t.size<=65&&
    Array.isArray(t.heights)&&t.heights.length===t.size*t.size&&
    t.heights.every(h=>Number.isFinite(h)&&Math.abs(h)<10000)
}

function quality(scenery:Scenery){
  const t=scenery.terrain!
  // A pre-versioning board may carry 'ea' for roofs alongside 'dem'
  // for terrain. Without 'dem' any English elevations came from LiDAR.
  const source=t.source??(scenery.sources.includes('dem')?'dem':scenery.sources.includes('ea')?'ea':undefined)
  return source==='ea'?3:source==='mapterhorn'?2:1
}

// Shared by signed building refreshes and legacy map migration. A survey
// outage, a missing high zoom or a previous-format server response cannot
// replace a better surface already attached to a player's course.
export function keepTerrain(saved:Town,fresh:Town):boolean{
  const a=saved.scenery?.terrain,b=fresh.scenery?.terrain
  if(!validTerrain(a))return false
  if(!validTerrain(b))return true
  if((a.version??0)>(b.version??0))return true
  const before=quality(saved.scenery!),after=quality(fresh.scenery!)
  if(before!==after)return before>after
  if(a.spacing&&b.spacing&&a.spacing!==b.spacing)return a.spacing<b.spacing
  if(a.size!==b.size)return a.size>b.size
  if((a.filled??0)<(b.filled??0))return true
  return !!(a.date&&b.date&&a.date>b.date)
}

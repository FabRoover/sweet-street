import type {Town} from '../shared/types'
import {keepTerrain} from '../shared/terrain'
import {position} from '../shared/mercator'
import type {Board} from './extras'

// Historic saves can lack a signature (the bundled map) or come from a
// retired local server. Even then, never replace a player's course with a
// different one at the same address.
function sameCourse(a:Town,b:Town){
  if(a.radius!==b.radius)return false
  if(a.grid&&(!b.grid||Math.abs(a.grid.x-b.grid.x)>1e-7||Math.abs(a.grid.y-b.grid.y)>1e-7))return false
  return JSON.stringify(a.nodes)===JSON.stringify(b.nodes)&&JSON.stringify(a.edges)===JSON.stringify(b.edges)
}

type Send=(path:string,data:unknown)=>Promise<Response>
// An otherwise valid footprint layer can arrive before any of the optional
// building surveys or roof imagery. Don't cache that as a full day's check.
export function hasRoofData(town:Town){
  return !!(town.scenery?.sources.some(s=>s!=='canopy'&&s!=='dem'&&s!=='ea'&&s!=='mapterhorn')||
    town.buildingInfo?.some(b=>b?.roofShape||b?.survey||b?.roofMaterial||b?.roofColour!=null||b?.imageColour!=null))
}

export async function latestBuildings(board:Board,demo:Town,send:Send){
  const first=await check(board,demo,send)
  if(!first||hasRoofData(first.town))return first
  // A second pass can use the server's now-warm tiles. Send the verified
  // copy even for legacy maps so this never builds the same course twice.
  try{return await check(first,demo,send)??first}catch{return first}
}

async function check(board:Board,demo:Town,send:Send){
  const {town,stamp,place}=board
  const example=!place&&sameCourse(town,demo)
  if(stamp||example){
    const body=stamp?{refresh:true,town,stamp}:{refresh:true,example:true}
    const response=await send('restore',body)
    if(response.ok){
      const next=await response.json()
      if(!next.refreshed||!next.stamp)return
      if(next.stamp===stamp)return {town,stamp}
      if(next.town&&sameCourse(town,next.town)&&!keepTerrain(town,next.town))return {town:next.town as Town,stamp:String(next.stamp)}
      return
    }
    // Retry from coordinates only if the server explicitly rejected an
    // old signature. An outage should not trigger another network request.
    if(response.status!==409)return
  }
  const [lon,lat]=town.grid?position(town.grid,{x:0,y:0}):[place?.lon,place?.lat]
  if(lon==null||lat==null)return
  const response=await send('build',{refresh:true,lat,lon,via:place?.via??town.via})
  if(!response.ok)return
  const next:{stamp?:string;town?:Town}=await response.json()
  const candidate=next.town
  if(!next.stamp||!candidate||!sameCourse(town,candidate)||keepTerrain(town,candidate)||!candidate.buildings.length||
     candidate.buildings.length<town.buildings.length*.5)return
  // With no valid signature the server cannot merge any saved details.
  // Defer migration if a missing data source would erase known roofs.
  for(const key of ['roofShape','survey'] as const){
    if(town.buildingInfo?.some(b=>b[key])&&!candidate.buildingInfo?.some(b=>b[key]))return
  }
  return {town:candidate,stamp:next.stamp}
}

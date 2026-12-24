import type {Town,Scenery} from '../shared/types.js'
import {aerial} from './aerial.js'
import {sentinel,canopy} from './satellite.js'
import {lidar} from './lidar.js'
import {landscape,roofColours} from './landscape.js'
import {relief} from './roof-relief.js'
import {frenchBuildings} from './bd-topo.js'
import {globalGround,terrain} from './terrain.js'
import {overture} from './overture.js'

// Only the shared map needs these samples. Never send the underlying
// photographs to either player. Each layer can fail independently.
async function optional<T>(job:Promise<T>,signal:AbortSignal){
  const expired=new Promise<undefined>(resolve=>{
    if(signal.aborted)resolve(undefined)
    else signal.addEventListener('abort',()=>resolve(undefined),{once:true})
  })
  return Promise.race([job.catch(()=>undefined),expired])
}

export async function enhance(town:Town,signal=AbortSignal.timeout(6700),buildingsOnly=false){
  if(!town.grid||signal.aborted)return town
  const [s2,chm,photo,heights,ground,updates,buildings]=await Promise.all([
    optional(sentinel(town,signal),signal),optional(canopy(town,signal),signal),
    optional(aerial(town,signal),signal),optional(lidar(town,signal),signal),
    buildingsOnly?undefined:optional(globalGround(town,signal),signal),optional(frenchBuildings(town,signal),signal),
    optional(overture(town,signal),signal)
  ])
  const sources:Scenery['sources']=[]
  if(s2)sources.push('sentinel')
  if(chm)sources.push('canopy')
  if(photo)sources.push(photo.source)
  if(heights)sources.push('ea')
  let land=!buildingsOnly&&heights?terrain(town.radius,heights.ground):undefined
  if(!land&&ground){
    land=terrain(town.radius,ground)
    if(land)sources.push('dem')
  }
  if(buildings?.size){
    const infos=town.buildingInfo??=town.buildings.map(()=>({}))
    for(const [i,change] of buildings)Object.assign(infos[i]??={},change)
    sources.push('overture')
  }
  if(updates){
    const infos=town.buildingInfo??=town.buildings.map(()=>({}))
    for(const [i,change] of updates)Object.assign(infos[i]??={},change)
    sources.push('bdtopo')
  }
  if(!sources.length)return town
  const images={sentinel:s2,canopy:chm,aerial:photo}
  const scenery:Scenery={sources,date:new Date().toISOString().slice(0,10),lawns:[],groves:[],trees:[]}
  if(land)scenery.terrain=land
  if(!buildingsOnly)landscape(town,images,scenery)
  roofColours(town,images)
  if(heights)relief(town,heights)
  town.scenery=scenery
  return town
}

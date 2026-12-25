import type {Town,Scenery} from '../shared/types.js'
import {aerial} from './aerial.js'
import {sentinel,canopy} from './satellite.js'
import {lidar} from './lidar.js'
import {landscape,roofColours} from './landscape.js'
import {relief} from './roof-relief.js'
import {frenchBuildings} from './bd-topo.js'
import {globalGround,survey} from './terrain.js'
import {mapterhorn} from './mapterhorn.js'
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

// Start the global fallback early enough for it to finish during a partial
// outage. A fast detailed survey makes no requests to the fallback host.
async function surveys(town:Town,signal:AbortSignal,roofs=true){
  const stop=new AbortController(),active=AbortSignal.any([signal,stop.signal])
  let high:ReturnType<typeof mapterhorn>|undefined,backup:ReturnType<typeof globalGround>|undefined
  const start=()=>backup??=optional(globalGround(town,active),active)
  const timer=setTimeout(start,1200)
  const detailed=()=>high??=optional(mapterhorn(town,active),active).then(data=>{
    if(data)clearTimeout(timer)
    return data
  })
  // Allow quick English surveys to finish without also downloading WebP
  // data. Outside England lidar() returns immediately and we start now.
  const next=setTimeout(detailed,450)
  try{
    const heights=await optional(lidar(town,signal,undefined,roofs),signal)
    const land=survey(town,heights?.ground)??
      survey(town,undefined,await detailed())??
      survey(town,undefined,undefined,await start())
    return {heights,land}
  }finally{clearTimeout(timer);clearTimeout(next);stop.abort()}
}

export async function terrainOnly(town:Town,signal=AbortSignal.timeout(6700)):Promise<Scenery|undefined>{
  if(!town.grid||signal.aborted)return
  const {land}=await surveys(town,signal,false)
  if(!land?.source)return
  return {sources:[land.source],date:land.date!,terrain:land,lawns:[],groves:[],trees:[]}
}

export async function enhance(town:Town,signal=AbortSignal.timeout(6700),refresh=false){
  if(!town.grid||signal.aborted)return town
  const [s2,chm,photo,{heights,land},updates,buildings]=await Promise.all([
    optional(sentinel(town,signal),signal),optional(canopy(town,signal),signal),
    optional(aerial(town,signal),signal),surveys(town,signal),optional(frenchBuildings(town,signal),signal),
    optional(overture(town,signal),signal)
  ])
  const sources:Scenery['sources']=[]
  if(s2)sources.push('sentinel')
  if(chm)sources.push('canopy')
  if(photo)sources.push(photo.source)
  if(heights?.hasSurface)sources.push('ea')
  if(land?.source&&!sources.includes(land.source))sources.push(land.source)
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
  if(!refresh)landscape(town,images,scenery)
  roofColours(town,images)
  if(heights?.hasSurface)relief(town,heights)
  town.scenery=scenery
  return town
}

import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { Town, Place, Point } from '../shared/types.js'
import {extract,type Tile} from './map-data.js'
import coventGarden from './maps-example.json' with {type:'json'}
import {lookup, supported} from '../shared/places.js'
import {gridFor} from '../shared/mercator.js'
import {enhance,terrainOnly} from './scenery.js'
import {updateBuildings,updateTerrain} from './building-refresh.js'

const headers = {'User-Agent':'SweetStreet/1.1 (street chase game)'}

export function search(query:string):Promise<Place[]> {
  return lookup(query,process.env.PHOTON_URL || undefined,{headers,signal:AbortSignal.timeout(15000)})
}

// A versioned tile URL comes from TileJSON. The tile cache uses only tile IDs.
let template='', expires=0
let lookingUp:Promise<string>|undefined
async function tileTemplate() {
  if (expires>Date.now()) return template
  if (!lookingUp) lookingUp=(async()=>{
    const r=await fetch('https://tiles.openfreemap.org/planet',{headers,signal:AbortSignal.timeout(7000)})
    if (!r.ok) throw Error()
    const {tiles}=await r.json() as {tiles:string[]}
    if (!/^https:\/\/tiles\.openfreemap\.org\/planet\/[\w-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(tiles[0])) throw Error()
    template=tiles[0]
    expires=Date.now()+6*3600000
    return template
  })().finally(()=>{lookingUp=undefined})
  return lookingUp
}

const cache=new Map<string,Uint8Array>()
const downloading=new Map<string,Promise<Uint8Array>>()
let active=0
const waiting:(()=>void)[]=[]
async function download(url:string) {
  if (active>=4) await new Promise<void>(resolve=>waiting.push(resolve))
  active++
  try {
    const r=await fetch(url,{headers,signal:AbortSignal.timeout(10000)})
    if (r.status===204) return new Uint8Array()
    if (r.status===404) expires=0 // Re-read TileJSON on the next build if a version was retired.
    if (!r.ok) throw Error()
    const bytes=new Uint8Array(await r.arrayBuffer())
    if (bytes.length>6*1024*1024) throw Error()
    while (cache.size>=16) cache.delete(cache.keys().next().value!)
    cache.set(url,bytes)
    return bytes
  } finally {
    active--
    waiting.shift()?.()
  }
}

const n = 2**14
async function getTile(x:number,y:number) {
  const url=(await tileTemplate()).replace('{z}','14').replace('{x}',String((x+n)%n)).replace('{y}',String(y))
  let bytes=cache.get(url)
  if (!bytes) {
    if (!downloading.has(url)) downloading.set(url,download(url).finally(()=>downloading.delete(url)))
    bytes=await downloading.get(url)!
  }
  return new VectorTile(new PbfReader(bytes))
}

// A large block or park can put the only real junction just off the board.
// Count road length rather than vertices, which mostly measure how curvy a
// street is. Weight routes near the address more than those at the edge.
export function streetCoverage(town:Town){
  const weight=(a:Point,b:Point)=>
    Math.hypot(a.x-b.x,a.y-b.y)/(1+Math.hypot(a.x+b.x,a.y+b.y)/300)
  let inside=0,outside=0
  const degree=town.nodes.map(()=>0)
  for(const e of town.edges){
    if(e.name&&(e.width||0)>=4.9)inside+=weight(town.nodes[e.a],town.nodes[e.b])
    degree[e.a]++;degree[e.b]++
  }
  for(const e of town.context||[])if(e.name&&e.width>=4.9)outside+=weight(e.a,e.b)
  const span=(axis:'x'|'y')=>{
    const values=town.nodes.map(p=>p[axis])
    return Math.max(...values)-Math.min(...values)
  }
  return {inside,outside,turns:degree.filter(d=>d>2).length,span:Math.min(span('x'),span('y'))}
}
async function loadArea({x,y,width}:NonNullable<Town['grid']>,radius:number,tiles:Map<string,Tile>){
  const span=radius/width, jobs:Promise<void>[]=[]
  for (let tx=Math.floor(x-span);tx<=Math.floor(x+span);tx++) {
    for (let ty=Math.floor(y-span);ty<=Math.floor(y+span);ty++) {
      const id=tx+'/'+ty
      if (tiles.has(id) || ty<0 || ty>=n) continue
      jobs.push(getTile(tx,ty).then(tile=>{
        tiles.set(id,{tile,left:(tx-x)*width,top:(ty-y)*width,width})
      }))
    }
  }
  await Promise.all(jobs)
  return [...tiles.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([,v])=>v)
}

// Only accepts a verified snapshot or the server's own bundled example.
// Read the original crop directly. Choosing a radius again could move the
// boundary or give a favourite a different race course after a map release.
export async function refreshBuildings(saved:Town){
  const {grid,radius}=saved
  if(!grid||!(radius>0&&radius<=520&&grid.width>radius))return saved
  let fresh:Town
  try{
    fresh=extract(await loadArea(grid,radius,new Map()),radius)
  }catch{
    // Elevations need only the verified crop, even if no new street or
    // building tiles are available. Do not replace the saved graph.
    const scenery=await terrainOnly(saved)
    return scenery?updateTerrain(saved,{...saved,scenery}):saved
  }
  fresh.grid=grid
  // Only regenerate trees if an older water mask hid the whole canopy.
  // Keep any new trees clear of the player's saved streets.
  const restoreCanopy=!!fresh.waterHoles&&!saved.waterHoles&&!saved.scenery?.trees.length
  if(restoreCanopy){fresh.nodes=saved.nodes;fresh.edges=saved.edges}
  await enhance(fresh,undefined,!restoreCanopy)
  return updateBuildings(saved,fresh)
}

export async function makeTown(lat:number,lon:number):Promise<Town> {
  if (!supported(lat,lon)) throw Error('Choose a location within the street map.')
  const {x,y,width}=gridFor(lat,lon)
  const tiles=new Map<string,Tile>()
  // Try the local block, then widen only when there are too few turns.
  const max=Math.min(520,Math.floor(width*.98))
  const radii=[...new Set([220,280,350,520].map(r=>Math.min(max,r)))]
  let best:Town|undefined
  let checkJoin=false
  for (const radius of radii) {
    let ordered:Tile[]
    try {ordered=await loadArea({x,y,width},radius,tiles)} catch {
      if (best && best.nodes.length>=8) break
      throw Error('Street data is unavailable. Try again or use the example map.')
    }
    let town:Town
    try {
      town=extract(ordered,radius)
      if (town.edges.length>1400 && radius===radii[0]) town=extract(ordered,170)
    } catch {
      throw Error('Could not read these streets. Try a nearby place or the example map.')
    }
    if(checkJoin&&best){
      const prior=streetCoverage(best),next=streetCoverage(town)
      if(town.edges.length<=1500&&next.inside>prior.inside+75&&next.outside<prior.outside*.8)best=town
      break
    }
    if (!best || town.nodes.length>=best.nodes.length) best=town
    if (town.nodes.length>=17 && town.edges.length-town.nodes.length+1>=2){
      const {inside,outside,turns,span}=streetCoverage(town)
      // Two sides of one divided road can look like several loops. Widen
      // the crop if the chase would still be confined to one narrow strip.
      if(radius<350&&(turns<10||span<radius*1.2))continue
      checkJoin=radius===220&&town.edges.length<950&&outside>Math.max(120,inside*.55)
      if(!checkJoin)break
    }
  }
  if (!best || best.nodes.length<8) throw Error('Too few mapped streets here. Try a nearby town or a busier road.')
  best.grid={x,y,width}
  // A delayed or unavailable image service must never prevent a race.
  try{return await enhance(best)}catch{return best}
}

export async function example():Promise<Town> {
  return structuredClone(coventGarden) as Town
}

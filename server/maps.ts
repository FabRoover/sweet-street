import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { Town, Place, Point } from '../shared/types.js'
import {extract,type Tile} from './map-data.js'
import coventGarden from './maps-example.json' with {type:'json'}
import {lookup, supported} from '../shared/places.js'

const headers = {'User-Agent':'SweetStreet/1.1 (street chase game)'}

export function search(query:string):Promise<Place[]> {
  return lookup(query,process.env.PHOTON_URL || undefined,{headers,signal:AbortSignal.timeout(8500)})
}

// A versioned tile URL comes from TileJSON. Cache whole tiles by ID in memory,
// never individual searches or resolved house numbers.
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
  for(const e of town.edges)if(e.name&&(e.width||0)>=5)inside+=weight(town.nodes[e.a],town.nodes[e.b])
  for(const e of town.context||[])if(e.name&&e.width>=5)outside+=weight(e.a,e.b)
  return {inside,outside}
}
export async function makeTown(lat:number,lon:number):Promise<Town> {
  if (!supported(lat,lon)) throw Error('Choose a location within the street map.')
  const phi=lat*Math.PI/180
  const x=(lon+180)/360*n, y=(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n
  const width=40075016.69*Math.cos(phi)/n
  const tiles=new Map<string,Tile>()
  // Try the local block, then widen only when there are too few turns.
  const max=Math.min(520,Math.floor(width*.98))
  const radii=[...new Set([220,280,350,520].map(r=>Math.min(max,r)))]
  let best:Town|undefined
  let checkJoin=false
  for (const radius of radii) {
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
    try {await Promise.all(jobs)} catch {
      if (best && best.nodes.length>=8) break
      throw Error('Street data is unavailable. Try again or use the example map.')
    }
    const ordered=[...tiles.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([,v])=>v)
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
      const {inside,outside}=streetCoverage(town)
      checkJoin=radius===220&&town.edges.length<950&&outside>Math.max(120,inside*.55)
      if(!checkJoin)break
    }
  }
  if (!best || best.nodes.length<8) throw Error('Too few mapped streets here. Try a nearby town or a busier road.')
  return best
}

export async function example():Promise<Town> {
  return structuredClone(coventGarden) as Town
}


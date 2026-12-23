import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { Town, Place, Point } from '../shared/types.js'
import { addShortcuts, clip, distance, network, polygon, type Segment } from './maps-graph.js'
import coventGarden from './maps-example.json' with {type:'json'}

const headers = {'User-Agent':'SweetStreet/1.0 (two-player street chase game)'}
const attribution = 'OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors'
const publicSearch = 'https://photon.komoot.io/api/'
const supported = (lat:number,lon:number) => Number.isFinite(lat) && Number.isFinite(lon) &&
  Math.abs(lat)<=85 && Math.abs(lon)<=180

type SearchResult = {
  features:{properties:Record<string,string>; geometry:{coordinates:[number,number]}}[]
}

let nextSearch=0
const recentSearches:number[]=[]

// On explicit submission only. Never forward the game URL, room or user IP,
// and do not write users' searches or resolved addresses to disk.
export async function search(query:string):Promise<Place[]> {
  const q = query.trim().replace(/\s+/gu,' ')
  if (q.length < 2 || q.length > 180) throw Error('Enter a place or address of 2 to 180 characters.')
  const coord=q.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/)
  if (coord) {
    const lat=+coord[1], lon=+coord[2]
    if (!supported(lat,lon)) throw Error('Coordinates are outside the street map.')
    return [{label:q,lat,lon}]
  }
  const backend=process.env.PHOTON_URL || publicSearch
  if (backend===publicSearch) {
    const now=Date.now()
    while (recentSearches.length && recentSearches[0]<now-3600000) recentSearches.shift()
    if (recentSearches.length >= 40) throw Error('Address search needs a break. Try coordinates or the example map.')
    if (now<nextSearch) throw Error('Please wait a moment before searching again.')
    nextSearch=now+1500
    recentSearches.push(now)
  }
  try {
    const url = new URL(backend)
    url.searchParams.set('q',q.replace(/\bU\.?K\.?$/i,'United Kingdom'))
    url.searchParams.set('limit','7')
    url.searchParams.set('lang','en')
    const r = await fetch(url,{headers,signal:AbortSignal.timeout(8500)})
    if (!r.ok) throw Error()
    const results = await r.json() as SearchResult
    const places:Place[]=[]
    for (const feature of results.features) {
      const [lon,lat]=feature.geometry.coordinates, p=feature.properties
      if (!supported(lat,lon)) continue
      const parts=[p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.street && p.city ? '' : p.district,
        p.city || p.county,p.state,p.postcode,p.country]
      const label = [...new Set(parts.filter(v=>typeof v==='string' && v.trim()))].join(', ').slice(0,200)
      if (label && !places.some(other=>other.label===label || (other.lat===lat && other.lon===lon))) places.push({label,lat,lon})
    }
    return places.slice(0,5)
  } catch {
    throw Error('Place search is unavailable. Try again, enter latitude, longitude or use the example map.')
  }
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

function roadRank(p:Record<string,number|string|boolean>) {
  if (p.indoor || p.brunnel==='tunnel' || p.access==='no' || p.access==='private' ||
    p.service==='parking_aisle' || p.service==='driveway' || p.expressway || p.ramp) return -1
  switch (p.class) {
    case 'primary': case 'secondary': case 'tertiary': case 'minor': case 'trunk': return 0
    case 'track': case 'service': return 2
    case 'path':
      if (p.subclass==='pedestrian') return 1
      if (p.subclass==='platform' || p.subclass==='corridor') return -1
      return 3
    default: return -1
  }
}

type Tile = {tile:VectorTile; left:number; top:number; width:number}
const layers = ['transportation','transportation_name','landcover','landuse','water','building']

function extract(tiles:Tile[], radius:number):Town {
  const buildings:Point[][]=[], parks:Point[][]=[], water:Point[][]=[]
  const roads:Segment[]=[], labels:Segment[]=[]
  for (const {tile,left,top,width} of tiles) {
    const box={left:Math.max(-radius,left),top:Math.max(-radius,top),
      right:Math.min(radius,left+width),bottom:Math.min(radius,top+width)}
    if (box.left>=box.right || box.top>=box.bottom) continue
    for (const key of layers) {
      const layer=tile.layers[key]
      if (!layer) continue
      const unit=width/layer.extent
      const project=(p:Point)=>({x:left+p.x*unit,y:top+p.y*unit})
      for (let i=0;i<layer.length;i++) {
        const f=layer.feature(i), p=f.properties
        const isLabel=key==='transportation_name'
        const isStreet=isLabel || key==='transportation'
        const rank=isStreet ? roadRank(p) : -1
        if (isStreet && (f.type!==2 || rank<0 || (isLabel && !p.name))) continue
        if (!isStreet && f.type!==3) continue
        if (key==='landcover' && p.class!=='grass' && p.class!=='wood') continue
        if (key==='landuse' && !['park','playground','pitch','recreation_ground','forest'].includes(String(p.class))) continue
        if (key==='building' && (Number(p.render_min_height)>0 || Number(p.render_height)<2)) continue
        if (key==='water' && p.brunnel==='tunnel') continue
        const [x1,y1,x2,y2]=f.bbox()
        if (left+x2*unit<box.left || left+x1*unit>box.right || top+y2*unit<box.top || top+y1*unit>box.bottom) continue
        for (const line of f.loadGeometry()) {
          const path=line.map(project)
          if (isStreet) {
            const grade=Number(p.layer) || (p.brunnel==='bridge' ? 1 : 0)
            const list = isLabel ? labels : roads
            const name = isLabel ? String(p.name).slice(0,64) : undefined
            for (let j=1;j<path.length;j++) {
              const ends=clip(path[j-1],path[j],box)
              if (ends && distance(...ends)>.1) list.push({a:ends[0],b:ends[1],grade,rank,name})
            }
          } else {
            const isBuilding=key==='building'
            const ring=polygon(path,box,isBuilding ? 24 : 70,isBuilding ? 48 : 85)
            if (ring.length) (isBuilding ? buildings : key==='water' ? water : parks).push(ring)
          }
        }
      }
    }
  }
  const proximity=(ring:Point[])=>Math.hypot(ring[0].x,ring[0].y)
  buildings.sort((a,b)=>proximity(a)-proximity(b))
  roads.sort((a,b)=>a.rank-b.rank)
  const graph=network(roads.slice(0,4000),labels.slice(0,4000))
  return {...graph,parks:parks.slice(0,80),buildings:buildings.slice(0,250),water:water.slice(0,60),radius,attribution}
}

export async function makeTown(lat:number,lon:number):Promise<Town> {
  if (!supported(lat,lon)) throw Error('Choose a location within the street map.')
  const phi=lat*Math.PI/180
  const x=(lon+180)/360*n, y=(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n
  const width=40075016.69*Math.cos(phi)/n
  const tiles=new Map<string,Tile>()
  // Try the local block, then widen only when there are too few turns.
  const max=Math.min(520,Math.floor(width*.98))
  const radii=[...new Set([220,350,520].map(r=>Math.min(max,r)))]
  let best:Town|undefined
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
      if (town.edges.length>210 && radius===radii[0]) town=extract(ordered,170)
    } catch {
      throw Error('Could not read these streets. Try a nearby place or the example map.')
    }
    if (!best || town.nodes.length>=best.nodes.length) best=town
    if (town.nodes.length>=17 && town.edges.length-town.nodes.length+1>=2) break
  }
  if (best && best.nodes.length>=4) addShortcuts(best)
  if (!best || best.nodes.length<8) throw Error('Too few mapped streets here. Try a nearby town or a busier road.')
  return best
}

export async function example():Promise<Town> {
  return structuredClone(coventGarden) as Town
}

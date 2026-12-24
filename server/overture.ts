import {gunzipSync} from 'node:zlib'
import {PMTiles,Compression,SharedPromiseCache,type Source} from 'pmtiles'
import {PbfReader} from 'pbf'
import {VectorTile,classifyRings} from '@mapbox/vector-tile'
import {siteOf} from '../shared/roof-basis.js'
import type {BuildingInfo,Point,Town} from '../shared/types.js'
import {architecture,measure} from './building-data.js'

// Overture Maps Foundation, buildings theme. Only use source records
// attributed to OpenStreetMap. Query the same z14 tiles as the street map.
// The archive is far too large to download: require exact byte ranges.
const calendar='https://docs.overturemaps.org/release-calendar.json'
const bucket='https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/'
const known='2026-12-16.0'
let versions:string[]=[],expires=0
async function releases(signal:AbortSignal){
  if(Date.now()<expires)return versions
  let ids:string[]=[]
  try{
    const r=await fetch(calendar,{signal:AbortSignal.any([signal,AbortSignal.timeout(1400)]),redirect:'error'})
    const body=await limited(r,65536)
    const today=new Date().toISOString().slice(0,10)
    const rows=JSON.parse(new TextDecoder().decode(body)).releases
    // Future releases are listed with null schemaVersion.
    for(const row of rows){
      const id=row.dataVersion
      if(row.schemaVersion&&typeof id==='string'&&/^\d{4}-\d\d-\d\d\.\d{1,3}$/.test(id)&&id.slice(0,10)<=today)ids.push(id)
    }
    ids.reverse()
  }catch{ /* A recent, previously validated release can outlive a calendar outage. */ }
  expires=Date.now()+(ids.length?6*3600_000:120_000)
  versions=[...new Set([...ids,...versions,known])].slice(0,2)
  return versions
}
async function limited(r:Response,limit:number){
  if(!r.ok||!r.body||Number(r.headers.get('content-length'))>limit){
    await r.body?.cancel()
    throw Error('Missing or oversized map response')
  }
  const reader=r.body.getReader(),out=new Uint8Array(limit)
  let size=0
  while(true){
    const {done,value}=await reader.read()
    if(done)break
    if(size+value.length>limit){await reader.cancel();throw Error('Oversized map response')}
    out.set(value,size);size+=value.length
  }
  return size===limit?out.buffer:out.buffer.slice(0,size)
}
// Reuse compressed bytes only. The HTTP server admits four simultaneous
// builds, each with at most one in-flight archive request at a time.
const ranges=new Map<string,ArrayBuffer>()
const MiB=1024*1024
let bytes=0
function archive(version:string,signal:AbortSignal){
  const url=bucket+version+'/buildings.pmtiles'
  // Dense centres can account for much more than a quarter of the bytes.
  // Let one tile take up to half the existing four-tile allowance.
  let budget=4*MiB,decoded=16*MiB
  const source:Source={
    getKey:()=>url,
    async getBytes(offset,length){
      signal.throwIfAborted()
      if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1||
        length>2*MiB||length>budget)throw Error('Out of range')
      budget-=length
      const key=version+':'+offset+':'+length
      const cached=ranges.get(key)
      if(cached)return {data:cached}
      const end=offset+length-1
      const r=await fetch(url,{signal,redirect:'error',headers:{Range:'bytes='+offset+'-'+end}})
      if(r.status!==206||!r.headers.get('content-range')?.startsWith('bytes '+offset+'-'+end+'/')){
        await r.body?.cancel()
        throw Error('Expected exact archive range')
      }
      const data=await limited(r,length)
      if(data.byteLength!==length)throw Error('Short map read')
      if(!ranges.has(key)){
        ranges.set(key,data);bytes+=length
        while(bytes>6*MiB||ranges.size>64){
          const oldest=ranges.keys().next().value!
          bytes-=ranges.get(oldest)!.byteLength;ranges.delete(oldest)
        }
      }
      return {data}
    }
  }
  function unpack(data:ArrayBuffer,compression:Compression,limit:number){
    signal.throwIfAborted()
    if(data.byteLength>limit)throw Error('Oversized tile')
    if(compression===Compression.None)return data
    if(compression!==Compression.Gzip)throw Error('Unsupported tile compression')
    const raw=gunzipSync(new Uint8Array(data),{maxOutputLength:limit})
    // Avoid a second full copy of a large tile. Never expose unused pool bytes.
    if(raw.buffer instanceof ArrayBuffer&&!raw.byteOffset&&raw.byteLength===raw.buffer.byteLength)return raw.buffer
    return Uint8Array.from(raw).buffer
  }
  const directories=new SharedPromiseCache(8,true,async(data,compression)=>unpack(data,compression,4*MiB))
  return new PMTiles(source,directories,async(data,compression)=>{
    const tile=unpack(data,compression,Math.min(8*MiB,decoded))
    decoded-=tile.byteLength
    return tile
  })
}

type Tags=Record<string,number|string|boolean>
type Shape=ReturnType<typeof measure>&{ring:Point[];info:BuildingInfo;part:boolean}
const forms=new Set(['dome','onion','pyramidal','cone','gabled','hipped','round','mansard','gambrel','skillion','flat'])
function attributes(p:Tags){
  if(p.is_underground||p['@geometry_source']!=='OpenStreetMap'||typeof p.sources!=='string'||p.sources.length>4096)return
  const sources=JSON.parse(p.sources)
  if(!Array.isArray(sources)||!sources.length||!sources.every(s=>s.provider==='osm'))return
  const info=architecture({...p,colour:p.facade_color,material:p.facade_material,levels:p.num_floors})
  if(info.roofShape&&!forms.has(info.roofShape))delete info.roofShape
  if(typeof p.roof_height==='number'&&p.roof_height>0&&p.roof_height<=300&&info.roofShape&&info.roofShape!=='flat')
    info.roofRise=p.roof_height
  return info
}

// The two vector sources use independent simplification, IDs and rounding.
// Compare complete outer contours and elevations, never just the label or
// centre point. Leave cropped or ambiguous parts alone.
function nearEdge(ring:Point[],other:Point[],tolerance:number){
  const step=Math.max(1,Math.ceil(ring.length/12))
  for(let i=0;i<ring.length;i+=step){
    const p=ring[i]
    if(!other.some((a,j)=>{
      const b=other[(j+1)%other.length],x=b.x-a.x,y=b.y-a.y,u=p.x-a.x,v=p.y-a.y
      const t=Math.max(0,Math.min(1,(u*x+v*y)/(x*x+y*y||1)))
      return (u-t*x)**2+(v-t*y)**2<=tolerance*tolerance
    }))return false
  }
  return true
}

function outlineMatch(ring:Point[],shapes:Shape[],old?:BuildingInfo){
  const b=measure(ring)
  if(b.area<3)return
  // A small annex can share its parent record without being the building.
  if(!old&&(b.area<25||Math.min(b.maxX-b.minX,b.maxY-b.minY)<3))return
  let best:Shape|undefined,score=Infinity,second=Infinity
  for(const s of shapes){
    const error=Math.max(Math.abs(s.minX-b.minX),Math.abs(s.minY-b.minY),Math.abs(s.maxX-b.maxX),Math.abs(s.maxY-b.maxY))
    if(error>1.45||Math.abs(s.area-b.area)>.15*b.area+1)continue
    const base=old?Math.abs((s.info.base||0)-(old.base||0)):0
    const top=old?.height&&s.info.height?Math.abs(s.info.height-old.height):0
    if(old&&(s.part||old.group!=null||old.base)&&(base>1.1||top>1.1))continue
    if(!nearEdge(ring,s.ring,1.5)||!nearEdge(s.ring,ring,1.5))continue
    const distance=error+base+top
    if(distance<score){second=score;score=distance;best=s}
    else second=Math.min(second,distance)
  }
  if(!best||(!old&&second<Infinity)||second-score<.15)return
  return best
}

function match(ring:Point[],old:BuildingInfo,shapes:Shape[]){
  const best=outlineMatch(ring,shapes,old)
  if(!best)return
  const data=best.info,update:BuildingInfo={}
  if(data.roofShape&&!old.roofShape){
    update.roofShape=data.roofShape
    const rise=(old.height??data.height??0)-(old.base??0)
    if(data.roofRise&&rise>0)update.roofRise=Math.min(rise,data.roofRise)
  }
  if(data.material&&!old.material&&old.colour==null)update.material=data.material
  if(data.roofMaterial&&!old.roofMaterial&&old.roofColour==null)update.roofMaterial=data.roofMaterial
  if(data.colour!=null&&old.colour==null&&!old.material)update.colour=data.colour
  if(data.roofColour!=null&&old.roofColour==null&&!old.roofMaterial)update.roofColour=data.roofColour
  if(data.levels&&!old.levels)update.levels=data.levels
  if(data.kind&&!old.kind)update.kind=data.kind
  if(Object.keys(update).length)return update
}

// Overture stores use on the building and detailed roofs on its parts.
// Keep only the use of a multipart shell, never its height or roof profile.
function shellKind(p:Tags){
  const kind=String(p.class??p.subtype??'')
  if((!p.subtype||p.subtype==='religious')&&
    /^(place_of_worship|church|chapel|cathedral|basilica|mosque|temple|synagogue|shrine|monastery|religious)$/.test(kind))return kind
  if((!p.subtype||/^(civic|education|entertainment)$/.test(String(p.subtype)))&&
    /^(civic|government|town_hall|courthouse|museum|arts_centre|theatre|gallery|library)$/.test(kind))return kind
}

const shellLimit=768
function applyShells(town:Town,shells:Shape[],changes:Map<number,BuildingInfo>,protectedRoots:Set<number>){
  if(shells.length>=shellLimit||!shells.some(s=>s.info.kind))return
  const info=town.buildingInfo??[],g=town.grid!
  const marks=new Map((town.landmarks??[]).map(m=>[m.building,m]))
  const seamX=(Math.round(g.x)-g.x)*g.width,seamY=(Math.round(g.y)-g.y)*g.width
  const clipped=(p:Point)=>Math.abs(p.x)>=town.radius-.06||Math.abs(p.y)>=town.radius-.06||
    Math.abs(p.x-seamX)<.06||Math.abs(p.y-seamY)<.06
  const claims=new Map<Shape,number>()
  const groups=new Map<number,number[]>()
  for(const [i,ring] of town.buildings.entries()){
    const b=info[i],root=b?.group??i
    if(!groups.has(root))groups.set(root,[])
    groups.get(root)!.push(i)
    if(root!==i)continue
    const footprint=marks.get(i)?.footprint
    if(!footprint&&b?.base)continue
    const outline=footprint??ring
    if(outline.length<3||outline.some(clipped))continue
    const shell=outlineMatch(outline,shells)
    if(shell?.info.kind&&!shell.ring.some(clipped))claims.set(shell,claims.has(shell)?-1:i)
  }
  for(const [shell,root] of claims){
    if(root<0||protectedRoots.has(root))continue
    const kind=shell.info.kind!,members=groups.get(root)!
    const conflicts=(use?:string)=>use&&use!=='attraction'&&use!==kind
    if(conflicts(marks.get(root)?.kind)||members.some(i=>{
      const b=info[i],extra=changes.get(i)
      return conflicts(b?.kind)||conflicts(extra?.kind)||
        /^(glass|steel|metal)$/.test(b?.material??extra?.material??'')||(b?.levels??extra?.levels??0)>12
    }))continue
    for(const i of members)if(info[i]?.kind!==kind)changes.set(i,{...changes.get(i),kind})
  }
}

function collect(data:ArrayBuffer,x:number,y:number,town:Town,shapes:Shape[],shells:Shape[]){
  const g=town.grid!,r=town.radius
  const tile=new VectorTile(new PbfReader(new Uint8Array(data)))
  for(const key of ['building','building_part']){
    const layer=tile.layers[key]
    if(!layer||!layer.extent||layer.length>25000)continue
    const project=(p:Point)=>({x:(x-g.x+p.x/layer.extent)*g.width,y:(y-g.y+p.y/layer.extent)*g.width})
    for(let i=0;i<layer.length&&shapes.length<3000;i++){
      const f=layer.feature(i)
      const parent=!!f.properties.has_parts
      if(f.type!==3||parent&&(key!=='building'||shells.length>=shellLimit))continue
      const [a,b,c,d]=f.bbox()
      const lo=project({x:a,y:b}),hi=project({x:c,y:d})
      if(lo.x>r||lo.y>r||hi.x< -r||hi.y< -r)continue
      let info=attributes(f.properties)
      if(!info)continue
      if(parent)info={kind:shellKind(f.properties)}
      for(const [outer] of classifyRings(f.loadGeometry())){
        if(outer.length>420||outer.length<4)continue
        if(parent?shells.length>=shellLimit:shapes.length>=3000)break
        const ring=outer.map(project)
        const target=parent?shells:shapes
        target.push({...measure(ring),ring,part:key==='building_part',info})
      }
    }
  }
}

export async function overture(town:Town,signal:AbortSignal):Promise<Map<number,BuildingInfo>|undefined>{
  const g=town.grid,r=town.radius
  if(!g||signal.aborted||!town.buildings.length||!(r>0&&r<=520&&g.width>0&&g.x>=0&&g.x<16384&&g.y>=0&&g.y<16384))return
  const active=AbortSignal.any([signal,AbortSignal.timeout(4800)])
  const span=Math.min(.98,r/g.width)
  const coords:{x:number;y:number}[]=[]
  for(let x=Math.floor(g.x-span);x<=Math.floor(g.x+span);x++)
    for(let y=Math.floor(g.y-span);y<=Math.floor(g.y+span);y++)
      if(y>=0&&y<16384)coords.push({x,y})
  const distance=(p:Point)=>p.x===Math.floor(g.x)&&p.y===Math.floor(g.y)?-1:Math.hypot(p.x+.5-g.x,p.y+.5-g.y)
  coords.sort((a,b)=>distance(a)-distance(b))
  for(const version of await releases(active)){
    if(active.aborted)return
    const file=archive(version,active)
    try{await file.getHeader()}catch{continue}
    const shapes:Shape[]=[],shells:Shape[]=[]
    for(const {x,y} of coords.slice(0,4)){
      if(active.aborted)break
      try{
        const result=await file.getZxy(14,(x+16384)%16384,y,active)
        if(result)collect(result.data,x,y,town,shapes,shells)
      }catch{ /* Keep previously decoded tiles if a neighbour is unavailable. */ }
    }
    if(signal.aborted||!shapes.length&&!shells.length)return
    const changes=new Map<number,BuildingInfo>()
    const protectedRoots=new Set<number>()
    for(const [i,ring] of town.buildings.entries()){
      const old=town.buildingInfo?.[i]??{}
      if(old.survey||siteOf(town,old)||old.name==='Pantheon'&&Math.abs(g.x-8759.83)<.4&&Math.abs(g.y-6088.23)<.4){
        protectedRoots.add(old.group??i)
        continue
      }
      if(ring.length<3||ring.some(p=>Math.abs(p.x)>=r||Math.abs(p.y)>=r))continue
      const value=match(ring,old,shapes)
      if(value)changes.set(i,value)
    }
    applyShells(town,shells,changes,protectedRoots)
    return changes.size?changes:undefined
  }
}

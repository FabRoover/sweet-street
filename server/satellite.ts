import {addDecoder,BaseDecoder,fromUrl} from 'geotiff'
import {inflate} from 'node:zlib'
import {promisify} from 'node:util'
import {position} from '../shared/mercator.js'
import type {Town} from '../shared/types.js'

// The public rasters use DEFLATE. Let Node's worker pool decompress
// blocks so that large tiles do not hold up other players' clocks.
const unzip=promisify(inflate)
class NativeDeflate extends BaseDecoder{
  async decodeBlock(buffer:ArrayBufferLike){
    const bytes=await unzip(new Uint8Array(buffer),{maxOutputLength:16*1024*1024})
    return bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?
      bytes.buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  }
}
addDecoder(8,async()=>NativeDeflate,undefined,false)

export type Sample<T>=(x:number,y:number)=>T|undefined
export type Spectrum=[number,number,number,number] // red, green, blue, near infrared
type Grid=NonNullable<Town['grid']>
type Kind='sentinel'|'canopy'
type Window={url:string;tx:number;ty:number;x0:number;y0:number;x1:number;y1:number}
type Crop=Window & {pixels:Uint16Array|Uint8Array;w:number}

function compass(n:number,lat:boolean){
  return (lat?n<0?'S':'N':n<0?'W':'E')+Math.abs(n).toString().padStart(lat?2:3,'0')
}
function tileName(kind:Kind,x:number,y:number){
  if(kind==='sentinel'){
    const lat=compass(-y-1,true),lon=compass(((x+180)%360+360)%360-180,false)
    return 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/'+lat+
      '/ESA_WorldCover_10m_2021_v200_'+lat+lon+'_S2RGBNIR.tif'
  }
  let key=''
  for(let i=9;i>=0;i--)key+=String(((x>>i)&1)+2*((y>>i)&1))
  return 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/'+key+'.tif'
}
function projection(kind:Kind,grid:Grid){
  if(kind==='canopy')return (x:number,y:number)=>({x:(grid.x+x/grid.width)/16,y:(grid.y+y/grid.width)/16})
  return (x:number,y:number)=>{
    const [lon,lat]=position(grid,{x,y})
    return {x:lon,y:-lat}
  }
}
function size(kind:Kind){return kind==='sentinel'?12000:32768}

// Read only intersecting compressed tiles. The canopy map uses z10 quadkeys
// in Mercator. The reflectance mosaic uses 1° cells named by their SW corner.
export function windows(kind:Kind,town:Town){
  const out:Window[]=[]
  if(!town.grid)return out
  const project=projection(kind,town.grid),n=size(kind),pad=town.radius+1
  const a=project(-pad,-pad),b=project(pad,pad)
  for(let y=Math.floor(a.y);y<=Math.floor(b.y);y++)for(let x=Math.floor(a.x);x<=Math.floor(b.x);x++){
    const x0=Math.max(0,Math.floor((a.x-x)*n)),x1=Math.min(n,Math.ceil((b.x-x)*n))
    const y0=Math.max(0,Math.floor((a.y-y)*n)),y1=Math.min(n,Math.ceil((b.y-y)*n))
    if(x1<=x0||y1<=y0)continue
    out.push({tx:x,ty:y,x0,y0,x1,y1,url:tileName(kind,x,y)})
  }
  return out
}

// Do not retain decoded image blocks in the map cache. Bound simultaneous
// decodes on the small server, particularly for four-band 16-bit tiles.
let decoding=0
const waiting:(()=>void)[]=[]
async function crop(kind:Kind,area:Window,signal:AbortSignal):Promise<Crop>{
  if(decoding>=3)await new Promise<void>(resolve=>waiting.push(resolve))
  else decoding++
  try{
    signal.throwIfAborted()
    // Direct byte ranges keep failures on the crop promise, even when
    // several image reads time out in the same turn.
    const options={allowFullFile:false}
    const file=await fromUrl(area.url,options,signal)
    const image=await file.getImage()
    const {x0,y0,x1,y1}=area
    const sentinel=kind==='sentinel',tile=sentinel?1024:512
    if(image.getWidth()!==size(kind)||image.getHeight()!==size(kind)||
      image.getTileWidth()!==tile||image.getTileHeight()!==tile||
      image.getSamplesPerPixel()!==(sentinel?4:1))throw Error('Unexpected imagery layout')
    signal.throwIfAborted()
    const pixels=await image.readRasters({window:[x0,y0,x1,y1],interleave:true,signal})
    if(!(pixels instanceof Uint16Array||pixels instanceof Uint8Array))throw Error('Unexpected sample type')
    return {...area,pixels,w:x1-x0}
  }finally{
    const next=waiting.shift()
    if(next)next()
    else decoding--
  }
}

async function raster<T>(kind:Kind,town:Town,signal:AbortSignal,read:(band:Crop['pixels'],i:number)=>T|undefined):Promise<Sample<T>|undefined>{
  if(!town.grid||signal.aborted)return
  const parts=windows(kind,town)
  if(!parts.length||parts.length>4)return
  // Extremely wide polar windows can span dozens of compressed blocks.
  const tile=kind==='sentinel'?1024:512
  const blocks=parts.reduce((sum,p)=>sum+(Math.ceil(p.x1/tile)-Math.floor(p.x0/tile))*
    (Math.ceil(p.y1/tile)-Math.floor(p.y0/tile)),0)
  if(blocks>(kind==='sentinel'?4:16))return
  const crops=await Promise.all(parts.map(p=>crop(kind,p,signal).catch(()=>undefined)))
  if(!crops.every((p):p is Crop=>!!p))return
  const project=projection(kind,town.grid),n=size(kind)
  return (x,y)=>{
    const at=project(x,y)
    const tx=Math.floor(at.x),ty=Math.floor(at.y)
    for(const p of crops){
      if(p.tx!==tx||p.ty!==ty)continue
      const u=Math.floor((at.x-tx)*n),v=Math.floor((at.y-ty)*n)
      if(u<p.x0||u>=p.x1||v<p.y0||v>=p.y1)return
      return read(p.pixels,(v-p.y0)*p.w+u-p.x0)
    }
  }
}

export function sentinel(town:Town,signal:AbortSignal){
  // The file's GDAL 'bands' tag specifies B04, B03, B02, B08. Reflectance
  // units are 1/10000. Ignore the zero no-data mask, especially over coasts.
  return raster<Spectrum>('sentinel',town,signal,(p,i)=>{
    const j=i*4
    if(p[j]&&p[j+1]&&p[j+2]&&p[j+3])return [p[j],p[j+1],p[j+2],p[j+3]]
  })
}

export function canopy(town:Town,signal:AbortSignal){
  return raster<number>('canopy',town,signal,(p,i)=>p[i]<=100?p[i]:undefined)
}

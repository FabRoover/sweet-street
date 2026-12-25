import {readFile} from 'node:fs/promises'
import type {Town} from '../shared/types.js'
import {terrain} from './terrain.js'

// 512px lossless Terrarium tiles. At zoom 14 the pixel footprint is
// 4.78 m at the equator. The resolution of the source survey varies.
// Read one consistent level per board so terrain stays continuous at seams.
const side=512,maxBytes=side*side*4
type Decoder=typeof import('@jsquash/webp/decode.js').default
let decoder:Promise<Decoder>|undefined
async function codec(){
  const {default:decode,init}=await import('@jsquash/webp/decode.js')
  // The standalone Windows server includes the binary beside the OS grid.
  let binary:URL
  try{binary=new URL(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm'))}
  catch{binary=new URL('./server/webp_dec.wasm',import.meta.url)}
  const options={noInitialRun:true,wasmBinary:await readFile(binary)}
  await init(options)
  return decode
}

export async function elevationPixels(bytes:ArrayBuffer){
  // The provider emits a single lossless VP8L frame. Check its dimensions
  // before allocating anything in the decoder. No lossy colour conversions.
  if(bytes.byteLength<25||bytes.byteLength>maxBytes)throw Error('Invalid elevation tile size')
  const b=Buffer.from(bytes)
  const extent=b.readUInt32LE(21)
  if(b.toString('latin1',0,4)!=='RIFF'||b.readUInt32LE(4)!==b.length-8||
     b.toString('latin1',8,16)!=='WEBPVP8L'||b[20]!==47||
     (extent&16383)!==side-1||(extent>>>14&16383)!==side-1)throw Error('Invalid elevation tile')
  decoder??=codec()
  const {data,width,height}=await (await decoder)(bytes)
  if(width!==side||height!==side||data.length!==maxBytes)throw Error('Invalid terrain dimensions')
  const pixels=new Float32Array(side*side)
  for(let i=0,k=0;i<pixels.length;i++,k+=4){
    const value=data[k]*256+data[k+1]+data[k+2]/256-32768
    pixels[i]=data[k+3]===255&&value>=-500&&value<=9000?value:NaN
  }
  return pixels
}

// Keep at most six decoded MiB and remember missing levels briefly. No
// out-of-area prefetching or location metadata is saved outside the board.
type Tile={pixels?:Float32Array;until:number}
const cache=new Map<string,Tile>()
async function readTile(url:string,signal:AbortSignal){
  const recent=cache.get(url)
  if(recent&&recent.until>Date.now())return recent.pixels
  const r=await fetch(url,{signal,redirect:'error',headers:{'User-Agent':'SweetStreet/1.1 (street chase game)'}})
  let pixels:Float32Array|undefined
  if(!r.ok){
    await r.body?.cancel()
    if(r.status!==404)throw Error('Elevation tiles unavailable')
  }else{
    if(!r.body||Number(r.headers.get('content-length'))>maxBytes){
      await r.body?.cancel()
      throw Error('Elevation tile is empty or too large')
    }
    const reader=r.body.getReader(),chunks:Uint8Array[]=[]
    let n=0
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      n+=value.byteLength
      if(n>maxBytes){await reader.cancel();throw Error('Elevation tile is too large')}
      chunks.push(value)
    }
    signal.throwIfAborted()
    const raw=new Uint8Array(n)
    let offset=0
    for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}
    pixels=await elevationPixels(raw.buffer)
  }
  while(cache.size>=6)cache.delete(cache.keys().next().value!)
  cache.set(url,{pixels,until:Date.now()+(pixels?1800000:600000)})
  return pixels
}

async function level(grid:NonNullable<Town['grid']>,radius:number,z:number,parent:AbortSignal,read:typeof readTile){
  const total=2**z,k=side*2**(z-14),spacing=grid.width/k
  const cx=grid.x*k-.5,cy=grid.y*k-.5,half=radius/spacing
  const left=Math.floor(cx-half),top=Math.floor(cy-half)
  const right=Math.floor(cx+half)+1,bottom=Math.floor(cy+half)+1
  const stop=new AbortController()
  const signal=AbortSignal.any([parent,stop.signal,AbortSignal.timeout(2100)])
  if(!(right-left<side&&bottom-top<side&&top>=0&&bottom<side*total)||signal.aborted)return
  const x0=Math.floor(left/side),y0=Math.floor(top/side)
  const cols=Math.floor(right/side)-x0+1,rows=Math.floor(bottom/side)-y0+1
  const tiles:Float32Array[]=[]
  try{
    await Promise.all(Array.from({length:rows*cols},async(_,i)=>{
      const x=(x0+i%cols+total)%total,y=y0+Math.floor(i/cols)
      const pixels=await read('https://tiles.mapterhorn.com/'+z+'/'+x+'/'+y+'.webp',signal)
      if(!pixels||pixels.length!==side*side)throw Error('Terrain coverage gap')
      tiles[i]=pixels
    }))
    signal.throwIfAborted()
    const pixel=(x:number,y:number)=>{
      const a=Math.floor(x/side),b=Math.floor(y/side)
      return tiles[(b-y0)*cols+(a-x0)][(y-b*side)*side+(x-a*side)]
    }
    function sample(x:number,y:number){
      if(!(Math.abs(x)<=radius&&Math.abs(y)<=radius))return
      const u=cx+x/spacing,v=cy+y/spacing,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
      const h=(1-b)*((1-a)*pixel(i,j)+a*pixel(i+1,j))+b*((1-a)*pixel(i,j+1)+a*pixel(i+1,j+1))
      if(Number.isFinite(h))return h
    }
    // A valid tile may still have a data gap inside it. Try the next
    // level if this one cannot supply a coherent board.
    const coarse=terrain(radius,sample)
    if(coarse)return {sample,zoom:z,spacing,coarse}
  }catch{return}
  finally{stop.abort()}
}

// Map coverage changes with location. Fall back an entire zoom level
// (e.g. in Rome), then leave the existing global GeoTIFF source in charge.
export async function mapterhorn({grid,radius}:Town,signal:AbortSignal,read=readTile){
  if(signal.aborted||!grid||!(radius>0&&radius<=520&&grid.width>radius))return
  return await level(grid,radius,14,signal,read)??await level(grid,radius,13,signal,read)
}

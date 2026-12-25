import {fromFile} from 'geotiff'
import {elevationFile} from './elevation-range.js'
import proj4 from 'proj4'
import {position} from '../shared/mercator.js'
import type {Town} from '../shared/types.js'

type Grid=NonNullable<Town['grid']>
type Height=(x:number,y:number)=>number|undefined
type Survey=Height&{ground:Height;hasSurface:boolean}
const projection=proj4('+proj=longlat +ellps=airy +no_defs',
  '+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +units=m +no_defs')

// Coarse coverage check, including the Welsh and Scottish borders. The
// Environment Agency rasters themselves mask areas without English data.
const outline=[
  [-6.48,49.8],[-5,49.85],[-3.5,50.1],[.1,50.65],[1.65,50.99],[1.9,52.86],
  [.15,53.4],[-.05,54.55],[-1.87,55.84],[-2.14,55.77],[-2.15,55.64],
  [-2.7,55.34],[-2.68,55.18],[-3.03,54.97],[-3.77,54.89],[-3.51,54.06],
  [-3.13,53.33],[-2.93,53.17],[-2.86,52.99],[-3.15,52.88],[-2.97,52.62],
  [-3.23,52.45],[-3.01,52.21],[-3.12,52.03],[-2.8,51.91],[-2.65,51.82],
  [-2.66,51.6],[-3.3,51.29],[-4.62,51.28],[-6.48,50.14]
]
function inEngland([lon,lat]:number[]){
  let inside=false
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [a,b]=outline[i],[c,d]=outline[j]
    if((b>lat)!==(d>lat)&&lon<a+(lat-b)*(c-a)/(d-b))inside=!inside
  }
  return inside
}

// The local OSTN15 grid stores OSGB36 -> ETRS89 offsets in arcseconds.
// Only the neighbouring cells are needed. Loading the entire shift grid
// into proj4 would keep nearly a million coordinate pairs on the server.
async function localGrid(grid:Grid,signal:AbortSignal){
  const file=await fromFile('server/uk_os_OSTN15_NTv2_OSGBtoETRS.tif')
  try{
    const image=await file.getImage()
    const [west,north]=image.getOrigin(),[dx,dy]=image.getResolution()
    const [lon,lat]=position(grid,{x:0,y:0})
    const left=Math.floor((lon-west)/dx)-1,top=Math.floor((lat-north)/dy)-1
    const shifts=await image.readRasters({window:[left,top,left+4,top+4],samples:[0,1],signal})
    function project(x:number,y:number){
      const [u,v]=position(grid,{x,y})
      let a=u,b=v
      // Invert the slowly varying offsets by bilinear interpolation.
      for(let i=0;i<3;i++){
        const col=(a-west)/dx-left,row=(b-north)/dy-top
        const c=Math.floor(col),r=Math.floor(row),s=col-c,t=row-r,k=4*r+c
        const shift=(z:ArrayLike<number>)=>((1-t)*((1-s)*z[k]+s*z[k+1])+t*((1-s)*z[k+4]+s*z[k+5]))/3600
        a=u-shift(shifts[1]);b=v-shift(shifts[0])
      }
      return projection.forward([a,b])
    }
    // Project a local basis once, including BNG rotation and scale. Over
    // a game board the remaining curvature is a fraction of a 1 m cell.
    const [e,n]=project(0,0),[ex,nx]=project(100,0),[ey,ny]=project(0,100)
    return {e,n,xx:(ex-e)/100,xy:(ey-e)/100,yx:(nx-n)/100,yy:(ny-n)/100}
  }finally{await file.close()}
}

// National LiDAR Programme, via the Rebalance Earth cloud-optimised
// GeoTIFF release. Name the 5 km square locally from the National Grid.
// Each pair covers the exact same one-metre cells, even at a sheet edge.
type Part={west:number;north:number;left:number;top:number;right:number;bottom:number}
type Layer='FZ_DSM'|'DTM'
type Reader=(layer:Layer,part:Part,signal:AbortSignal)=>Promise<Float32Array>
export function sheetName(west:number,south:number){
  const letters='ABCDEFGHJKLMNOPQRSTUVWXYZ'
  const e=Math.floor(west/100000),n=Math.floor(south/100000)
  return letters[17+Math.floor(e/5)-5*Math.floor(n/5)]+letters[(4-n%5)*5+e%5]+
    Math.floor(west/10000)%10+String(Math.floor(south/10000)%10)+
    (south%10000>=5000?'n':'s')+(west%10000>=5000?'e':'w')
}

const read:Reader=async(layer,part,signal)=>{
  const {west,north,left,top,right,bottom}=part
  const name=sheetName(west,north-5000)
  const url='https://data.source.coop/rebalance-earth/ea-dem/'+layer+'/DEFLATE/'+name+'_'+layer+'_1m.tif'
  const file=await elevationFile(url,64,signal)
  const image=await file.getImage()
  const bounds=[west,north-5000,west+5000,north]
  if(image.getWidth()!==5000||image.getHeight()!==5000||image.getSamplesPerPixel()!==1||
    image.getTileWidth()!==512||image.getTileHeight()!==512||image.getFileDirectory().getValue('Compression')!==8||
    image.getSampleFormat()!==3||image.getBitsPerSample()!==32||image.getGeoKeys()?.ProjectedCSTypeGeoKey!==27700||
    !image.getBoundingBox().every((v,i)=>Math.abs(v-bounds[i])<.01))throw Error('Unexpected elevation grid')
  signal.throwIfAborted()
  const pixels=await image.readRasters({interleave:true,window:[left-west,north-top,right-west,north-bottom],signal})
  if(!(pixels instanceof Float32Array)||pixels.length!==(right-left)*(top-bottom))throw Error('Invalid elevation crop')
  return pixels
}

async function aboveGround(part:Part,signal:AbortSignal,reader:Reader,roofSignal:AbortSignal){
  // A missing, late or empty roof survey must not discard good ground data.
  // Bound the wait for the roof separately, even for a reader that hangs.
  const late=new Promise<undefined>(resolve=>{
    if(roofSignal.aborted)resolve(undefined)
    else roofSignal.addEventListener('abort',()=>resolve(undefined),{once:true})
  })
  const [surface,ground]=await Promise.all([
    roofSignal.aborted?undefined:Promise.race([reader('FZ_DSM',part,roofSignal).catch(()=>undefined),late]),
    reader('DTM',part,signal)])
  signal.throwIfAborted()
  if(!ground.some(b=>b>=-100&&b<2000))return
  if(!surface||surface.length!==ground.length)return {...part,ground,pixels:undefined}
  let valid=false
  for(let i=0;i<surface.length;i++){
    const a=surface[i],b=ground[i]
    // Both rasters use the lowest Float32 value for missing pixels.
    if(a>=-100&&a<2000&&b>=-100&&b<2000){surface[i]=Math.max(0,a-b);valid=true}
    else surface[i]=NaN
  }
  return {...part,pixels:valid?surface:undefined,ground}
}

export async function lidar(town:Town,signal:AbortSignal,reader:Reader=read,roofs=true):Promise<Survey|undefined>{
  const {grid,radius}=town
  if(signal.aborted||!grid||!(grid.width>0)||!(radius>0&&radius<=520)||!inEngland(position(grid,{x:0,y:0})))return
  const controller=new AbortController()
  const active=AbortSignal.any([signal,controller.signal,AbortSignal.timeout(6500)])
  try{
    const g=await localGrid(grid,active)
    active.throwIfAborted()
    // Project the board's extent too, to allow for grid north rotation.
    const w=radius*(Math.abs(g.xx)+Math.abs(g.yx))+1,h=radius*(Math.abs(g.xy)+Math.abs(g.yy))+1
    const x0=Math.floor(g.e-w),x1=Math.ceil(g.e+w),y0=Math.floor(g.n-h),y1=Math.ceil(g.n+h)
    const parts:Part[]=[]
    for(let west=Math.floor(x0/5000)*5000;west<x1;west+=5000){
      for(let south=Math.floor(y0/5000)*5000;south<y1;south+=5000){
        parts.push({west,north:south+5000,left:Math.max(west,x0),right:Math.min(west+5000,x1),
          top:Math.min(south+5000,y1),bottom:Math.max(south,y0)})
      }
    }
    const roof=roofs?AbortSignal.any([active,AbortSignal.timeout(5650)]):AbortSignal.abort()
    const rasters=await Promise.all(parts.map(p=>aboveGround(p,active,reader,roof).catch(()=>undefined)))
    if(!rasters.some(Boolean))return
    const sample=(ground:boolean):Height=>(x,y)=>{
      const east=g.e+x*g.xx+y*g.yx,north=g.n+x*g.xy+y*g.yy
      for(const r of rasters){
        if(!r||east<r.left||east>=r.right||north>r.top||north<=r.bottom)continue
        const index=Math.floor(r.top-north)*(r.right-r.left)+Math.floor(east-r.left)
        const raster=ground?r.ground:r.pixels
        if(!raster)return
        const value=raster[index]
        if(ground?value>=-100&&value<2000:Number.isFinite(value))return value
      }
    }
    return Object.assign(sample(false),{ground:sample(true),hasSurface:rasters.some(r=>!!r?.pixels)})
  }catch{return undefined}
  finally{controller.abort()}
}

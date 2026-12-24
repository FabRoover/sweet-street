import {fromArrayBuffer,fromFile} from 'geotiff'
import proj4 from 'proj4'
import {position} from '../shared/mercator.js'
import type {Town} from '../shared/types.js'

type Grid=NonNullable<Town['grid']>
type Height=(x:number,y:number)=>number|undefined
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

const sources=[
  ['surface-model-last-return-dsm','9ba4d5ac-d596-445a-9056-dae3ddec0178__Lidar_Composite_Elevation_LZ_DSM_1m'],
  ['terrain-model-dtm','13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m']
]
async function coverage([layer,id]:string[],west:number,north:number,side:number,signal:AbortSignal){
  const pixels=Math.min(side,1024)
  const url='https://environment.data.gov.uk/spatialdata/lidar-composite-digital-'+layer+'-1m/wcs'+
    '?service=WCS&version=2.0.1&request=GetCoverage&coverageId='+id+'&format=image/tiff'+
    '&subset=E('+west+','+(west+side)+')&subset=N('+(north-side)+','+north+')'+
    (side>pixels?'&scaleSize=i(1024),j(1024)':'')
  const response=await fetch(url,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{'User-Agent':'SweetStreet/1.1 (https://fabroover.github.io/sweet-street/)','Accept':'image/tiff'}})
  const limit=4*pixels*pixels+65536
  if(!response.ok||!response.body||!response.headers.get('content-type')?.startsWith('image/tiff')||
    Number(response.headers.get('content-length'))>limit)throw Error('Invalid elevation response '+response.status)
  // Cap the decoded stream even when Content-Length is absent.
  const data=new Uint8Array(limit),reader=response.body.getReader()
  let used=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if(used+value.length>limit)throw Error('Oversized elevation response')
    data.set(value,used);used+=value.length
  }
  signal.throwIfAborted()
  const image=await (await fromArrayBuffer(data.buffer.slice(0,used),signal)).getImage()
  const bounds=[west,north-side,west+side,north]
  if(image.getWidth()!==pixels||image.getHeight()!==pixels||image.getSamplesPerPixel()!==1||
    image.getTileWidth()>pixels||image.getTileHeight()>pixels||image.getFileDirectory().getValue('Compression')!==1||
    image.getSampleFormat()!==3||image.getBitsPerSample()!==32||image.getGeoKeys()?.ProjectedCSTypeGeoKey!==27700||
    !image.getBoundingBox().every((v,i)=>Math.abs(v-bounds[i])<.01))throw Error('Unexpected elevation grid')
  return image.readRasters({interleave:true,signal})
}

export async function lidar(town:Town,signal:AbortSignal):Promise<Height|undefined>{
  const {grid,radius}=town
  if(signal.aborted||!grid||!(grid.width>0)||!(radius>0&&radius<=520)||!inEngland(position(grid,{x:0,y:0})))return
  const controller=new AbortController()
  const active=AbortSignal.any([signal,controller.signal,AbortSignal.timeout(6500)])
  const start=Date.now()
  let step='alignment'
  try{
    const g=await localGrid(grid,active)
    active.throwIfAborted()
    // Ask both services for the same rounded square, never the precise pin.
    // At most four 512x512 Float32 tiles per layer, even on wide boards.
    const side=radius<=220?512:radius<=400?1024:1216
    const west=Math.round(g.e/50)*50-side/2,north=Math.round(g.n/50)*50+side/2
    step='coverage'
    const [surface,ground]=await Promise.all(sources.map(s=>coverage(s,west,north,side,active)))
    active.throwIfAborted()
    let valid=false
    for(let i=0;i<surface.length;i++){
      const a=surface[i],b=ground[i]
      // Both services use the lowest Float32 value for missing pixels.
      if(a>=-100&&a<2000&&b>=-100&&b<2000){surface[i]=Math.max(0,a-b);valid=true}
      else surface[i]=NaN
    }
    if(!valid)return
    const width=surface.width,scale=width/side
    return (x,y)=>{
      const col=Math.floor((g.e-west+x*g.xx+y*g.xy)*scale)
      const row=Math.floor((north-g.n-x*g.yx-y*g.yy)*scale)
      if(col<0||row<0||col>=width||row>=width)return
      const value=surface[row*width+col]
      return Number.isFinite(value)?value:undefined
    }
  }catch(error){
    // Keep requests, coordinates and raw exception messages out of logs.
    if(process.env.RENDER){
      const reason=error as {message?:string;cause?:{code?:string};code?:string}
      const code=reason.cause?.code??reason.code??''
      const known=/^(?:Invalid elevation response \d{3}|Unexpected elevation grid|Oversized elevation response)$/
      const detail=active.aborted?'timeout':known.test(reason.message??'')?reason.message:
        /^[A-Z_0-9]{2,48}$/.test(code)?code:'unavailable'
      console.warn('Elevation layer',step,detail,Date.now()-start,'ms')
    }
    return undefined
  }
  finally{controller.abort()}
}

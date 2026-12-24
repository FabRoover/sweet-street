import {fromUrl} from 'geotiff'
import type {Scenery,Town} from '../shared/types.js'

type Ground=(x:number,y:number)=>number|undefined

// Sample the whole board, including the outer edges. Keep the grid uniform
// even if the terrain source is much finer than the buildings and streets.
// Each height is a local median to suppress isolated spikes. Reject voids
// rather than joining surveys with different vertical datums at a tile seam.
export function terrain(radius:number,sample:Ground):Scenery['terrain']{
  const size=33,spacing=2*radius/(size-1),heights:number[]=[]
  const offsets=(index:number)=>index===0||index===size-1?[0]:[-.3,0,.3]
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const values:number[]=[]
    for(const dx of offsets(i))for(const dy of offsets(j)){
      const x=(i+dx)*spacing-radius,y=(j+dy)*spacing-radius
      const v=sample(x,y)
      if(v!==undefined&&v>=-500&&v<=9000)values.push(v)
    }
    if(!values.length)return
    values.sort((a,b)=>a-b)
    const middle=values.length>>1
    heights.push(values.length%2?values[middle]:(values[middle-1]+values[middle])/2)
  }
  // Trim isolated pits and rooftop returns without flattening sustained
  // slopes. On an inclined plane the median equals the centre sample.
  const filtered=heights.map((h,k)=>{
    const i=k%size,j=Math.floor(k/size)
    const area:number[]=[]
    for(let y=Math.max(j-1,0);y<=Math.min(j+1,size-1);y++){
      for(let x=Math.max(i-1,0);x<=Math.min(i+1,size-1);x++)area.push(heights[y*size+x])
    }
    area.sort((a,b)=>a-b)
    const median=(area[(area.length-1)>>1]+area[area.length>>1])/2
    return Math.abs(h-median)>Math.max(1.5,.16*spacing)?median:h
  })
  const centre=filtered[filtered.length>>1]
  return {size,heights:filtered.map(h=>Math.round((h-centre)*10)/10)}
}

// Mapzen terrain tiles on the AWS Open Data registry. A z12 GeoTIFF
// contains 512×512 elevation cells. Fetch only the intersecting compressed
// blocks, including a one-pixel margin for cross-tile interpolation.
const z=12,n=2**z,side=512
type Crop={x:number;y:number;right:number;bottom:number;pixels:Float32Array|Int16Array}
async function crop(tx:number,ty:number,x:number,y:number,right:number,bottom:number,signal:AbortSignal):Promise<Crop>{
  const url='https://s3.amazonaws.com/elevation-tiles-prod/geotiff/'+z+'/'+((tx+n)%n)+'/'+ty+'.tif'
  const options={blockSize:65536,cacheSize:6,allowFullFile:false}
  const file=await fromUrl(url,options,signal)
  const img=await file.getImage()
  const format=img.getSampleFormat(),bits=img.getBitsPerSample()
  if(img.getWidth()!==side||img.getHeight()!==side||img.getSamplesPerPixel()!==1||
    img.getTileWidth()!==256||img.getTileHeight()!==256||
    !(format===2&&bits===16||format===3&&bits===32)||img.getGeoKeys()?.ProjectedCSTypeGeoKey!==3857||
    img.getFileDirectory().getValue('Compression')!==8)throw Error('Unexpected terrain tile')
  signal.throwIfAborted()
  const window=[x-tx*side,y-ty*side,right-tx*side,bottom-ty*side]
  const pixels=await img.readRasters({interleave:true,window,signal})
  if(!(pixels instanceof Float32Array||pixels instanceof Int16Array)||pixels.length!==(right-x)*(bottom-y))throw Error('Unexpected terrain crop')
  return {x,y,right,bottom,pixels}
}

export async function globalGround({grid,radius}:Town,signal:AbortSignal):Promise<Ground|undefined>{
  if(signal.aborted||!grid||!(radius>0&&radius<=520&&grid.width>0))return
  const factor=side*2**(z-14)
  const cx=grid.x*factor-.5,cy=grid.y*factor-.5,d=factor/grid.width
  const left=Math.floor(cx-radius*d),top=Math.floor(cy-radius*d)
  const right=Math.floor(cx+radius*d)+2,bottom=Math.floor(cy+radius*d)+2
  if(!(right-left<=side&&bottom-top<=side&&top>=0&&bottom<=n*side))return
  const stop=new AbortController()
  const active=AbortSignal.any([signal,stop.signal,AbortSignal.timeout(4600)])
  try{
    const requests:Promise<Crop>[]=[]
    for(let tx=Math.floor(left/side);tx*side<right;tx++){
      for(let ty=Math.floor(top/side);ty*side<bottom;ty++){
        requests.push(crop(tx,ty,Math.max(left,tx*side),Math.max(top,ty*side),
          Math.min(right,(tx+1)*side),Math.min(bottom,(ty+1)*side),active))
      }
    }
    const tiles=await Promise.all(requests)
    active.throwIfAborted()
    function pixel(x:number,y:number){
      for(const t of tiles)if(x>=t.x&&y>=t.y&&x<t.right&&y<t.bottom){
        const h=t.pixels[(y-t.y)*(t.right-t.x)+x-t.x]
        if(h>=-500&&h<=9000)return h
      }
      return NaN
    }
    return (x,y)=>{
      const u=cx+x*d,v=cy+y*d,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
      const h=(1-b)*((1-a)*pixel(i,j)+a*pixel(i+1,j))+b*((1-a)*pixel(i,j+1)+a*pixel(i+1,j+1))
      if(Number.isFinite(h))return h
    }
  }catch{return}
  finally{stop.abort()}
}

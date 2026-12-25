import {elevationFile} from './elevation-range.js'
import type {Scenery,Town} from '../shared/types.js'
import {terrainVersion} from '../shared/terrain.js'

type Ground=(x:number,y:number)=>number|undefined
type Land=NonNullable<Scenery['terrain']>
type Detail={sample:Ground;zoom:number;spacing:number;coarse?:Land}

// Sample the board, including its edges. All heights come from one aligned
// source. Never join two different vertical reference levels at a tile seam.
export function terrain(radius:number,sample:Ground,size:33|65=33):Scenery['terrain']{
  const spacing=2*radius/(size-1),heights:number[]=[],holes:number[]=[]
  const offsets=(index:number)=>index===0||index===size-1?[0]:[-.3,0,.3]
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const values:number[]=[]
    for(const dx of offsets(i))for(const dy of offsets(j)){
      const x=(i+dx)*spacing-radius,y=(j+dy)*spacing-radius
      const v=sample(x,y)
      if(v!==undefined&&v>=-500&&v<=9000)values.push(v)
    }
    if(!values.length){
      holes.push(heights.length)
      if(holes.length>size*size*.01)return
      heights.push(NaN)
      continue
    }
    values.sort((a,b)=>a-b)
    const middle=values.length>>1
    heights.push(values.length%2?values[middle]:(values[middle-1]+values[middle])/2)
  }
  // Fill only tiny survey voids from measured neighbours. Opposite pairs
  // reproduce a sloping plane exactly. Do not propagate estimated values.
  const patches:number[]=[]
  for(const k of holes){
    const i=k%size,j=Math.floor(k/size)
    let neighbours=0,sum=0,pairs=0,total=0
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      if(!(x||y)||i+x<0||i+x>=size||j+y<0||j+y>=size)continue
      const d=y*size+x,h=heights[k+d]
      if(!Number.isFinite(h))continue
      neighbours++;sum+=h
      if(i-x<0||i-x>=size||j-y<0||j-y>=size||!Number.isFinite(heights[k-d]))continue
      pairs++;total+=h
    }
    if(neighbours<3||!pairs&&i>0&&i<size-1&&j>0&&j<size-1)return
    patches.push(pairs?total/pairs:sum/neighbours)
  }
  holes.forEach((k,i)=>{heights[k]=patches[i]})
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
  return {size,heights:filtered.map(h=>Math.round((h-centre)*10)/10),...(holes.length?{filled:holes.length}:{})}
}

// Keep the inexpensive mesh for gentle or coarsely sampled places. A
// robust range catches long climbs. A large patch of steep cells catches
// valleys and terraces without letting one building return double the mesh.
function hills(grid:Land,radius:number){
  const {heights:h,size:n}=grid,step=2*radius/(n-1)
  const ordered=h.slice().sort((a,b)=>a-b),tail=Math.floor(h.length*.05)
  if(ordered[h.length-1-tail]-ordered[tail]>.085*radius)return true
  let steep=0
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
    const k=j*n+i
    if(Math.hypot(h[k+1]-h[k],h[k+n]-h[k])>.12*step)steep++
  }
  return steep>(n-1)**2*.18
}

export function survey(town:Town,english?:Ground,detail?:Detail,global?:Ground):Land|undefined{
  const {radius,grid}=town
  if(!grid||!(radius>0&&radius<=520&&grid.width>radius))return
  function use(source:NonNullable<Land['source']>,sample:Ground,spacing:number,zoom?:number,coarse=terrain(radius,sample)){
    if(!coarse)return
    const refine=source!=='dem'&&spacing<=radius/24&&hills(coarse,radius)
    // Resample the original data, never interpolate extra cells out of a
    // coarser board. A local coverage hole may prevent the higher detail.
    const data=refine?terrain(radius,sample,65)??coarse:coarse
    return {...data,source,version:terrainVersion,date:new Date().toISOString().slice(0,10),
      spacing:Math.round(spacing*100)/100,...(zoom?{zoom}:{})}
  }
  return (english&&use('ea',english,1))??
    (detail&&use('mapterhorn',detail.sample,detail.spacing,detail.zoom,detail.coarse))??
    (global&&use('dem',global,grid.width/128,12))
}

// Mapzen terrain tiles on the AWS Open Data registry. A z12 GeoTIFF
// contains 512×512 elevation cells. Fetch only the intersecting compressed
// blocks, including a one-pixel margin for cross-tile interpolation.
const z=12,n=2**z,side=512
type Crop={x:number;y:number;right:number;bottom:number;pixels:Float32Array|Int16Array}
async function crop(tx:number,ty:number,x:number,y:number,right:number,bottom:number,signal:AbortSignal):Promise<Crop>{
  const url='https://s3.amazonaws.com/elevation-tiles-prod/geotiff/'+z+'/'+((tx+n)%n)+'/'+ty+'.tif'
  const file=await elevationFile(url,6,signal)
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

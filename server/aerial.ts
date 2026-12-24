import jpeg from 'jpeg-js'
import {position} from '../shared/mercator.js'
import type {Town} from '../shared/types.js'

// BD ORTHO® / IGN, Licence Ouverte 2.0. Display the source and revision
// with maps derived from these images. https://www.data.gouv.fr/datasets/bd-ortho-r
const ign='https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0'+
  '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM_0_19&FORMAT=image/jpeg'

// USDA / USGS The National Map. Only use the public-domain conterminous
// US coverage. The Alaska imagery has a different licence.
const usgs='https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/'
type Source='ign'|'usgs'

// Conservative inland regions [west,south,east,north]. Check the complete
// tile rectangle, never just the pin. No remote boundary lookup is needed.
const france=[
  [0,44,5.6,49.1],              // Paris, central France, Lyon
  [-.85,43.85,1.1,45.35],      // Bordeaux
  [.2,43.4,3.1,44.2],          // Toulouse
  [3.1,43.6,5.8,44.2],         // Montpellier, Avignon
  [5.34,43.29,5.8,43.75],      // Marseille, Aix-en-Provence
  [5.5,44.8,6.35,45.9],        // Grenoble, Chambéry
  [-1.85,46.9,.5,48.42],       // Nantes, Rennes
  [-3.4,47.95,-1.7,48.3],      // inland Brittany
  [.5,49,3.85,49.58],          // Rouen, Reims
  [2,49.4,3.25,50.4],          // Amiens, Arras
  [3,50.51,3.12,50.65],        // Lille
  [5.4,47.5,6.75,49.18],       // Nancy, Metz
]
const contiguousUS=[
  [-123.6,40,-97,48],          // Portland, Seattle, northern Rockies, Plains
  [-121,47.9,-97,48.85],
  [-104,40,-89,47],            // Minneapolis, Madison
  [-92,40,-84,44.5],           // Chicago, Milwaukee
  [-122.5,37.32,-77.2,41.5],   // Bay Area, Denver, Midwest, Pennsylvania
  [-121,36,-77.8,38.2],
  [-119,34,-82,36.6],          // Los Angeles, Las Vegas, Atlanta suburbs
  [-118.53,33.75,-117,34.25],
  [-117.27,32.62,-115.3,34.3], // San Diego
  [-115.8,32.8,-81.6,34.6],    // Phoenix, Dallas, Atlanta
  [-112.45,31.95,-107.6,33],   // Tucson
  [-105,31.95,-81.5,33.5],
  [-100,30.6,-81.5,32.5],      // Austin, Jacksonville suburbs
  [-99,28.9,-94.8,31],         // San Antonio, Houston
  [-90.3,29.85,-89.85,30.75],  // New Orleans
  [-82.62,27.9,-81.1,29.45],   // Tampa, Orlando
  [-82,29.2,-81.5,30.8],       // Jacksonville
  [-81.7,26.25,-80.5,28.3],
  [-80.5,25.6,-80.16,26.55],   // Miami, Fort Lauderdale
  [-82.6,35.1,-78,36.5],       // Charlotte, Raleigh
  [-78.2,38,-76.65,41.9],      // Washington DC, Baltimore
  [-77,39.8,-74.6,41.9],       // Philadelphia
  [-79.5,41.45,-73.95,42.65],
  [-74.45,40.55,-73.65,42.5],  // New York City
  [-78.5,42.3,-73.3,43.22],
  [-73.8,41.45,-71.25,44.7],   // New England
  [-71.65,42,-71,42.75],       // Boston
]

const cache=new Map<string,{rgb:Uint8Array;until:number}>()
const waiting=new Set<()=>void>()
let active=0

async function tile(source:Source,z:number,x:number,y:number,signal:AbortSignal):Promise<Uint8Array>{
  const key=source+'/'+z+'/'+x+'/'+y
  signal.throwIfAborted()
  const hit=cache.get(key)
  if(hit&&hit.until>Date.now())return hit.rgb
  if(active<3)active++
  else {
    // Reserve the released slot for the next live request across games.
    if(waiting.size>=24)throw Error()
    await new Promise<void>((resolve,reject)=>{
      const abort=()=>{waiting.delete(enter);reject(signal.reason)}
      const enter=()=>{signal.removeEventListener('abort',abort);resolve()}
      waiting.add(enter)
      signal.addEventListener('abort',abort,{once:true})
    })
  }
  try {
    signal.throwIfAborted()
    const ready=cache.get(key)
    if(ready&&ready.until>Date.now())return ready.rgb
    const url=source==='usgs'?usgs+z+'/'+y+'/'+x:ign+'&TILEMATRIX='+z+'&TILECOL='+x+'&TILEROW='+y
    const response=await fetch(url,{signal,redirect:'error'})
    const limit=384*1024
    if(!response.ok||!/^image\/jpeg\b/i.test(response.headers.get('content-type')??'')||
       Number(response.headers.get('content-length'))>limit)throw Error()
    const bytes=new Uint8Array(await response.arrayBuffer())
    signal.throwIfAborted()
    if(bytes.length>limit||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error()
    const {width,height,data:rgb}=jpeg.decode(bytes,{useTArray:true,formatAsRGBA:false,
      maxResolutionInMP:.1,maxMemoryUsageInMB:16,tolerantDecoding:false})
    if(width!==256||height!==256||!rgb.some((v,i)=>v!==rgb[i%3]))throw Error()
    cache.delete(key)
    if(cache.size>=24)cache.delete(cache.keys().next().value!)
    cache.set(key,{rgb,until:Date.now()+86400000})
    return rgb
  }finally{
    const next=waiting.values().next().value
    if(next){waiting.delete(next);next()}else active--
  }
}

type Sampler=((x:number,y:number)=>[number,number,number]|undefined)&{source:Source}

// The same fractional z14 Mercator grid drives road geometry and imagery.
// No address, session identifier or exact pin is sent to the tile service.
export async function aerial(town:Town,signal:AbortSignal):Promise<Sampler|undefined>{
  const {grid,radius}=town
  if(!grid||signal.aborted||!(radius>0&&radius<=520&&grid.width>0))return
  const [lon]=position(grid,{x:0,y:0})
  const source:Source=lon<-66?'usgs':'ign'
  // USGS caches down to 1:9028 (z16). IGN allows a finer zoom on small maps.
  const z=source==='ign'&&radius<=170?17:16, factor=2**(z-14)
  const cx=grid.x*factor,cy=grid.y*factor,perMetre=factor/grid.width
  const left=Math.floor(cx-radius*perMetre),right=Math.floor(cx+radius*perMetre)
  const top=Math.floor(cy-radius*perMetre),bottom=Math.floor(cy+radius*perMetre)
  const cols=right-left+1,count=cols*(bottom-top+1)
  if(!(count>0&&count<=9))return
  const corner=(x:number,y:number)=>position({x:x/factor,y:y/factor,width:grid.width},{x:0,y:0})
  const [west,north]=corner(left,top),[east,south]=corner(right+1,bottom+1)
  const regions=source==='ign'?france:contiguousUS
  if(!regions.some(([w,s,e,n])=>w<=west&&s<=south&&east<=e&&north<=n))return
  const stop=new AbortController()
  const request=AbortSignal.any([signal,stop.signal,AbortSignal.timeout(6000)])
  try{
    const tiles:Uint8Array[]=[]
    let next=0
    const load=async()=>{
      while(next<count){
        const i=next++
        tiles[i]=await tile(source,z,left+i%cols,top+Math.floor(i/cols),request)
      }
    }
    await Promise.all([load(),load(),load()])
    request.throwIfAborted()
    const sample=(x:number,y:number):[number,number,number]|undefined=>{
      if(!(Math.abs(x)<=radius&&Math.abs(y)<=radius))return
      const px=Math.floor((cx+x*perMetre)*256),py=Math.floor((cy+y*perMetre)*256)
      const rgb=tiles[(Math.floor(py/256)-top)*cols+Math.floor(px/256)-left]
      const index=((py%256)*256+px%256)*3
      return [rgb[index],rgb[index+1],rgb[index+2]]
    }
    return Object.assign(sample,{source})
  }catch{
    // A partial mosaic would introduce false roof colours along seams.
    stop.abort()
    return
  }
}

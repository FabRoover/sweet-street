import {contours} from 'd3-contour'
import type {Point,Scenery,Town} from '../shared/types.js'
import type {Sample,Spectrum} from './satellite.js'

export type Imagery={
  canopy?:Sample<number>
  sentinel?:Sample<Spectrum>
  aerial?:Sample<[number,number,number]>
}
const clamp=(k:number)=>Math.max(0,Math.min(1,k))
const tenth=(x:number)=>Math.round(x*10)/10
const distance=(x:number,y:number,p:Point)=>(x-p.x)**2+(y-p.y)**2
const range=(ring:Point[])=>{
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const p of ring){
    left=Math.min(left,p.x);top=Math.min(top,p.y)
    right=Math.max(right,p.x);bottom=Math.max(bottom,p.y)
  }
  return {left,right,top,bottom}
}
function inside(x:number,y:number,ring:Point[]){
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)odd=!odd
  }
  return odd
}

// Approximate the regional roof palette, never paste photographs into the
// model. Dark shadow pixels, leaves and water can skew small roof samples.
function roofTone(r:number,g:number,b:number,light:number){
  const warm=(r-b)/(r+b),terra=(r-g)/(r+g)
  const bright=light>1.38
  if(warm>.14&&terra>.07)return bright?0xe5a06e:light>.83?0xc77350:0xa35345
  if(warm>.096&&terra>.036)return bright?0xe2b792:light>.88?0xbb8167:0x986862
  if(g>r*1.08&&g>b*.97)return light>1.14?0x77b9bb:0x4a9398
  if(bright)return warm>.065?0xd8c09f:0xb5c8d1
  if(light>1.09)return warm>.065?0xae9483:0x8ba2b6
  if(light>.88)return warm>.065?0x968083:0x697e99
  return warm>.065?0x735f67:0x52627c
}

export function roofColours(town:Town,imagery:Imagery){
  if(!imagery.aerial&&!imagery.sentinel)return
  for(const [i,ring] of town.buildings.entries()){
    const info=town.buildingInfo?.[i]
    if(!info||info.roofColour!=null||info.roofMaterial)continue
    const {left,right,top,bottom}=range(ring)
    if(right-left<3||bottom-top<3)continue
    const pixels:number[][]=[]
    // Aerial samples are fine enough for individual buildings. A small
    // Sentinel-2 footprint inherits a neighbourhood tone at block scale.
    const step=imagery.aerial?1.6:5
    const cols=Math.min(18,Math.max(3,Math.ceil((right-left)/step)))
    const rows=Math.min(18,Math.max(3,Math.ceil((bottom-top)/step)))
    for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
      const x=left+(right-left)*(k+.5)/cols,y=top+(bottom-top)*(j+.5)/rows
      if(!inside(x,y,ring)||info.holes?.some(h=>inside(x,y,h)))continue
      if((imagery.canopy?.(x,y)??0)>4)continue
      const rgb=imagery.aerial?.(x,y)
      if(rgb){
        const [r,g,b]=rgb,lum=(r+2*g+b)/4
        if(lum>=52&&lum<249&&!(g>r*1.09&&g>b*1.1))pixels.push([r,g,b,lum/125])
      }else{
        const a=imagery.sentinel?.(x,y)
        if(!a)continue
        const [r,g,b,n]=a,lum=(r+2*g+b)/4
        if(lum>310&&n>r*.65&&n<r*1.95)pixels.push([r,g,b,lum/970])
      }
    }
    if(pixels.length<3)continue
    // Trim both ends of the brightness distribution to reject skylights
    // and deep shade. Aggregate into a few ink colours for the cartoon.
    pixels.sort((a,b)=>a[3]-b[3])
    const mid=pixels.slice(Math.floor(pixels.length*.22),Math.ceil(pixels.length*.83))
    const mean=(band:number)=>mid.reduce((s,p)=>s+p[band],0)/mid.length
    info.imageColour=roofTone(mean(0),mean(1),mean(2),mean(3))
  }
}

function outlines(field:number[],size:number,step:number,r:number,threshold:number){
  const result:Point[][][]=[]
  // Contours interpolate between samples, avoiding rectangular image cells
  // and connecting crowns into a continuous understory. Keep courtyard holes.
  const layer=contours().size([size,size]).contour(field,threshold)
  let vertices=0
  for(const polygon of layer.coordinates){
    const rings:Point[][]=[]
    for(const line of polygon){
      const ring:Point[]=[]
      let area=0
      for(let i=0;i<line.length-1;i++){
        const [u,v]=line[i],q=line[i+1]
        area+=u*q[1]-v*q[0]
        const x=tenth(u*step-r),y=tenth(v*step-r)
        const a=ring.at(-2),b=ring.at(-1)
        if(b&&distance(x,y,b)<step*step*.16)continue
        if(a&&b&&Math.abs((b.x-a.x)*(y-b.y)-(b.y-a.y)*(x-b.x))<step*step*.17)ring.pop()
        ring.push({x,y})
      }
      if(ring.length<3||Math.abs(area)*step*step<52){
        if(!rings.length)break
      }else rings.push(ring)
    }
    if(!rings.length)continue
    vertices+=rings.reduce((n,ring)=>n+ring.length,0)
    if(vertices>6500)break
    result.push(rings)
  }
  return result
}

export function landscape(town:Town,images:Imagery,scenery:Scenery){
  const {canopy,sentinel,aerial}=images
  if(!canopy&&!sentinel&&!aerial)return
  const r=town.radius,n=Math.min(236,Math.ceil(r*2/2)),d=r*2/n
  const coord=(i:number)=>(i+.5)*d-r
  const lo=(z:number)=>Math.max(0,Math.floor((z+r)/d))
  const hi=(z:number)=>Math.min(n-1,Math.floor((z+r)/d))
  const mask=new Uint8Array(n*n)
  const lawn=new Array<number>(n*n),wood=new Array<number>(n*n)
  const trees:Scenery['trees']=[]
  function block(ring:Point[],holes?:Point[][]){
    const {left,top,right,bottom}=range(ring)
    for(let j=lo(top);j<=hi(bottom);j++)for(let i=lo(left);i<=hi(right);i++){
      if(inside(coord(i),coord(j),ring)&&!holes?.some(h=>inside(coord(i),coord(j),h)))mask[j*n+i]=1
    }
  }
  town.water.forEach((ring,i)=>block(ring,town.waterHoles?.[i]))
  town.buildings.forEach((ring,i)=>block(ring,town.buildingInfo?.[i]?.holes))
  // Exclude the running lanes. Keep trees on verges and private gardens.
  for(const edge of town.edges){
    const a=town.nodes[edge.a],b=town.nodes[edge.b],vx=b.x-a.x,vy=b.y-a.y
    const margin=1.35+Math.min(10.2,Math.max(5.7,(edge.width||4)+2.25))*.5
    for(let j=lo(Math.min(a.y,b.y)-margin);j<=hi(Math.max(a.y,b.y)+margin);j++){
      for(let i=lo(Math.min(a.x,b.x)-margin);i<=hi(Math.max(a.x,b.x)+margin);i++){
        const x=coord(i)-a.x,y=coord(j)-a.y,t=clamp((x*vx+y*vy)/(vx*vx+vy*vy||1))
        if((x-t*vx)**2+(y-t*vy)**2<margin*margin)mask[j*n+i]=1
      }
    }
  }
  const monuments=town.landmarks?.filter(l=>l.kind==='monument'||l.kind==='tower')??[]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=coord(i),y=coord(j),k=j*n+i
    const s=sentinel?.(x,y),a=aerial?.(x,y)
    const ndvi=s?(s[3]-s[0])/(s[3]+s[0]):0
    let green=clamp((ndvi-.2)*3.1)
    if(a){
      const [red,g,b]=a
      const leaves=clamp((2*g-red-b-6)/34)
      green=green*.25+leaves*.75
    }
    const height=canopy?.(x,y)??0
    const crown=clamp((height-1)*.32)
    lawn[k]=Math.max(crown*.75,green)
    wood[k]=crown
    if(!canopy||height<3||mask[k]||Math.max(Math.abs(x),Math.abs(y))>r-5)continue
    if(monuments.some(p=>distance(x,y,p)<100))continue
    // Avoid a tiny isolated response being mistaken for a whole tree.
    let support=0
    for(const [u,v] of [[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]]){
      if((canopy(x+u,y+v)??0)>=Math.min(5,height*.62))support++
    }
    if(support>=2)trees.push({x:tenth(x),y:tenth(y),height})
  }
  // A local maximum represents a crown, not each individual green pixel.
  // Limit density for phones, keeping the taller avenue and garden trees.
  trees.sort((a,b)=>b.height-a.height||a.x-b.x)
  const used=new Uint8Array(n*n)
  for(const tree of trees){
    const {x,y,height}=tree
    if(used[lo(y)*n+lo(x)])continue
    scenery.trees.push(tree)
    const spacing=Math.max(4.8,Math.min(11,3.7+height*.39),d*1.8)
    for(let j=lo(y-spacing);j<=hi(y+spacing);j++)for(let i=lo(x-spacing);i<=hi(x+spacing);i++){
      if(distance(coord(i),coord(j),tree)<spacing**2)used[j*n+i]=1
    }
    if(scenery.trees.length>=470)break
  }
  // Smooth isolated spots before polygonising, retaining narrow garden strips.
  for(const [grid,layer] of [[lawn,'lawns'],[wood,'groves']] as const){
    if(!grid.some(v=>v>0))continue
    const smooth=grid.slice()
    for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){
      const k=j*n+i
      smooth[k]=(4*grid[k]+grid[k-1]+grid[k+1]+grid[k-n]+grid[k+n])/8
    }
    scenery[layer]=outlines(smooth,n,d,r,.5)
  }
}

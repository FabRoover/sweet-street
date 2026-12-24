import type {Point,Town} from '../shared/types'
import {fromScreen,TILT,toScreen} from '../shared/play'

export type Ground=(x:number,z:number)=>number
export const level:Ground=()=>0
export type Relief={height:Ground;cells:number;step:number}
const plain:Relief={height:level,cells:0,step:0}
const cache=new WeakMap<NonNullable<Town['scenery']>,Relief>()
const vertical=Math.cos(TILT)

// A regular grid of triangles. The same surface is used for streets, actors,
// visibility masks and picking. Old saved maps can have no elevation survey.
export function relief(town:Town):Relief {
  const scenery=town.scenery,grid=scenery?.terrain
  if(!scenery||!grid)return plain
  const known=cache.get(scenery)
  if(known)return known
  const {size:n,heights}=grid,r=town.radius
  if(!Number.isInteger(n)||n<2||n>65||!r||heights.length!==n*n||!heights.every(Number.isFinite))return plain
  const cells=n-1,step=2*r/cells
  // Bound slopes locally at cliffs and bad samples. Even the steepest
  // draped street must stay monotonic along the isometric camera ray.
  const h=Float32Array.from(heights)
  const limit=.43*step
  for(let i=0;i<h.length;i++){
    if(i%n)h[i]=Math.min(h[i],h[i-1]+limit)
    if(i>=n)h[i]=Math.min(h[i],h[i-n]+limit)
  }
  for(let i=h.length-1;i>=0;i--){
    if(i%n<cells)h[i]=Math.min(h[i],h[i+1]+limit)
    if(i<h.length-n)h[i]=Math.min(h[i],h[i+n]+limit)
  }
  function sample(x:number,z:number){
    const u=Math.min(cells,Math.max(0,(x+r)/step)),v=Math.min(cells,Math.max(0,(z+r)/step))
    const i=Math.min(cells-1,Math.floor(u)),j=Math.min(cells-1,Math.floor(v))
    const k=i+j*n,a=u-i,b=v-j
    return a>=b?h[k]*(1-a)+h[k+1]*(a-b)+h[k+n+1]*b:
      h[k]*(1-b)+h[k+n]*(b-a)+h[k+n+1]*a
  }
  const centre=sample(0,0)
  const surface={height:(x:number,z:number)=>sample(x,z)-centre,cells,step}
  cache.set(scenery,surface)
  return surface
}
export function groundPoint(p:Point,height:Ground){
  const q=toScreen(p.x,p.y)
  q.y-=height(p.x,p.y)*vertical
  return q
}
// Invert the projected ground, including the elevation of the camera target.
// This is independent of roofs, and a mini-map tap still uses plan coordinates.
export function pickGround(x:number,y:number,origin:Point,height:Ground){
  const q=fromScreen(x,y)
  q.x+=origin.x;q.y+=origin.y
  if(height===level)return q
  const start=height(origin.x,origin.y)
  const ray=fromScreen(0,vertical)
  let lift=0
  for(let i=0;i<24;i++){
    const next=height(q.x+ray.x*lift,q.y+ray.y*lift)-start
    const error=Math.abs(lift-next)
    lift=next
    if(error<.0001)break
  }
  return {x:q.x+ray.x*lift,y:q.y+ray.y*lift}
}

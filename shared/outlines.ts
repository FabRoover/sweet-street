import type {Point} from './types.js'

export function measure(ring:Point[]){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,area=0
  let prev=ring[ring.length-1]
  for(const p of ring){
    minX=Math.min(minX,p.x);minY=Math.min(minY,p.y)
    maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y)
    area+=prev.x*p.y-p.x*prev.y
    prev=p
  }
  return {minX,minY,maxX,maxY,area:Math.abs(area/2)}
}
function inside(p:Point,ring:Point[],tolerance:number,boundary=true){
  let odd=false
  let a=ring[ring.length-1]
  for(const b of ring){
    const dx=b.x-a.x,dy=b.y-a.y
    if((a.y>p.y)!==(b.y>p.y)&&p.x<a.x+dx*(p.y-a.y)/dy)odd=!odd
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)))
    if((p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2<=tolerance**2)return boundary
    a=b
  }
  return odd
}
export function contains({ring,holes}:{ring:Point[];holes?:Point[][]},p:Point,tolerance=.25){
  return inside(p,ring,tolerance)&&!holes?.some(h=>inside(p,h,tolerance,false))
}

import type {Town, Point} from '../shared/types'
import {relief} from './relief'
import {laneWidth} from './streets'

// A heightfield has just one surface per (x,y). A bridge may have two.
// Compare against the projected centre lines of the real street ribbons,
// preferring the visible upper lane where they overlap. Named targets and
// overview taps bypass this test so either level can still be reached.
export function streetAt(town:Town,tap:Point,fallback:Point,project:(p:Point)=>Point,scale:number){
  const {height}=relief(town)
  let result=fallback,best=Infinity
  for(const [road,e] of town.edges.entries()){
    const a=town.nodes[e.a],b=town.nodes[e.b]
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/3)
    let prev={...a,road},p=project(prev)
    for(let i=1;i<=steps;i++){
      const next={x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps,road}
      const q=project(next),dx=q.x-p.x,dy=q.y-p.y
      const t=Math.max(0,Math.min(1,((tap.x-p.x)*dx+(tap.y-p.y)*dy)/(dx*dx+dy*dy||1)))
      const d=Math.hypot(tap.x-p.x-dx*t,tap.y-p.y-dy*t)/scale
      if(d<laneWidth(e.width)/2+1){
        const x=prev.x+t*(next.x-prev.x),y=prev.y+t*(next.y-prev.y)
        const raised=e.bridge&&height(x,y,road)-height(x,y)>.55
        const score=d-(raised&&d<laneWidth(e.width)*.31?laneWidth(e.width):0)
        if(score<best){best=score;result={x,y,road}}
      }
      p=q;prev=next
    }
  }
  return result
}

// Draw the dotted guide along the slope, including crests between junctions.
export function traceStreet(start:Point,path:Point[],draw:(p:Point)=>void){
  draw(start)
  let p=start
  for(const q of path){
    const steps=Math.min(220,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/3))
    for(let i=1;i<steps;i++)draw({x:p.x+(q.x-p.x)*i/steps,y:p.y+(q.y-p.y)*i/steps,road:q.road})
    draw(q)
    p=q
  }
}

import type {Point, Town} from './types.js'
import {toScreen} from './play.js'

export const distance = (a:Point,b:Point) => Math.hypot(b.x-a.x,b.y-a.y)
export type Track = Point & {a:number; b:number}
export type Step = {to:number;length:number;name:string}
export const sameRoad=(p:Track,q:Track)=>(p.a===q.a&&p.b===q.b)||(p.a===q.b&&p.b===q.a)

export class Roads {
  nodes:Point[]
  exits:Step[][]
  constructor(public town:Town){
    this.nodes=town.nodes
    this.exits=town.nodes.map(()=>[])
    for(const {a,b,name} of town.edges){
      const length=distance(this.nodes[a],this.nodes[b])
      if(length<.01)continue
      this.exits[a].push({to:b,length,name:name||''})
      this.exits[b].push({to:a,length,name:name||''})
    }
  }
  point(a:number,b:number,t:number):Track{
    const p=this.nodes[a],q=this.nodes[b]
    return {a,b,x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t}
  }
  // Nearby pixels need not be connected. A wall, river, or bridge can
  // separate runners even when their sprites nearly touch.
  within(p:Track,q:Track,reach:number){
    if(distance(p,q)>reach)return false
    if(sameRoad(p,q))return true
    const costs=new Map<number,number>()
    const queue=new Set<number>()
    const visit=(i:number,cost:number)=>{
      if(cost<=reach&&cost<(costs.get(i)??Infinity)){
        costs.set(i,cost);queue.add(i)
      }
    }
    for(const i of [p.a,p.b])visit(i,distance(p,this.nodes[i]))
    for(const i of queue){
      queue.delete(i)
      const cost=costs.get(i)!
      if((i===q.a||i===q.b)&&cost+distance(q,this.nodes[i])<=reach)return true
      for(const e of this.exits[i])visit(e.to,cost+e.length)
    }
    return false
  }
  nearest(p:Point){
    let best=Infinity, hit!:Track
    for(const {a,b} of this.town.edges){
      const start=this.nodes[a],end=this.nodes[b]
      const x=end.x-start.x,y=end.y-start.y
      const t=((p.x-start.x)*x+(p.y-start.y)*y)/(x*x+y*y)
      const q=this.point(a,b,Math.min(1,Math.max(0,t)))
      const d=distance(p,q)
      if(d<best){best=d;hit=q}
    }
    return hit
  }
  // The distance field starts at both ends of a road. This also handles
  // a moving destination halfway along a long street.
  distances(p:Track){
    const d=new Float64Array(this.nodes.length).fill(Infinity)
    const queued=new Set<number>()
    for(const i of [p.a,p.b]){d[i]=distance(p,this.nodes[i]);queued.add(i)}
    for(const i of queued){
      queued.delete(i)
      for(const e of this.exits[i]){
        if(d[i]+e.length<d[e.to]){d[e.to]=d[i]+e.length;queued.add(e.to)}
      }
    }
    return d
  }
  route(p:Track,goal:Track){
    if(sameRoad(p,goal)){
      const forward=distance(goal,this.nodes[p.b])<=distance(p,this.nodes[p.b])
      return [forward?p.b:p.a]
    }
    const d=this.distances(goal)
    let i=distance(p,this.nodes[p.a])+d[p.a]<distance(p,this.nodes[p.b])+d[p.b]?p.a:p.b
    const result=[i]
    while(result.length<this.nodes.length){
      if(i===goal.a||i===goal.b){
        result.push(i===goal.a?goal.b:goal.a)
        break
      }
      const step=this.exits[i].reduce((a,b)=>a.length+d[a.to]<b.length+d[b.to]?a:b)
      if(d[step.to]>=d[i])break
      result.push(i=step.to)
    }
    return result
  }
  turn(at:number,prev:number,dir:Point,north=false){
    const exits=this.exits[at]
    if(exits.length===1)return prev
    let best=-Infinity, target=prev
    for(const e of exits){
      if(e.to===prev)continue
      const p=this.nodes[e.to],q=this.nodes[at]
      const v=toScreen(p.x-q.x,p.y-q.y,north)
      const affinity=(dir.x*v.x+dir.y*v.y)/Math.hypot(v.x,v.y)
      if(affinity>best){best=affinity;target=e.to}
    }
    return target
  }
}


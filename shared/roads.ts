import type {Point, Town} from './types.js'
import {TILT,toScreen} from './play.js'
import {relief} from './relief.js'

export const distance = (a:Point,b:Point) => Math.hypot(b.x-a.x,b.y-a.y)
export type Track = Point & {a:number; b:number}
export type Direction = Point & {relief?:true}
export type Step = {to:number;length:number;name:string}
export const sameRoad=(p:Track,q:Track)=>(p.a===q.a&&p.b===q.b)||(p.a===q.b&&p.b===q.a)

export class Roads {
  nodes:Point[]
  exits:Step[][]
  readonly hasBridges:boolean
  private readonly ids=new Map<number,number>()
  constructor(public town:Town){
    this.nodes=town.nodes
    this.exits=town.nodes.map(()=>[])
    this.hasBridges=town.edges.some(e=>e.bridge)
    for(const [i,{a,b,name}] of town.edges.entries()){
      const length=distance(this.nodes[a],this.nodes[b])
      if(length<.01)continue
      this.ids.set(this.key(a,b),i)
      this.exits[a].push({to:b,length,name:name||''})
      this.exits[b].push({to:a,length,name:name||''})
    }
  }
  private key(a:number,b:number){
    return Math.min(a,b)*this.nodes.length+Math.max(a,b)
  }
  index(a:number,b:number){return this.ids.get(this.key(a,b))}
  // The simulation only needs the two node ids. Resolve height identity
  // from the *current* segment as a point leaves the simulation, so a turn,
  // U-turn or respawn can never leave stale bridge metadata behind.
  position({x,y,a,b}:Track):Point{
    if(this.hasBridges){
      const road=this.index(a,b)
      if(road!==undefined&&this.town.edges[road].bridge)return {x,y,road}
    }
    return {x,y}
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
  private project(p:Point,i:number){
    const {a,b,bridge}=this.town.edges[i]
    const start=this.nodes[a],end=this.nodes[b]
    const x=end.x-start.x,y=end.y-start.y
    const t=((p.x-start.x)*x+(p.y-start.y)*y)/(x*x+y*y)
    const q=this.point(a,b,Math.min(1,Math.max(0,t)))
    if(bridge)q.road=i
    return q
  }
  nearest(p:Point){
    if(p.road!==undefined&&Number.isSafeInteger(p.road)&&this.town.edges[p.road])
      return this.project(p,p.road)
    let best=Infinity, hit!:Track
    for(let i=0;i<this.town.edges.length;i++){
      const q=this.project(p,i)
      // Coordinates in a frame are rounded to centimetres. At a tie
      // an unmarked point belongs to the lower street.
      const d=distance(p,q)+(q.road===undefined?0:.01)
      if(d<best){best=d;hit=q}
    }
    return hit
  }
  // Each corner belongs to the segment leading into it. Interpolate
  // between successive points using the destination's road.
  corners(from:Track,goal:Track){
    const turns=this.route(from,goal).slice(0,-1)
    let a=turns[0]===from.a?from.b:from.a
    return turns.map(b=>{
      const p=this.position({...this.nodes[b],a,b})
      a=b
      return p
    })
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
  // Compare a swipe with the visible first stretch of the exit, or the
  // stretch beside the runner when deciding to reverse. On a long road
  // the opposite end can be over a hill. Lengths and physics stay in plan.
  direction(a:number,b:number,beside?:Point){
    const start=this.nodes[a],end=this.nodes[b]
    const v=toScreen(end.x-start.x,end.y-start.y)
    if(!this.hasBridges&&!this.town.scenery?.terrain)return v
    const length=distance(start,end)
    if(length<.01)return v
    const span=Math.min(1,15/length)
    const t=beside?Math.max(0,Math.min(1-span,distance(beside,start)/length-span*.5)):0
    const from=this.point(a,b,t),to=this.point(a,b,t+span)
    const {height}=relief(this.town),road=this.index(a,b)
    v.y-=(height(to.x,to.y,road)-height(from.x,from.y,road))*Math.cos(TILT)/span
    return v
  }
  turn(at:number,prev:number,dir:Direction){
    const exits=this.exits[at]
    if(exits.length===1)return prev
    let best=-Infinity, target=prev
    for(const e of exits){
      if(e.to===prev)continue
      const p=this.nodes[e.to],q=this.nodes[at]
      const v=dir.relief?this.direction(at,e.to):toScreen(p.x-q.x,p.y-q.y)
      const affinity=(dir.x*v.x+dir.y*v.y)/Math.hypot(v.x,v.y)
      if(affinity>best){best=affinity;target=e.to}
    }
    return target
  }
}

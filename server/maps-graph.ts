import type { ContextLine, Point, Street, Town } from '../shared/types.js'

export type Segment = Pick<Street,'bridge'|'surface'> & {
  a:Point; b:Point; rank:number; grade:number; name?:string; width?:number
}
export type Bounds = { left:number; top:number; right:number; bottom:number }
export type Network = Pick<Town, 'nodes' | 'edges'> & { context:ContextLine[] }
export const distance = (a:Point, b:Point) => Math.hypot(a.x - b.x, a.y - b.y)
const pointAt = (a:Point, b:Point, t:number) => ({x:a.x+t*(b.x-a.x), y:a.y+t*(b.y-a.y)})
const origin = {x:0, y:0}
export const roundPoint = (p:Point) => ({x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10})

// Clip at the exact tile boundary to avoid duplicate geometry in tile buffers.
export function clip(a:Point, b:Point, box:Bounds): [Point,Point] | undefined {
  let start = 0, end = 1
  for (const key of ['x','y'] as const) {
    const lo = key === 'x' ? box.left : box.top, hi = key === 'x' ? box.right : box.bottom
    const d = b[key] - a[key]
    if (!d) {
      if (a[key] < lo || a[key] > hi) return
    } else {
      const t0 = (lo-a[key])/d, t1 = (hi-a[key])/d
      start = Math.max(start, Math.min(t0,t1))
      end = Math.min(end, Math.max(t0,t1))
      if (start >= end) return
    }
  }
  return [pointAt(a,b,start),pointAt(a,b,end)]
}

export function polygon(points:Point[], box:Bounds, limit:number, minArea:number) {
  // Outer rings are clockwise in vector tile (screen) coordinates.
  const area = (path:Point[]) => path.reduce((sum,a,i) => {
    const b = path[(i+1)%path.length]
    return sum + a.x*b.y - b.x*a.y
  },0)/2
  if (area(points) <= minArea) return []
  for (const [key, value, side] of [
    ['x',box.left,1],['y',box.top,1],['x',box.right,-1],['y',box.bottom,-1]
  ] as const) {
    const next:Point[] = []
    let a = points[points.length-1]
    for (const b of points) {
      const aIn = (a[key]-value)*side >= 0, bIn = (b[key]-value)*side >= 0
      if (aIn !== bIn) next.push(pointAt(a,b,(value-a[key])/(b[key]-a[key])))
      if (bIn) next.push(b)
      a = b
    }
    points = next
    if (points.length < 3) return []
  }
  points = points.map(roundPoint).filter((p,i,list) => distance(p,list[(i+1)%list.length]) > .09)
  // Bound work on very large natural features. Preserve small architectural
  // details and the corners of adjoining buildings at normal tile resolution.
  if (points.length > 2000) points = points.filter((_,i)=>i%Math.ceil(points.length/2000)===0)
  while (points.length > 3) {
    let best = Infinity, idx = 0
    for (let i=0;i<points.length;i++) {
      const a=points[(i+points.length-1)%points.length], b=points[i], c=points[(i+1)%points.length]
      const loss = Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))
      if (loss < best) { best = loss; idx = i }
    }
    if (points.length <= limit && best > .04) break
    points.splice(idx,1)
  }
  return points.length > 2 && area(points) > minArea ? points : []
}

function offset(p:Point, a:Point, b:Point) {
  const dx=b.x-a.x, dy=b.y-a.y
  const t = ((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1)
  return distance(p,pointAt(a,b,Math.max(0,Math.min(t,1))))
}

// Keep comparisons local even in city centres mapped down to every footpath.
class SpatialIndex {
  cells = new Map<number,Segment[]>()
  cellsFor({a,b}:Segment, pad=0) {
    const ids:number[]=[]
    for (let x=Math.floor((Math.min(a.x,b.x)-pad)/40);x<=Math.floor((Math.max(a.x,b.x)+pad)/40);x++)
      for (let y=Math.floor((Math.min(a.y,b.y)-pad)/40);y<=Math.floor((Math.max(a.y,b.y)+pad)/40);y++)
        ids.push(x*1000+y)
    return ids
  }
  add(s:Segment) {
    for (const id of this.cellsFor(s)) {
      if (!this.cells.has(id)) this.cells.set(id,[])
      this.cells.get(id)!.push(s)
    }
  }
  nearby(s:Segment, pad:number) {
    const near = new Set<Segment>()
    for (const id of this.cellsFor(s,pad))
      for (const item of this.cells.get(id) ?? []) near.add(item)
    return near
  }
}

function parallel(s:Segment,t:Segment) {
  return Math.abs((s.b.x-s.a.x)*(t.b.x-t.a.x)+(s.b.y-s.a.y)*(t.b.y-t.a.y))
    / (distance(s.a,s.b)*distance(t.a,t.b) || 1)
}

function intersection(s:Segment,t:Segment):Point|undefined {
  const sx=s.b.x-s.a.x, sy=s.b.y-s.a.y, tx=t.b.x-t.a.x, ty=t.b.y-t.a.y
  const dx=t.a.x-s.a.x, dy=t.a.y-s.a.y, det=sx*ty-sy*tx
  if (Math.abs(det)<.0001) return
  const u=(dx*ty-dy*tx)/det, v=(dx*sy-dy*sx)/det
  if (u>=0 && u<=1 && v>=0 && v<=1) return pointAt(s.a,s.b,u)
}

// Tile features are independent polylines. A common endpoint can disappear
// from just one of them when the tile producer simplifies a straight line.
// Keep a sub-metre tolerance for these T joins, never a road-width snap.
const stitch = .55
function split(segments:Segment[]) {
  const streets = new SpatialIndex()
  const cuts = new Map<Segment,Point[]>()
  for (const s of segments) {
    const points = [s.a,s.b]
    for (const t of streets.nearby(s,stitch)) {
      if (s.grade!==t.grade) continue
      const others=cuts.get(t)!
      const p=intersection(s,t)
      if (p) {
        points.push(p)
        others.push(p)
      } else {
        // Collinear tile duplicates may cover only part of an existing road.
        // Split both at overlapping ends so common edges deduplicate exactly.
        const tolerance=parallel(s,t)>.96 ? .08 : stitch
        for (const q of [s.a,s.b]) if (offset(q,t.a,t.b)<tolerance) others.push(q)
        for (const q of [t.a,t.b]) if (offset(q,s.a,s.b)<tolerance) points.push(q)
      }
    }
    streets.add(s)
    cuts.set(s,points)
  }
  return cuts
}

type Link = Omit<Street,'a'|'b'>
type Vertex = Point & { grade:number; links:Map<Vertex,Link> }
function join(a:Vertex,b:Vertex,link:Link) {
  if (a===b) return
  const prior=a.links.get(b)
  if (prior) {
    // Prefer the primary carriageway, but retain metadata on duplicate ways.
    if ((prior.name || !link.name) && (prior.width || !link.width)) return
    link={...prior,name:prior.name||link.name,width:prior.width??link.width}
  }
  a.links.set(b,link)
  b.links.set(a,link)
}

// Connect a ground approach to the start or end of a bridge only if both
// have a common endpoint and their directions continue into one another.
// Through-lines on different levels stay separate even at a shared vertex.
function linkApproaches(locations:Map<string,Vertex[]>) {
  for (const levels of locations.values()) {
    if (levels.length<2) continue
    for (const tip of levels) {
      if (tip.links.size!==1) continue
      const [[side,link]]=tip.links
      let best=.86, towards:Vertex|undefined
      for (const other of levels) {
        if (other===tip || other.grade===tip.grade) continue
        for (const [next,way] of other.links) {
          if (link.name && way.name && link.name!==way.name) continue
          const score=((side.x-tip.x)*(tip.x-next.x)+(side.y-tip.y)*(tip.y-next.y)) /
            (distance(side,tip)*distance(tip,next))
          if (score>best) { best=score; towards=other }
        }
      }
      if (!towards) continue
      tip.links.clear()
      side.links.delete(tip)
      join(towards,side,link)
    }
  }
}

// Classify links after matching the name layer. A pavement may carry exactly
// the same name as its road (or "Street A / Street B" at a crossing).
function pathPriority(nodes:Vertex[]) {
  const roads=new SpatialIndex(),priority=new Map<Link,number>()
  const streets:(Segment&{link:Link})[]=[]
  for(const a of nodes)for(const [b,link] of a.links){
    if(priority.has(link))continue
    priority.set(link,0)
    const road=link.kind==='road'&&(link.width??6)>=4
    const pedestrian=link.kind==='path'&&(link.width??2)>=4.5
    // Paved service roads (including some bridges) can also have pavements.
    if(road||pedestrian||link.kind==='road'&&(link.width??0)>=3.8)
      roads.add({a,b,...link,rank:0,grade:a.grade})
    if(!road&&!pedestrian)streets.push({a,b,...link,rank:1,grade:a.grade,link})
  }
  for(const s of streets){
    const {link}=s
    const mid=pointAt(s.a,s.b,.5)
    let value=s.name?1:2
    if(link.kind==='path')for(const road of roads.nearby(s,18)){
      if(road.grade!==s.grade||offset(mid,road.a,road.b)>Math.max(13,(road.width??6)*1.7))continue
      const duplicate=road.name&&s.name?.split(' / ').includes(road.name)
      const alignment=parallel(s,road)
      if(s.name&&!duplicate&&alignment<.96)continue
      value=Math.max(value,alignment>.78?4:3)
    }
    priority.set(link,value)
  }
  return priority
}

// Treat the whole run between two decisions as a unit. A short segment can
// be a bend on a long lane, or the only genuine connection into a park.
function pathBetween(start:Vertex,next:Vertex,priority:Map<Link,number>,stopAtStreet=false){
  const path=[start]
  let length=0,rank=0,named=false
  do{
    const prev=path[path.length-1],link=prev.links.get(next)!
    const d=distance(prev,next)
    length+=d
    rank+=d*priority.get(link)!
    named ||= !!link.name
    path.push(next)
    if(next.links.size!==2||next===start)break
    for(const v of next.links.keys())if(v!==prev){next=v;break}
    if(stopAtStreet&&rank>0&&!priority.get(path.at(-1)!.links.get(next)!))break
  }while(true)
  return {path,length,rank:rank/length,named}
}
function erase(path:Vertex[]){
  for(let i=1;i<path.length;i++){
    path[i-1].links.delete(path[i])
    path[i].links.delete(path[i-1])
  }
}

function trimTips(nodes:Vertex[],priority:Map<Link,number>){
  let changed=true
  while(changed){
    changed=false
    for(const tip of nodes){
      if(tip.links.size!==1)continue
      const {path,length,rank,named}=pathBetween(tip,tip.links.keys().next().value!,priority,true)
      const end=path[path.length-1]
      if(end.links.size===1)continue // a single road or trail on a sparse map
      const span=distance(tip,end)
      // A long meandering rural trail is useful. A short anonymous path
      // folding back alongside a market or an entrance adds a false choice.
      const minimum=rank>=2.45?Infinity:rank>1.5&&!named?100:rank>.5?28:14
      if((!named&&rank>1.5?span:length)<minimum){
        erase(path)
        changed=true
      }
    }
  }
}

// A narrow loop is usually two pavements and their crossing, or a footway
// beside a road. Measure area along the actual bends of both alternatives.
// Only remove a path when a *still connected* alternate route exists.
function redundant(path:Vertex[],length:number,rank:number){
  const start=path[0],end=path[path.length-1]
  const limit=rank>=2.8?650:rank>=1.5?230:90
  const costs=new Map([[start,0]]),from=new Map<Vertex,Vertex>()
  const queue=new Set([start])
  for(const a of queue){
    queue.delete(a)
    for(const b of a.links.keys()){
      if(a===start&&b===path[1])continue
      const step=costs.get(a)!+distance(a,b)
      if(step>limit||step>=(costs.get(end)??Infinity)||step>=(costs.get(b)??Infinity))continue
      costs.set(b,step);from.set(b,a)
      if(b!==end)queue.add(b)
    }
  }
  const other=costs.get(end)
  if(other===undefined)return false
  const perimeter=length+other
  if(perimeter<(rank>=1.5?95:55))return true
  const cross=(a:Vertex,b:Vertex)=>a.x*b.y-a.y*b.x
  let area=0
  for(let i=1;i<path.length;i++)area+=cross(path[i-1],path[i])
  for(let a=end;a!==start;a=from.get(a)!)area+=cross(a,from.get(a)!)
  return Math.abs(area)/perimeter<(rank>=2.8?17:rank>=1.5?10:4)
}

function prune(nodes:Vertex[]){
  const priority=pathPriority(nodes)
  trimTips(nodes,priority)
  const seen=new Set<Link>(),runs:ReturnType<typeof pathBetween>[]=[]
  for(const a of nodes)if(a.links.size>2)for(const [b,link] of a.links){
    if(seen.has(link))continue
    const run=pathBetween(a,b,priority),path=run.path
    seen.add(path.at(-1)!.links.get(path.at(-2)!)!)
    if(run.rank>0&&path.at(-1)!.links.size>1)runs.push(run)
  }
  // Check pavements first, before crossings, then paths farther from a road.
  runs.sort((a,b)=>b.rank-a.rank||b.length-a.length)
  for(const {path,length,rank} of runs){
    if(redundant(path,length,rank))erase(path)
  }
  trimTips(nodes,priority)
}

// Remove redundant points only on straight, uninterrupted stretches.
function simplify(nodes:Vertex[]) {
  for (const node of nodes) {
    if (node.links.size!==2) continue
    const [[a,left],[b,right]]=node.links
    if (left.kind!==right.kind || left.name!==right.name || left.width!==right.width) continue
    if (node.grade!==a.grade || node.grade!==b.grade || a.links.has(b)) continue
    if (offset(node,a,b)>.1 || distance(a,b)>120) continue
    node.links.clear()
    a.links.delete(node)
    b.links.delete(node)
    join(a,b,left)
  }
}

// Prefer a substantial linked neighbourhood near the pin. Other components
// still reach the renderer but cannot strand a player or a moving pickup.
function choose(nodes:Vertex[]) {
  let high=-1, chosen:Vertex[]=[]
  const seen=new Set<Vertex>()
  for (const v of nodes) {
    if (!v.links.size || seen.has(v)) continue
    const group=[v]
    seen.add(v)
    let gap=Infinity, length=0
    for (const node of group) for (const next of node.links.keys()) {
      gap=Math.min(gap,offset(origin,node,next))
      length+=distance(node,next)/2
      if (!seen.has(next)) {seen.add(next); group.push(next)}
    }
    const score=Math.pow(length,.65)/(1+gap/70)
    if (score>high) {high=score; chosen=group}
  }
  return chosen
}

function labelledCuts(s:Segment,points:Point[],labels:SpatialIndex) {
  const matches:{label:Segment;penalty:number}[]=[]
  if (!s.name) for (const label of labels.nearby(s,3)) {
    if (!label.name || label.grade!==s.grade) continue
    const alignment=parallel(s,label)
    if (alignment<.92) continue
    matches.push({label,penalty:10*(1-alignment)+(s.rank===label.rank ? 0 : 2)})
  }
  // The name layer may change halfway along one transportation geometry.
  // Project those boundaries back onto the original line, without moving it.
  if (new Set(matches.map(m=>m.label.name)).size>1) {
    const dx=s.b.x-s.a.x, dy=s.b.y-s.a.y
    for (const {label} of matches) for (const q of [label.a,label.b]) {
      const t=((q.x-s.a.x)*dx+(q.y-s.a.y)*dy)/(dx*dx+dy*dy)
      if (t>0 && t<1 && offset(q,s.a,s.b)<.5) points.push(pointAt(s.a,s.b,t))
    }
  }
  return (a:Point,b:Point)=>{
    const mid=pointAt(a,b,.5)
    let best=3,name=s.name
    for (const {label,penalty} of matches) {
      const cost=offset(mid,label.a,label.b)+penalty
      if (cost<best) {best=cost;name=label.name}
    }
    return name
  }
}

export function contextLines(segments:Segment[],labels:Segment[]):ContextLine[]{
  const names=new SpatialIndex()
  for(const label of labels)names.add(label)
  return segments.map(s=>{
    const name=labelledCuts(s,[],names)(s.a,s.b)
    return {a:roundPoint(s.a),b:roundPoint(s.b),width:s.width||2.4,kind:s.rank===3?'path':'road',...(name?{name}:{})}
  })
}

export function network(segments:Segment[], labels:Segment[]):Network {
  const nodes:Vertex[]=[], locations=new Map<string,Vertex[]>()
  const buckets=new Map<number,Vertex[]>()
  const names=new SpatialIndex()
  for (const label of labels) names.add(label)
  function snap(point:Point,grade:number) {
    const p=roundPoint(point)
    const key=p.x+','+p.y
    const levels=locations.get(key)
    const existing=levels?.find(n=>n.grade===grade)
    if (existing) return existing
    // A single junction can be drawn as several independently rounded
    // intersections. Only merge those within a tile's quantisation error.
    const cell=Math.floor(p.x)*10000+Math.floor(p.y)
    let nearest:Vertex|undefined, gap=stitch
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      for (const v of buckets.get(cell+i*10000+j)??[]) {
        if (v.grade!==grade) continue
        const d=distance(v,p)
        if (d<gap) {gap=d;nearest=v}
      }
    }
    if (nearest) return nearest
    const node={...p,grade,links:new Map<Vertex,Link>()}
    if (levels) levels.push(node)
    else locations.set(key,[node])
    const bucket=buckets.get(cell)
    if (bucket) bucket.push(node)
    else buckets.set(cell,[node])
    nodes.push(node)
    return node
  }
  const ordered=segments.filter(s=>distance(s.a,s.b)>.1).sort((a,b)=>a.rank-b.rank)
  for (const [s,cuts] of split(ordered)) {
    const nameAt=labelledCuts(s,cuts,names)
    const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y
    cuts.sort((p,q)=>(p.x-q.x)*dx+(p.y-q.y)*dy)
    let prev=snap(cuts[0],s.grade)
    for (let i=1;i<cuts.length;i++) {
      const next=snap(cuts[i],s.grade)
      if (prev===next) continue
      const link:Link={kind:s.rank===0 || s.rank===2 ? 'road' : 'path'}
      const name=nameAt(prev,next)
      if (name) link.name=name
      if (s.width!==undefined) link.width=s.width
      if (s.bridge) link.bridge=true
      if (s.surface) link.surface=s.surface
      join(prev,next,link)
      prev=next
    }
  }
  linkApproaches(locations)
  prune(nodes)
  simplify(nodes)
  const connected=choose(nodes)
  const idx=new Map(connected.map((node,i)=>[node,i]))
  const out:Network={nodes:connected.map(roundPoint),edges:[],context:[]}
  for (const [v,a] of idx) for (const [w,link] of v.links) {
    const b=idx.get(w)!
    if (a>=b) continue
    let from=a
    const pieces=Math.ceil(distance(v,w)/98)
    for (let i=1;i<pieces;i++) {
      const to=out.nodes.push(roundPoint(pointAt(v,w,i/pieces)))-1
      out.edges.push({a:from,b:to,...link})
      from=to
    }
    out.edges.push({a:from,b,...link})
  }
  const seen=new Set<Vertex>()
  for (const v of nodes) {
    if (idx.has(v)) continue
    seen.add(v)
    for (const [w,link] of v.links) if (!seen.has(w)) {
      out.context.push({a:roundPoint(v),b:roundPoint(w),...link,width:link.width??(link.kind==='road'?6:2)})
    }
  }
  return out
}

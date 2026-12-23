import type { Point, Street, Town } from '../shared/types.js'

export type Segment = {
  a:Point; b:Point; rank:number; grade:number; name?:string
}
export type Bounds = { left:number; top:number; right:number; bottom:number }
export type Network = Pick<Town, 'nodes' | 'edges'>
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
  points = points.map(roundPoint).filter((p,i,list) => distance(p,list[(i+1)%list.length]) > .4)
  if (points.length > 400) points = points.filter((_,i)=>i%Math.ceil(points.length/400)===0)
  // Reduce large building outlines while preserving the major corners.
  while (points.length > 3) {
    let best = Infinity, idx = 0
    for (let i=0;i<points.length;i++) {
      const a=points[(i+points.length-1)%points.length], b=points[i], c=points[(i+1)%points.length]
      const loss = Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))
      if (loss < best) { best = loss; idx = i }
    }
    if (points.length <= limit && best > 3) break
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

// MVT stores cartographic lines, with neither a routing graph nor guaranteed
// shared vertices at intersections. Split at crossings before simplification.
function split(segments:Segment[], labels:Segment[]) {
  const names = new SpatialIndex(), streets = new SpatialIndex()
  for (const label of labels) names.add(label)
  const cuts = new Map<Segment,Point[]>()
  for (const s of segments.sort((a,b)=>a.rank-b.rank)) {
    const mid = pointAt(s.a,s.b,.5)
    let best = 4
    for (const label of names.nearby(s,4)) {
      const gap = offset(mid,label.a,label.b)
      if (gap < best && parallel(s,label)>.92) {best=gap; s.name=label.name}
    }
    const near = streets.nearby(s,15)
    // Merge pavements and bike lanes that would cover the same street in game.
    if (s.rank>=2 && [...near].some(t=>t.rank<s.rank && t.grade===s.grade &&
      parallel(s,t)>.83 && offset(mid,t.a,t.b)<12)) continue
    const points = [s.a,s.b]
    for (const t of near) {
      if (s.grade !== t.grade) continue
      const p=intersection(s,t)
      if (p) { points.push(p); cuts.get(t)!.push(p) }
      else {
        // Quantisation can leave the side street just shy of the main line.
        for (const q of [s.a,s.b]) if (offset(q,t.a,t.b)<1.6) cuts.get(t)!.push(q)
        for (const q of [t.a,t.b]) if (offset(q,s.a,s.b)<1.6) points.push(q)
      }
    }
    streets.add(s)
    cuts.set(s,points)
  }
  return cuts
}

type Link = Pick<Street,'kind'|'name'>
type Vertex = Point & { links:Map<Vertex,Link> }
function join(a:Vertex,b:Vertex,link:Link) {
  if (a===b || a.links.has(b)) return
  a.links.set(b,link)
  b.links.set(a,link)
}
function drop(v:Vertex) {
  for (const n of v.links.keys()) n.links.delete(v)
  v.links.clear()
}

function simplify(nodes:Vertex[]) {
  for (let pass=0;pass<10;pass++) {
    let changed = false
    for (const node of nodes) {
      const [a,b] = node.links.keys()
      if (!a) continue
      if (!b && distance(a,node)<24) {drop(node); changed=true; continue}
      if (node.links.size !== 2) continue
      if (a.links.has(b)) {
        // A pavement alongside a street can form a very thin triangle.
        if (offset(node,a,b)<16) {drop(node); changed=true}
        continue
      }
      const d=distance(a,b), shortest=Math.min(distance(a,node),distance(b,node))
      if (offset(node,a,b) > (shortest<20 ? 6 : 3.5) || d>130) continue
      const l1=node.links.get(a)!, l2=node.links.get(b)!
      const link = distance(a,node)>distance(b,node) ? l1 : l2
      join(a,b,link)
      drop(node)
      changed=true
    }
    if (!changed) break
  }
}

// A bend straightened above may now run through a nearby junction. Make that
// turn available for players as well as for the sweets' route finder.
function alignJunctions(nodes:Vertex[]) {
  for (let pass=0;pass<2;pass++) {
    const seen=new Set<Vertex>()
    for (const a of nodes) {
      seen.add(a)
      for (const [b,link] of [...a.links]) {
        if (seen.has(b)) continue
        const near=nodes.filter(c=>c!==a && c!==b && c.links.size && offset(c,a,b)<10)
        if (!near.length) continue
        a.links.delete(b)
        b.links.delete(a)
        near.sort((p,q)=>distance(a,p)-distance(a,q))
        let prev=a
        for (const v of [...near,b]) {join(prev,v,link); prev=v}
      }
    }
    simplify(nodes)
  }
}

// Keep a single connected component. Weight proximity strongly so a distant
// dense housing estate cannot displace the chosen block.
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

export function network(segments:Segment[], labels:Segment[]):Network {
  const nodes:Vertex[]=[]
  function snap(p:Point) {
    let nearest:Vertex|undefined, best=14
    for (const node of nodes) {
      const d=(p.x-node.x)**2+(p.y-node.y)**2
      if (d < best*best) {nearest=node; best=Math.sqrt(d)}
    }
    if (nearest) return nearest
    const vertex = {...roundPoint(p),links:new Map<Vertex,Link>()}
    nodes.push(vertex)
    return vertex
  }
  for (const [s,cuts] of split(segments,labels)) {
    cuts.sort((p,q)=>distance(p,s.a)-distance(q,s.a))
    let prev=snap(cuts[0])
    const link:Link = {kind:s.rank===0?'road':'path'}
    if (s.name) link.name=s.name
    for (const p of cuts.slice(1)) {
      const next=snap(p)
      join(prev,next,link)
      prev=next
    }
  }
  simplify(nodes)
  const chosen=choose(nodes)
  alignJunctions(chosen)
  const connected=chosen.filter(v=>v.links.size)
  const idx=new Map(connected.map((node,i)=>[node,i]))
  const out:Network={nodes:connected.map(roundPoint),edges:[]}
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
  return out
}

// A straight country lane offers no opportunity to outmanoeuvre a pursuer.
// Give sparse maps up to two marked detours, using endpoints of real streets.
// Never draw another crossing where the game would not offer a turn.
export function addShortcuts(town:Town) {
  const {nodes,edges,radius}=town
  const original=edges.slice()
  const used=new Set<number>()
  const order=original.sort((s,t)=>distance(pointAt(nodes[s.a],nodes[s.b],.5),origin)
    -distance(pointAt(nodes[t.a],nodes[t.b],.5),origin))
  const clear=(a:Point,b:Point) => !edges.some(e=>{
    const c=nodes[e.a], d=nodes[e.b]
    if (c===a || c===b || d===a || d===b) return false
    return !!intersection({a,b,rank:0,grade:0},{a:c,b:d,rank:0,grade:0}) ||
      Math.min(offset(c,a,b),offset(d,a,b),offset(a,c,d),offset(b,c,d))<12
  })
  for (const {a,b} of order) {
    if (edges.length-nodes.length+1>=2) return
    if (used.has(a) || used.has(b)) continue
    const p=nodes[a], q=nodes[b], length=distance(p,q)
    if (length<43) continue
    for (const side of [1,-1]) {
      const gap=Math.min(74,length*.83)*side/length
      const bend=(t:number) => roundPoint({
        x:p.x+(q.x-p.x)*t-(q.y-p.y)*gap,
        y:p.y+(q.y-p.y)*t+(q.x-p.x)*gap
      })
      const l=bend(.12), r=bend(.88)
      if (Math.max(Math.abs(l.x),Math.abs(l.y),Math.abs(r.x),Math.abs(r.y))>radius) continue
      if (!clear(p,l) || !clear(l,r) || !clear(r,q)) continue
      const i=nodes.push(l,r)-2
      edges.push({a,b:i,kind:'shortcut'},{a:i,b:i+1,kind:'shortcut'},{a:i+1,b,kind:'shortcut'})
      used.add(a)
      used.add(b)
      break
    }
  }
}

import type {Point,Town} from './types.js'
import {contains,measure} from './outlines.js'
import {distance,Roads} from './roads.js'
import {parallelStreets,segmentDistance} from './parallel.js'
import {relief} from './relief.js'

const cache=new WeakMap<Town,Town>()
const reach=14,interval=64
type Candidate={i:number;j:number;a:Point;b:Point;gap:number;score:number}

// New paths need a clear strip, not just an empty midpoint. Keep the entire
// width away from walls, water, other roads, isolated landmarks and cliffs.
function clearance(town:Town){
  const buildings=(town.buildings??[]).map(ring=>({ring,...measure(ring)}))
  const water=(town.water??[]).map((ring,i)=>({ring,holes:town.waterHoles?.[i],...measure(ring)}))
  const obstacles=[...buildings,...water]
  const {height}=relief(town)
  return ({i,j,a,b,gap}:Candidate,near:number[])=>{
    const pad=2.5
    const x0=Math.min(a.x,b.x)-pad,x1=Math.max(a.x,b.x)+pad
    const y0=Math.min(a.y,b.y)-pad,y1=Math.max(a.y,b.y)+pad
    if(Math.max(-x0,x1,-y0,y1)>town.radius-2)return false
    const around=obstacles.filter(o=>o.maxX>=x0&&o.minX<=x1&&o.maxY>=y0&&o.minY<=y1)
    if(town.landmarks?.some(p=>segmentDistance(p,a,b)<4))return false
    const count=Math.ceil(gap),dx=(b.x-a.x)/count,dy=(b.y-a.y)/count
    let h=height(a.x,a.y)
    for(let step=0;step<=count;step++){
      const p={x:a.x+step*dx,y:a.y+step*dy}
      const next=height(p.x,p.y)
      if(Math.abs(next-h)>.225*gap/count)return false
      h=next
      if(around.some(o=>contains(o,p,pad)))return false
      for(const id of near){
        if(id===i||id===j)continue
        const e=town.edges[id]
        if(segmentDistance(p,town.nodes[e.a],town.nodes[e.b])<Math.max(4,(e.width??4)*.5+pad))return false
      }
    }
    return true
  }
}

function connect(town:Town){
  if(town.edges.some(e=>e.shortcut))return town
  const {spans,near}=parallelStreets(town,reach+10)
  const proposals:Candidate[]=[]
  for(const {i,j,length,pair} of spans){
    if(length<19)continue
    const p=town.edges[i],q=town.edges[j]
    if(p.a===q.a||p.a===q.b||p.b===q.a||p.b===q.b)continue
    if([p,q].some(e=>e.surface==='steps'||e.surface==='crossing'||e.width===1.9))continue
    // Leave room for a clear junction at either end. Try several sites
    // along a long block so one obstructed spot doesn't rule out the rest.
    const n=Math.floor((length*.5-8)/4)
    for(let step=-n;step<=n;step++){
      const {a,b,gap}=pair(length*.5+step*4)
      if(gap<3.2||gap>reach)continue
      proposals.push({i,j,a,b,gap,score:Math.min(length,80)-Math.abs(step)*4-gap})
    }
  }
  if(!proposals.length)return town
  const roads=new Roads(town),clear=clearance(town)
  const selected:Candidate[]=[],used=new Set<number>()
  for(const site of proposals.sort((a,b)=>b.score-a.score)){
    const {i,j,a,b,gap}=site
    if(used.has(i)||used.has(j)||selected.some(s=>distance(s.a,a)<interval||distance(s.b,b)<interval))continue
    // A crossing about 30 m along the street already offers a short way
    // across. Check walking distance, including links made of several edges.
    const p=town.edges[i],q=town.edges[j]
    if(roads.within({...a,a:p.a,b:p.b},{...b,a:q.a,b:q.b},gap+60))continue
    if(!clear(site,near[i]))continue
    selected.push(site);used.add(i);used.add(j)
    if(selected.length>=12)break
  }
  if(!selected.length)return town
  const edges=town.edges.slice(),nodes=town.nodes.slice()
  // Keep all original indices (especially decks). Split the two roads at
  // the actual junctions so steering, bots and pathfinding all see the link.
  function split(i:number,point:Point){
    const e=edges[i],id=nodes.push(point)-1
    edges[i]={...e,b:id}
    edges.push({...e,a:id})
    return id
  }
  for(const site of selected){
    const a=split(site.i,site.a),b=split(site.j,site.b)
    edges.push({a,b,kind:'path',width:2.4,surface:'crossing',shortcut:true})
  }
  return {...town,nodes,edges}
}

// Derive the playable graph from the signed map without modifying the
// saved source. Use exactly the same pass on the client and in a room.
export function withShortcuts(town:Town){
  const known=cache.get(town)
  if(known)return known
  const view=connect(town)
  cache.set(town,view);cache.set(view,view)
  return view
}

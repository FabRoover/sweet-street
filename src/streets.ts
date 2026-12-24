import type {Point, Town} from '../shared/types'
import {basis, siteOf} from '../shared/roof-basis'

// Keep the map, movement and saved street widths in real metres. Widen
// only the gold running surface. The two narrow outlines stay constant.
export const laneWidth=(metres?:number)=>1.15*Math.min(10.2,Math.max(5.7,(metres||4)+2.25))
export const laneBorder=1.6

const layouts=new WeakMap<Town,Town>()
const axes=new WeakMap<Point[],ReturnType<typeof basis>>()
export function roofAxis(ring:Point[]){
  const axis=axes.get(ring)
  return axis?{...axis}:basis(ring)
}

function laneBounds(town:Town){
  const degree=new Uint16Array(town.nodes.length)
  for(const e of town.edges){degree[e.a]++;degree[e.b]++}
  return town.edges.map(e=>{
    const a=town.nodes[e.a],b=town.nodes[e.b],clearance=(laneWidth(e.width)+laneBorder)/2
    return {a,b,clearance,start:degree[e.a]===1,end:degree[e.b]===1,
      x0:Math.min(a.x,b.x)-clearance,x1:Math.max(a.x,b.x)+clearance,
      y0:Math.min(a.y,b.y)-clearance,y1:Math.max(a.y,b.y)+clearance}
  })
}

// The closest points of two non-crossing segments include an endpoint.
// Check both directions to catch short lanes halfway along a long facade.
function setbacks(rings:Point[][],lanes:ReturnType<typeof laneBounds>,axis:ReturnType<typeof basis>){
  const {c,s}=axis
  let left=0,right=0,back=0,front=0
  function near(p:Point,a:Point,b:Point,r:number,sign:number,start=false,end=false){
    const dx=b.x-a.x,dy=b.y-a.y,x=p.x-a.x,y=p.y-a.y
    const projection=(x*dx+y*dy)/(dx*dx+dy*dy||1)
    // Only cap a dead end. A centreline split into short segments must
    // give the same setback as one unbroken road.
    if((projection<0&&!start)||(projection>1&&!end))return
    const t=Math.min(1,Math.max(0,projection))
    const u=x-t*dx,v=y-t*dy,d2=u*u+v*v
    if(d2>=r*r||d2<.0001)return
    // On very tight alleys retain the building's proportions and any
    // archways over the route. Correct at most a small strip of frontage.
    const d=Math.sqrt(d2),k=sign*Math.min(r-d,1.5)/d
    const du=k*(c*u+s*v),dv=k*(c*v-s*u)
    left=Math.max(left,du);right=Math.max(right,-du)
    back=Math.max(back,dv);front=Math.max(front,-dv)
  }
  for(const ring of rings)for(let i=0;i<ring.length;i++){
    const p=ring[i],q=ring[(i+1)%ring.length]
    const x0=Math.min(p.x,q.x),x1=Math.max(p.x,q.x),y0=Math.min(p.y,q.y),y1=Math.max(p.y,q.y)
    for(const lane of lanes){
      if(x1<lane.x0||x0>lane.x1||y1<lane.y0||y0>lane.y1)continue
      const {a,b,clearance:r}=lane
      near(p,a,b,r,1,lane.start,lane.end);near(q,a,b,r,1,lane.start,lane.end)
      near(a,p,q,r,-1);near(b,p,q,r,-1)
    }
  }
  return {left,right,back,front}
}

// An affine inset in the building's own axes preserves straight walls,
// courtyards and shared seams between adjoining parts of the same building.
// All renderers and the visibility mask use this same cached layout.
export function streetLayout(town:Town):Town{
  const cached=layouts.get(town)
  if(cached)return cached
  const lanes=laneBounds(town),buildings=town.buildings.slice(),buildingInfo=town.buildingInfo?.slice()
  const groups=new Map<number,number[]>()
  town.buildings.forEach((ring,i)=>{
    if(ring.length<3)return
    const key=buildingInfo?.[i]?.group??i
    const group=groups.get(key)??[]
    group.push(i);groups.set(key,group)
  })
  for(const [key,ids] of groups){
    // These models are assembled at surveyed coordinates and include
    // walkable arcades, free-standing arches and lattice supports.
    if(ids.some(i=>siteOf(town,buildingInfo?.[i]??{})))continue
    const ground=ids.filter(i=>!buildingInfo?.[i]?.base).map(i=>town.buildings[i])
    if(!ground.length)continue
    const axis=basis(town.buildings[key]??ground[0]),{c,s}=axis
    let {u0,u1,v0,v1}=axis
    for(const ring of ground)for(const p of ring){
      const u=c*p.x+s*p.y,v=c*p.y-s*p.x
      u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)
    }
    const {left,right,back,front}=setbacks(ground,lanes,axis)
    if(!left&&!right&&!back&&!front)continue
    const w=u1-u0,d=v1-v0
    if(w<.1||d<.1)continue
    const x0=Math.min(w*.1,left),y0=Math.min(d*.1,back)
    const sx=1-(x0+Math.min(w*.1,right))/w,sy=1-(y0+Math.min(d*.1,front))/d
    const x=(u:number)=>u0+x0+(u-u0)*sx,y=(v:number)=>v0+y0+(v-v0)*sy
    const clip=(old:number,next:number)=>Math.abs(old)===town.radius?old:Math.max(-town.radius,Math.min(town.radius,next))
    const move=(p:Point)=>{
      const u=x(c*p.x+s*p.y),v=y(c*p.y-s*p.x)
      return {x:clip(p.x,c*u-s*v),y:clip(p.y,s*u+c*v)}
    }
    for(const i of ids){
      const ring=buildings[i]=town.buildings[i].map(move)
      const info=buildingInfo?.[i]
      if(!buildingInfo||!info)continue
      if(info.holes)buildingInfo[i]={...info,holes:info.holes.map(h=>h.map(move))}
      if(info.survey&&info.group==null){
        // A nearly square roof can change its longest edge after the
        // inset. Keep the original survey orientation and its upper decks.
        axes.set(ring,{c,s,u0:x(u0),u1:x(u1),v0:y(v0),v1:y(v1)})
        const steps=info.survey.steps
        if(steps)buildingInfo[i]={...buildingInfo[i],survey:{...info.survey,
          steps:steps.map(([u,v,w,d,h])=>[x(u),y(v),w*sx,d*sy,h])}}
      }
    }
  }
  // Older saved towns can have tree trunks on the newly widened verge.
  const scenery=town.scenery&&{...town.scenery,trees:town.scenery.trees.filter(p=>!lanes.some(l=>{
    if(p.x<l.x0||p.x>l.x1||p.y<l.y0||p.y>l.y1)return false
    const dx=l.b.x-l.a.x,dy=l.b.y-l.a.y,x=p.x-l.a.x,y=p.y-l.a.y
    const t=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy||1)))
    return (x-t*dx)**2+(y-t*dy)**2<l.clearance**2
  }))}
  const view={...town,buildings,buildingInfo,scenery}
  layouts.set(town,view);layouts.set(view,view)
  return view
}

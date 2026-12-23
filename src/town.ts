import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { Batch, District, Frame } from './town-geometry'
import { tree, shrub } from './town-details'
import { buildings } from './buildings'

const { sin, cos, PI } = Math

function contains(x:number, z:number, ring:Point[]) {
  let odd = false
  for(let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const a=ring[j], b=ring[i]
    if ((a.y>z)!==(b.y>z) && x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x) odd=!odd
  }
  return odd
}

function polygon(f:Frame, ring: Point[], ink:number, y:number) {
  if (ring.length<3) return
  const triangles = T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(p.x,p.y)),[])
  const start = f.batch.position.length/3
  for(const p of ring) f.vertex(p.x,y,p.y,ink)
  for(const [i,j,k] of triangles) f.batch.index.push(start+i,start+j,start+k)
}

// Rounded, layered edges make the whole map look like a toy playset when
// the camera pulls back. Water and park shapes use the actual map contours.
function island(f:Frame, town:Town, radius:number) {
  const ring = (pad:number) => {
    const points: Point[] = []
    for (let i=0; i<4; i++) for (let j=0; j<=9; j++) {
      const a = (i+j/9)*PI/2, size=radius-33
      points.push({x:(i===0||i===3 ? size : -size)+(33+pad)*cos(a),
                   y:(i<2 ? size : -size)+(33+pad)*sin(a)})
    }
    return points
  }
  const rim = ring(0)
  polygon(f,rim,town.buildings.length ? 0xf0e3c7 : 0xb9e3ad,0)
  let last=rim, prev=0
  for (const [size,y,col] of [[2,-2,0x84d773],[2,-7,0x56bc73],[2,-9,0x3d9070],
    [0,-11,0xffecaf],[-1,-18,0xf4ad71],[-2,-21,0xf4d39e],[-2,-26,0xd98a68],[-6,-29,0xad6565]]) {
    const next=ring(size)
    for(let i=0; i<last.length; i++) {
      const j=(i+1)%last.length, a=last[i], b=last[j], c=next[j], d=next[i]
      const l=.87-.19*(b.y-a.y)/Math.hypot(a.x-b.x,a.y-b.y)
      f.quad(col,[a.x,prev,a.y],[b.x,prev,b.y],[c.x,y,c.y],[d.x,y,d.y],l,l*.82)
    }
    prev=y; last=next
  }
  for (const shape of town.parks) polygon(f,shape,0x7fd68c,.02)
  for (const shape of town.plazas??[]) polygon(f,shape,0xdccfb8,.031)
  for (const shape of town.water) {
    polygon(f,shape,0x62d2ef,.045)
    for(let i=0; i<shape.length; i++) {
      const a=shape[i], b=shape[(i+1)%shape.length], dx=b.x-a.x, dz=b.y-a.y
      const len=Math.hypot(dx,dz)
      if (len<.1) continue
      const edge=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,dx/len,dz/len)
      edge.floor(0xcdf6ec,0,.055,0,len+.33,.71)
    }
  }
}

type Route = {a:Point;b:Point;r:number;c:number;s:number;len:number}
function segment(a: Point,b: Point,r: number): Route {
  const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)||.001
  return {a,b,r,c:dx/len,s:dz/len,len}
}

function streets(f:Frame,town:Town) {
  const lines:Route[]=[]
  // Context lines retain the unplayable streets, using the same width units
  // as the playable network. Their lower surface stays behind all routes.
  for(const {a,b,width} of town.context??[]) {
    const line=segment(a,b,Math.max(.44,width/2)),{c,s,r,len}=line
    const g=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
    for(const [pad,y,color] of [[.36,.094,0xd4d2ca],[0,.102,0xa2adba]]) {
      g.floor(color,0,y,0,len,2*(r+pad))
      for(const x of [-len/2,len/2]) g.disk(color,x,y,0,r+pad,r+pad,9)
    }
    lines.push(line)
  }
  const degree=town.nodes.map(()=>0), joints=town.nodes.map(()=>({r:0,rank:0}))
  const pathStyle={y:.196,ink:0xffc285,walk:.45}
  const roadStyle={y:.215,ink:0xeb976f,walk:1.05}
  function layers(r:number,rank:number) {
    const {y,ink,walk}=rank===2?roadStyle:pathStyle
    return [[r+walk+.16,.122,0xc29476],[r+walk,.14,0xfff5d6],[r+.19,.16,0xc97454],[r,y,ink]]
  }
  const edges=town.edges.map(e=>{
    const a=town.nodes[e.a], b=town.nodes[e.b]
    const rank=e.kind==='path'?1:2
    const r=rank===2 ? Math.max(2.4,e.width||5.8)/2 : Math.max(1.6,e.width||2.6)/2
    const line=segment(a,b,r)
    for(const i of [e.a,e.b]){
      degree[i]++
      const joint=joints[i]
      joint.r=Math.max(joint.r,r)
      joint.rank=Math.max(joint.rank,rank)
    }
    lines.push(line)
    return {...line,rank,i:e.a,j:e.b}
  })
  for(const [i,p] of town.nodes.entries()){
    const {r,rank}=joints[i]
    if(!r)continue
    for(const [radius,y,ink] of layers(r,rank)) f.disk(ink,p.x,y,p.y,radius,radius,14)
  }
  for(const {a,b,r,c,s,len,rank,i,j} of edges) {
    const road=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
    for(const [radius,y,ink] of layers(r,rank))road.floor(ink,0,y,0,len,2*radius)
    const left=-len/2+(degree[i]>2?joints[i].r+1.8:1.5)
    const right=len/2-(degree[j]>2?joints[j].r+1.8:1.5)
    if(rank===2){
      for(let x=left+1;x<right;x+=6.6)road.floor(0xffefc8,x,.246,0,2.78,.28)
    }else{
      for(let x=left+.5;x<right;x+=4.85)
        road.disk(0xffefcf,x,.24,0,.29,.29,6)
    }
  }
  return lines
}

function distance(x:number,z:number,line:Route) {
  const a=x-line.a.x,b=z-line.a.y
  const t=Math.max(0,Math.min(line.len,a*line.c+b*line.s))
  return Math.hypot(a-t*line.c,b-t*line.s)-line.r
}

function scenery(world:District,town:Town,lines:Route[]) {
  if(!town.parks.length&&!town.water.length)return
  let seed=78137+Math.floor((town.nodes[0]?.x||0)*231)+town.edges.length
  function rnd(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  // The scatter only decorates mapped park and water polygons. Block out
  // every building and street so that the result stays readable at a glance.
  const occupied:Point[]=[]
  const blocks=town.buildings.filter(r=>r.length>=3).map(r=>{
    const xs=r.map(p=>p.x),ys=r.map(p=>p.y)
    return {l:Math.min(...xs)-3,r:Math.max(...xs)+3,t:Math.min(...ys)-3,b:Math.max(...ys)+3}
  })
  for(const [rings,wet] of [[town.water,true],[town.parks,false]] as const) {
    let count=0
    for(const ring of rings) {
      if(ring.length<3)continue
      const xs=ring.map(p=>p.x),ys=ring.map(p=>p.y)
      const left=Math.min(...xs),top=Math.min(...ys)
      const w=Math.max(...xs)-left,h=Math.max(...ys)-top
      const budget=Math.ceil(w*h/(wet ? 165 : 95))
      for(let i=0;i<budget&&count<700;i++){
        const x=left+rnd()*w,z=top+rnd()*h
        if(!contains(x,z,ring))continue
        if(wet){
          const f=world.at(x,z)
          f.floor(0xaaf0ef,0,.064,0,2.16+rnd()*1.42,.23)
          f.floor(0xaaf0ef,1.4,.064,.71,1.51,.23)
        }else{
          if(town.water.some(p=>contains(x,z,p))||town.plazas?.some(p=>contains(x,z,p)))continue
          if(blocks.some(p=>p.l<x&&x<p.r&&p.t<z&&z<p.b))continue
          if(lines.some(e=>distance(x,z,e)<4.35))continue
          if(occupied.some(p=>(p.x-x)**2+(p.y-z)**2<39))continue
          occupied.push({x,y:z})
          const f=world.at(x,z)
          if(rnd()<.24)shrub(world,f,rnd)
          else tree(world,f,4.01+rnd()*2.55,rnd)
        }
        count++
      }
    }
  }
}

export function makeTownView(town:Town):T.Group {
  const world=new District()
  island(world.ground,town,town.radius+37)
  const lines=streets(world.ground,town)
  buildings(world,town)
  scenery(world,town,lines)
  const model=world.finish()
  // Covered paths (e.g. market arcades) need to remain legible during play.
  // Only draw a trace where closer geometry actually covers the street.
  const trace=new Batch()
  for(const e of town.edges){
    const {a,b,c,s,len}=segment(town.nodes[e.a],town.nodes[e.b],0)
    const g=new Frame(trace,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
    const width=Math.min(e.width||2.4,3.6)
    g.floor(0xffbd75,0,.34,0,len,width)
    g.disk(0xffbd75,-len/2,.34,0,width/2,width/2,8)
    g.disk(0xffbd75,len/2,.34,0,width/2,width/2,8)
    for(let x=-len/2+1.4;x<len/2;x+=4.2)g.floor(0xfffbee,x,.36,0,1.5,.34)
  }
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.78,
    depthFunc:T.GreaterDepth,depthWrite:false,side:T.DoubleSide})
  material.forceSinglePass=true
  const arcade=trace.finish(material)
  arcade.userData.coveredRoute=true;arcade.renderOrder=2
  model.add(arcade)
  return model
}

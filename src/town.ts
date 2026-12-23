import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { Batch, District, Frame } from './town-geometry'
import { buildings } from './buildings'

function polygon(f:Frame, ring:Point[], ink:number, y:number) {
  if (ring.length<3) return
  const points=ring.map(p=>new T.Vector2(p.x,p.y))
  const triangles=T.ShapeUtils.triangulateShape(points,[])
  const start=f.batch.position.length/3
  for(const p of points) f.vertex(p.x,y,p.y,ink)
  for(const [i,j,k] of triangles) f.batch.index.push(start+i,start+j,start+k)
}

function stroke(f:Frame,a:Point,b:Point,width:number,color:number,y:number) {
  const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
  if(len<.001||!width)return
  const g=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,dx/len,dz/len)
  g.floor(color,0,y,0,len,width)
  for(const x of [-len/2,len/2])g.disk(color,x,y,0,width/2,width/2,10)
}

// The tile ends at the map boundary, including the round caps of streets
// cut by that boundary. There is no geometry or invented terrain beyond it.
function trim(batch:Batch,r:number) {
  const p=batch.position
  for(let i=0;i<p.length;i+=3){
    p[i]=Math.max(-r,Math.min(r,p[i]))
    p[i+2]=Math.max(-r,Math.min(r,p[i+2]))
  }
}

export function makeTownView(town:Town):T.Group {
  const world=new District(), ground=world.ground, r=town.radius
  ground.floor(0xede8d9,0,0,0,2*r,2*r)
  for (const shape of town.parks) polygon(ground,shape,0xaad89c,.02)
  for (const shape of town.plazas??[]) polygon(ground,shape,0xf7f1e6,.034)
  for (const shape of town.water) polygon(ground,shape,0x8acee8,.05)
  for (const e of town.context??[])stroke(ground,e.a,e.b,e.width,0xf8f7f2,.10)

  // Paths and streets remain at their map widths. A single continuous
  // amber centre line identifies playable routes even in a crowded square.
  const covered=new Frame(new Batch(),0,0)
  for(const e of town.edges){
    const a=town.nodes[e.a], b=town.nodes[e.b], width=e.width||(e.kind==='path'?2.6:5.8)
    const trace=Math.min(.96,width*.28)
    stroke(ground,a,b,width,0xfffdf8,.15)
    stroke(ground,a,b,trace,0xe99a37,.18)
    stroke(covered,a,b,trace,0xe99a37,.30)
  }
  buildings(world,town)
  for(const batch of [ground.batch,covered.batch,world.shade])trim(batch,r)
  const model=world.finish()
  // During a chase only, keep the trace legible under a covered arcade.
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.76,
    depthFunc:T.GreaterDepth,depthWrite:false,side:T.DoubleSide})
  material.forceSinglePass=true
  const arcade=covered.batch.finish(material)
  arcade.userData.coveredRoute=true
  arcade.renderOrder=2
  model.add(arcade)
  return model
}

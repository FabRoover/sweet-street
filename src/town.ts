import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { Batch, District, Frame } from './town-geometry'
import { prepareOcclusion } from './occlusion'
export { updateOcclusion } from './occlusion'
import { buildings } from './buildings'
import { insideArena } from './arenas'
import { tree, shrub } from './town-details'
import { planting } from './planting'
import { streetLayout } from './streets'
import { at, bankPlan, plazaPlan, roadPlan, squares, waterTest, type Strip } from './paving'
import { drapeTown } from './terrain-mesh'
import { relief } from './relief'
import { hillside, type Face } from './hillside'

function polygon(f:Frame, ring:Point[], ink:number, y:number,holes:Point[][]=[]) {
  if (ring.length<3) return
  const points=ring.map(p=>new T.Vector2(p.x,p.y))
  const inner=holes.map(h=>h.map(p=>new T.Vector2(p.x,p.y)))
  const triangles=T.ShapeUtils.triangulateShape(points,inner)
  const start=f.batch.position.length/3
  for(const layer of [points,...inner])for(const p of layer)f.vertex(p.x,y,p.y,ink)
  for(const [i,j,k] of triangles) f.batch.index.push(start+i,start+j,start+k)
}

function ribbons(ground:Frame,layers:ReturnType<typeof bankPlan>,radius:number,raised=false){
  for(const {level,ink,lines,round} of layers){
    const joints=new Map<Point,{width:number;directions:number[]}>()
    function join(p:Point,width:number,angle:number){
      const prior=joints.get(p)
      if(!prior||prior.width<width)joints.set(p,{width,directions:[angle]})
      else if(prior.width===width)prior.directions.push(angle)
    }
    for(const {a,b,width} of lines){
      const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
      if(!len)continue
      const g=new Frame(ground.batch,(a.x+b.x)/2,(a.y+b.y)/2,dx/len,dz/len)
      // Keep broad diagonal decks aligned with the rails even when they
      // leave the map halfway over a river. Clamp only the cropped end.
      const clipped=Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(b.x),Math.abs(b.y))>radius
      const count=raised||width>20||clipped?Math.ceil(len/2):1
      for(let i=0;i<count;i++)g.floor(ink,len*((i+.5)/count-.5),level,0,len/count,width)
      if(!round)continue
      const angle=Math.atan2(dz,dx)
      join(a,width,angle);join(b,width,angle>0?angle-Math.PI:angle+Math.PI)
    }
    // Only paint the exposed arc between two strips. Through junctions
    // need no extra disk, and a gentle bend needs just one triangle.
    for(const [p,{width,directions}] of joints){
      directions.sort((a,b)=>a-b)
      directions.push(directions[0]+2*Math.PI)
      for(let i=1;i<directions.length;i++){
        const span=directions[i]-directions[i-1]-Math.PI
        if(span<.001)continue
        const start=directions[i-1]+Math.PI*.5,n=Math.ceil(8*span/Math.PI)
        const id=ground.vertex(p.x,level,p.y,ink)
        for(let j=0;j<=n;j++){
          const angle=start+span*j/n
          ground.vertex(p.x+width*.5*Math.cos(angle),level,p.y+width*.5*Math.sin(angle),ink)
          if(j)ground.batch.index.push(id,id+j,id+j+1)
        }
      }
    }
  }
}

function contains(x:number,y:number,ring:Point[]) {
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside
  }
  return inside
}

function balustrades(ground:Frame,decks:Strip[],radius:number){
  // The handrail is deliberately low. The running surface and the
  // players on it use the same terrain as the two bridge approaches.
  for(const {a,b,c,s,len,width} of decks){
    const f=new Frame(ground.batch,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
    const n=Math.max(1,Math.round(len/4))
    for(const side of [1,-1]){
      const v=side*(width*.5+.44)
      for(let j=0;j<n;j++){
        const u=len*((j+.5)/n-.5)
        const x=f.x+c*u-s*v,z=f.z+s*u+c*v
        if(Math.max(Math.abs(x),Math.abs(z))>radius)continue
        f.box(0x477697,u,.97,v,len/n,.32,.53)
        f.box(0xb7f1ef,u,1.14,v,len/n,.1,.43)
        f.box(0x466482,u,.74,v,.78,1.02,.87)
        f.box(0xf6d99e,u,1.32,v,.88,.22,.96)
      }
    }
  }
}

// Decks have their own elevation profile. Paint, stone fascia and both
// rails share it. Never drape the lower crossing or a pier up onto the deck.
function bridges(world:District,town:Town,plan:ReturnType<typeof roadPlan>){
  const raised=new Map<number,ReturnType<typeof bankPlan>>()
  for(const layer of plan.layers){
    layer.lines=layer.lines.filter(line=>{
      if(line.road==null)return true
      let stack=raised.get(line.road)
      if(!stack)raised.set(line.road,stack=[])
      let top=stack[stack.length-1]
      if(!top||top.level!==layer.level||top.ink!==layer.ink)stack.push(top={...layer,lines:[]})
      top.lines.push(line)
      return false
    })
  }
  if(!raised.size)return
  const batch=new Batch(),f=new Frame(batch,0,0),{height,deck}=relief(town)
  for(const [id,layers] of raised){
    const first=batch.position.length
    ribbons(f,layers,town.radius,true)
    for(const p of plan.sections){
      if(p.road!==id)continue
      balustrades(f,[p],town.radius)
      const {a,b,c,s,len,width}=p
      const axis=new Frame(batch,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
      const n=Math.ceil(len/2)
      for(let i=0;i<n;i++){
        const x=len*((i+.5)/n-.5)
        for(const side of [-1,1]){
          const z=side*(width*.5+.27)
          axis.box(0x455777,x,-.38,z,len/n,.97,1.32)
          axis.box(0xd99f6b,x,-.13,z,len/n,.34,1.37)
        }
      }
    }
    // Clamp the footprint before sampling a curved approach.
    const xyz=batch.position,r=town.radius
    for(let j=first;j<xyz.length;j+=3){
      const x=xyz[j]=Math.min(r,Math.max(-r,xyz[j]))
      const z=xyz[j+2]=Math.min(r,Math.max(-r,xyz[j+2]))
      xyz[j+1]+=deck(id,x,z)
    }
  }
  for(const p of plan.sections){
    if(p.road==null)continue
    const {a,b,c,s,len,width}=p
    const shadow=new Frame(world.shade,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
    const id=shadow.vertex(-len/2,.22,-width/2,0x292c5b,1,.14)
    shadow.vertex(len/2,.22,-width/2,0x292c5b,1,.14)
    shadow.vertex(len/2,.22,width*.67,0x292c5b,1,.25)
    shadow.vertex(-len/2,.22,width*.67,0x292c5b,1,.25)
    world.shade.index.push(id,id+1,id+2,id,id+2,id+3)
    // Keep the full width of every lower street open.
    const count=Math.floor(len/25)
    for(let i=0;i<count;i++){
      const {x,y}=at(p,len*(i+.5)/count)
      const h=deck(p.road,x,y),base=height(x,y)
      if(h-base<3||plan.paths.some(q=>{
        if(q.road!=null)return false
        const u=(x-q.a.x)*q.c+(y-q.a.y)*q.s
        const foot=at(q,Math.max(0,Math.min(q.len,u)))
        return Math.hypot(x-foot.x,y-foot.y)<(width+q.width)*.5+1
      }))continue
      const pier=new Frame(batch,x,y,c,s)
      pier.box(0xc69e87,0,(h+base)/2-1.45,0,2.24,h-base+1.1,width*.61)
      pier.box(0xf2d9a5,0,h-1.06,0,3.1,.62,width*.93)
    }
  }
  return batch
}

function addRelief(model:T.Group,batch:Batch|undefined,r:number){
  if(!batch?.index.length)return
  trim(batch.position,r)
  const mesh=batch.finish(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.userData.occluder=mesh.userData.deck=true
  model.add(mesh)
}

function parks(world:District,town:Town,paths:ReturnType<typeof roadPlan>['paths']){
  const measured=planting(town)
  if(measured)for(const {x,y,size,ink,rnd} of measured){
    if(!insideArena(world,x,y))tree(world,world.at(x,y),size,rnd,ink)
  }
  if(!town.water.length&&(measured||!town.parks.length))return
  const wet=waterTest(town)
  const monuments=town.landmarks?.filter(l=>l.kind==='monument'||l.kind==='tower')??[]
  const r=town.radius
  // Sample cells tied to map coordinates, rather than to the order of the
  // tile polygons. A repeated request keeps its trees in the same places.
  const gx=town.grid?town.grid.x*town.grid.width:0
  const gy=town.grid?town.grid.y*town.grid.width:0
  const step=Math.max(10,r/26)
  let count=0
  for(let i=Math.floor((gx-r)/step);i*step<gx+r;i++){
    for(let j=Math.floor((gy-r)/step);j*step<gy+r;j++){
      let seed=Math.imul(i,19412339)^Math.imul(j,83492791)
      const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
      const x=(i+.15+.7*rnd())*step-gx, z=(j+.15+.7*rnd())*step-gy
      if(Math.max(Math.abs(x),Math.abs(z))>r-5)continue
      if(wet({x,y:z})){
        world.ground.floor(0xabf5ef,x,.067,z,2.2+rnd()*1.7,.31)
        world.ground.floor(0xabf5ef,x+1.24,.067,z+.94,1.56,.31)
        continue
      }
      if(measured||!town.parks.some(p=>contains(x,z,p))||insideArena(world,x,z))continue
      if(monuments.some(m=>Math.hypot(m.x-x,m.y-z)<13))continue
      if(paths.some(p=>{
        const u=x-p.a.x,v=z-p.a.y,t=Math.min(p.len,Math.max(0,u*p.c+v*p.s))
        return (u-p.c*t)**2+(v-p.s*t)**2<(p.width*.5+3.5)**2
      }))continue
      if(town.buildings.some(b=>contains(x,z,b)))continue
      if(rnd()<.34||count>420){
        const f=world.ground
        f.disk(0x54c083,x,.064,z,1.35,.7,7)
        f.disk(0xfffcd6,x+.67,.068,z+.45,.45,.45,6)
        f.disk(0xffdc69,x-.75,.068,z-.21,.38,.38,6)
        continue
      }
      count++
      const f=world.at(x,z)
      if(rnd()<.23)shrub(world,f,rnd)
      else tree(world,f,5.27+2.28*rnd(),rnd)
    }
  }
}

// The tile ends at the map boundary, including the round caps of streets
// cut by that boundary. There is no geometry or invented terrain beyond it.
function trim(p:number[]|Float32Array,r:number) {
  for(let i=0;i<p.length;i+=3){
    p[i]=Math.max(-r,Math.min(r,p[i]))
    p[i+2]=Math.max(-r,Math.min(r,p[i+2]))
  }
}

export function makeTownView(town:Town):T.Group {
  town=streetLayout(town)
  const world=new District(), ground=world.ground, r=town.radius
  const aerial=town.scenery
  ground.floor(aerial?.sources.some(s=>s==='sentinel'||s==='ign'||s==='usgs')?0xead9bf:0xbad9ad,0,0,0,2*r,2*r)
  for (const shape of squares(town)) polygon(ground,shape,0xefdace,.02)
  ribbons(ground,plazaPlan(town),r)
  // A broad pedestrian area can encompass whole gardens and lawns.
  const photo=aerial?.sources.some(s=>s==='ign'||s==='usgs')
  for(const shape of town.parks)polygon(ground,shape,photo?0xe5daae:0x94dc89,.032)
  for(const [shape,...holes] of aerial?.lawns??[])polygon(ground,shape,0x76da87,.037,holes)
  for(const [shape,...holes] of aerial?.groves??[])polygon(ground,shape,0x61c486,.042,holes)
  town.water.forEach((ring,i)=>polygon(ground,ring,0x5ccbdf,.05,town.waterHoles?.[i]))
  ribbons(ground,bankPlan(town),r)
  const plan=roadPlan(town),{paths,layers,sections}=plan
  const deck=bridges(world,town,plan)
  ribbons(ground,layers,r)
  balustrades(ground,sections.filter(p=>p.road==null),r)
  buildings(world,plan.slabs.size?{...town,buildings:town.buildings.map((ring,i)=>plan.slabs.has(i)?[]:ring)}:town)
  parks(world,town,paths)
  for(const batch of [ground.batch,world.shade])trim(batch.position,r)
  const model=world.finish()
  for(const mesh of model.children)if(mesh instanceof T.Mesh&&mesh.userData.building){
    trim(mesh.geometry.attributes.position.array,r)
  }
  drapeTown(model,town)
  const banks=new Batch(),terrain=new Frame(banks,0,0)
  hillside(town,paths,({ink,points:[a,b,c,d],light,top}:Face)=>terrain.quad(ink,a,b,c,d,light,top))
  addRelief(model,banks,r)
  addRelief(model,deck,r)
  prepareOcclusion(model,town)
  return model
}

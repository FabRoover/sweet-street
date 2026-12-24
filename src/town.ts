import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { District, Frame } from './town-geometry'
import { prepareOcclusion } from './occlusion'
export { updateOcclusion } from './occlusion'
import { buildings } from './buildings'
import { tree, shrub } from './town-details'
import { planting } from './planting'
import { laneBorder, laneWidth, streetLayout } from './streets'

function polygon(f:Frame, ring:Point[], ink:number, y:number,holes:Point[][]=[]) {
  if (ring.length<3) return
  const points=ring.map(p=>new T.Vector2(p.x,p.y))
  const inner=holes.map(h=>h.map(p=>new T.Vector2(p.x,p.y)))
  const triangles=T.ShapeUtils.triangulateShape(points,inner)
  const start=f.batch.position.length/3
  for(const layer of [points,...inner])for(const p of layer)f.vertex(p.x,y,p.y,ink)
  for(const [i,j,k] of triangles) f.batch.index.push(start+i,start+j,start+k)
}

function lanes(ground:Frame,town:Town) {
  const joints=new Float32Array(town.nodes.length)
  const paths=town.edges.map(e=>{
    const a=town.nodes[e.a],b=town.nodes[e.b],dx=b.x-a.x,dz=b.y-a.y
    const len=Math.hypot(dx,dz)||.001
    const width=laneWidth(e.width)
    joints[e.a]=Math.max(joints[e.a],width)
    joints[e.b]=Math.max(joints[e.b],width)
    return {a,b,len,width,c:dx/len,s:dz/len}
  })
  // One rounded join per junction. All carriageways share the same top
  // surface so there are no seams or crossbars on short connecting edges.
  function layer(color:number,y:number,pad:number){
    for(const {a,b,len,width,c,s} of paths){
      const g=new Frame(ground.batch,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
      g.floor(color,0,y,0,len,width+pad)
    }
    for(const [i,p] of town.nodes.entries()){
      if(joints[i])ground.disk(color,p.x,y,p.y,(joints[i]+pad)*.5)
    }
  }
  layer(0xfff4c8,.105,laneBorder)
  layer(0xdf773c,.135,.85)
  layer(0xffc14f,.16,0)
  return paths
}

function contains(x:number,y:number,ring:Point[]) {
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i],b=ring[j]
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside
  }
  return inside
}

function parks(world:District,town:Town,paths:ReturnType<typeof lanes>){
  const measured=planting(town)
  if(measured)for(const {x,y,size,ink,rnd} of measured)tree(world,world.at(x,y),size,rnd,ink)
  if(!town.water.length&&(measured||!town.parks.length))return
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
      if(town.water.some(p=>contains(x,z,p))){
        world.ground.floor(0xabf5ef,x,.067,z,2.2+rnd()*1.7,.31)
        world.ground.floor(0xabf5ef,x+1.24,.067,z+.94,1.56,.31)
        continue
      }
      if(measured||!town.parks.some(p=>contains(x,z,p)))continue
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
  ground.floor(aerial?.sources.some(s=>s!=='ea')?0xead9bf:0xbad9ad,0,0,0,2*r,2*r)
  for (const shape of town.plazas??[]) polygon(ground,shape,0xedd6ae,.02)
  // A broad pedestrian area can encompass whole gardens and lawns.
  const photo=aerial?.sources.some(s=>s==='ign'||s==='usgs')
  for(const shape of town.parks)polygon(ground,shape,photo?0xe5daae:0x94dc89,.032)
  for(const [shape,...holes] of aerial?.lawns??[])polygon(ground,shape,0x76da87,.037,holes)
  for(const [shape,...holes] of aerial?.groves??[])polygon(ground,shape,0x61c486,.042,holes)
  for (const shape of town.water) polygon(ground,shape,0x5ccbdf,.05)
  const paths=lanes(ground,town)
  parks(world,town,paths)
  buildings(world,town)
  for(const batch of [ground.batch,world.shade])trim(batch.position,r)
  const model=world.finish()
  for(const mesh of model.children)if(mesh instanceof T.Mesh&&mesh.userData.building){
    trim(mesh.geometry.attributes.position.array,r)
  }
  prepareOcclusion(model)
  return model
}

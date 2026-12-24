import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const result=await build({stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
  export {arenas,insideArena} from './arenas'
  export {District} from './town-geometry'
`},bundle:true,write:false,format:'esm',platform:'node'})
const {arenas,insideArena,District}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const ring=(r,start=0,count=48)=>Array.from({length:count},(_,i)=>{
  const t=(i+start)*Math.PI/24
  return {x:r*Math.cos(t),y:r*.85*Math.sin(t)}
})
const historic=()=>({
  radius:180,landmarks:[{x:-3,y:5,kind:'attraction',name:'Unspecified'}],
  buildings:[ring(55),ring(78),ring(68)],
  buildingInfo:[{height:11,holes:[ring(31)]},{height:35,holes:[ring(68)]},{height:22,holes:[ring(55)]}]
})
function draw(t,exclude=[]){
  const world=new District()
  const ids=arenas(world,t,new Set(exclude))
  const mesh=world.finish().children.filter(m=>m.userData.building)
  assert.equal(mesh.length,ids.size?1:0)
  if(mesh.length){
    const [{geometry, userData}]=mesh
    const p=geometry.attributes.position
    assert.ok(userData.occluder)
    assert.ok(geometry.index.array.every(i=>i<p.count))
    assert.ok(p.array.every(Number.isFinite))
    for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))>23,'keep the central void')
    geometry.computeBoundingBox()
    assert.equal(geometry.boundingBox.max.y,Math.max(...t.buildingInfo.map(b=>b.height)))
  }
  return [...ids].sort()
}
test('an attraction with outward-rising concentric tiers forms a single open arcade',()=>{
  const t=historic(),snapshot=structuredClone(t)
  assert.deepEqual(draw(t),[0,1,2])
  assert.deepEqual(t,snapshot)
})
test('a mapped stadium can consist of separate stands with no courtyard tags',()=>{
  const t={radius:200,landmarks:[{x:1,y:2,kind:'stadium'},{x:2,y:1,kind:'stadium'}],
    buildings:[0,12,24,36].map(start=>[...ring(110,start,13),...ring(62,start,13).reverse()]),
    buildingInfo:Array.from({length:4},()=>({height:30}))}
  assert.deepEqual(draw(t),[0,1,2,3])
  const world=new District()
  t.parks=[[{x:-58,y:-39},{x:58,y:-39},{x:58,y:39},{x:-58,y:39}]]
  arenas(world,t,new Set())
  assert.ok(insideArena(world,0,0))
  assert.ok(!insideArena(world,120,0))
  assert.ok(world.ground.batch.index.length>300)
  assert.ok(world.ground.batch.position.every((value,i)=>i%3!==1||value<.096))
  assert.deepEqual(draw(t,[1]),[])
  t.landmarks[0].kind=t.landmarks[1].kind='attraction'
  assert.deepEqual(draw(t),[])
})
test('a courtyard, clipped rings or an unrelated address do not become an amphitheatre',()=>{
  const t=historic()
  assert.deepEqual(draw(t,[0,1,2]),[])
  assert.deepEqual(draw({...t,radius:45}),[])
  assert.deepEqual(draw({...t,landmarks:[{x:0,y:0,kind:'office'}]}),[])
  assert.deepEqual(draw({...t,buildings:t.buildings.slice(0,1)}),[])
  t.buildingInfo.forEach(b=>b.height=20)
  assert.deepEqual(draw(t),[])
})

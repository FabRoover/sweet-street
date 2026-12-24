import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {readFileSync} from 'node:fs'

const {outputFiles}=await build({
  stdin:{contents:`
    export {architecture,landmarkHeight,roofHeight} from './src/architecture'
    export {District,Frame} from './src/town-geometry'
    export {frontages} from './src/frontage'
    export {pantheonPlan} from './src/pantheon'
    export {buildings} from './src/buildings'`,
    resolveDir:fileURLToPath(new URL('..',import.meta.url))},
  bundle:true,write:false,format:'esm',platform:'node',
})
const {architecture,landmarkHeight,roofHeight,District,Frame,frontages,buildings,pantheonPlan}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const ring=[{x:-14,y:-8},{x:14,y:-8},{x:14,y:8},{x:-14,y:8}]
const block=info=>({radius:220,buildings:[ring],buildingInfo:[info],nodes:[],edges:[]})
function geometry(town){
  const world=new District()
  buildings(world,town)
  const mesh=world.finish().children.filter(m=>m.userData.building)
  let high=0
  for(const {geometry:g} of mesh){
    const a=g.attributes.position
    assert.ok(a.array.every(Number.isFinite)&&g.attributes.color.array.every(Number.isFinite))
    assert.ok(g.index.array.every(i=>i<a.count))
    g.computeBoundingBox()
    high=Math.max(high,g.boundingBox.max.y)
  }
  assert.ok(high>0)
  return high
}

test('preserve measured heights, raised decks and multipart bases above 25 metres',()=>{
  const tower=block({base:115,height:276})
  const profile=architecture(tower,0)
  assert.equal(profile.base,115)
  assert.equal(profile.top,276)
  const steps=[[0,0,4,5,76]]
  const surveyed=block({height:5,survey:{height:68,steps}})
  assert.equal(architecture(surveyed,0).top,68)
  assert.deepEqual(architecture(surveyed,0).steps,steps)
  assert.equal(architecture(block({height:1200}),0).top,900)
})
test('Paris mansards stay within the recorded ridge and respect explicit roof data',()=>{
  const town=info=>({...block({height:22.5,...info}),grid:{x:8298,y:5635,width:1609}})
  const p=architecture(town({survey:{height:21}}),0)
  assert.equal(p.form,'mansard')
  assert.equal(roofHeight(p,{x:0,y:0}),21)
  assert.equal(roofHeight(p,{x:0,y:8}),p.eave)
  assert.equal(architecture(town({roofShape:'flat'}),0).form,'flat')
  assert.equal(architecture(town({survey:{height:21,steps:[[0,0,5,6,24]]}}),0).form,'flat')
  assert.equal(architecture(town({group:0}),0).form,'flat')
  const hotel=town({kind:'hotel',holes:[ring.map(({x,y})=>({x:x/3,y:y/3}))]})
  assert.equal(architecture(hotel,0).perimeter,true)
  assert.equal(geometry(hotel),22.5)
  for(const roofShape of ['mansard','skillion','gambrel','gabled','hipped','dome'])
    assert.ok(geometry(town({roofShape}))>=22)
})
test('a shop only puts its awning on the street side',()=>{
  const town=block({kind:'retail',height:13})
  town.nodes=[{x:-15,y:15},{x:15,y:15}]
  town.edges=[{a:0,b:1,width:5}]
  const profile=architecture(town,0),front=frontages(town),wall=new Frame(new District().ground.batch,0,8)
  assert.equal(front(wall,24,profile,'retail'),'shop')
  assert.equal(front(wall.shift(0,-16,Math.PI),24,profile,'retail'),undefined)
  geometry(town)
})
test('the Eiffel Tower and Sydney shells reach full height only on their mapped supports',()=>{
  const site=(name,grid,footprint)=>{
    const town=block({name,landmark:0,height:5})
    return {...town,grid,landmarks:[{name,x:0,y:0,building:0,footprint}]}
  }
  const paris=site('Tour Eiffel',{x:8296.4,y:5636.4,width:1609},ring)
  assert.equal(geometry(paris),330)
  const grid={x:15073.96825,y:9831.27561,width:2031}
  const platform=[[-57,-70],[-38,-85],[42,-85],[57,-65],[57,62],[42,85],[-39,85],[-57,67]]
    .map(([x,y])=>({x:x*.97-y*.24,y:x*.24+y*.97}))
  const sydney=site('Sydney Opera House',grid,platform)
  assert.equal(landmarkHeight(sydney,sydney.landmarks[0]),67)
  assert.equal(geometry(sydney),67)
  const cropped={...sydney,radius:20}
  assert.ok(geometry(cropped)<7)
  assert.equal(landmarkHeight(cropped,cropped.landmarks[0]),5)
  assert.equal(architecture({...sydney,grid:paris.grid},0).site,'')
})
function rome(offset=0){
  const grid={x:8759.83446-offset/1820,y:6088.22752,width:1820}
  const name='Pantheon',landmarks=[{name,x:offset,y:-6.6,building:1}]
  return {...block({}),grid,landmarks,buildings:[ring,ring,ring],
    buildingInfo:[{group:1,height:15},{name,landmark:0,height:29},{landmark:0,height:44}]}
}
test('Rome replaces the multipart drum once even when the pin is a street away',()=>{
  for(const offset of [0,140]){
    const town=rome(offset),plan=pantheonPlan(town)
    assert.deepEqual([...plan.parts].sort(),[0,1,2])
    assert.ok(Math.abs(plan.x-offset)<.01)
    const world=new District()
    buildings(world,town)
    const meshes=world.finish().children.filter(m=>m.userData.building)
    assert.equal(meshes.length,1)
    assert.equal(meshes[0].userData.foundations.length,1)
    const p=meshes[0].geometry.attributes.position
    let lip=0
    for(let i=0;i<p.count;i++){
      if(p.getY(i)<40)continue
      const r=Math.hypot(p.getX(i)-offset,p.getZ(i))
      assert.ok(r>4.4,'oculus must remain open')
      if(r<4.5&&p.getY(i)>44)lip++
    }
    assert.ok(lip>=40)
    assert.ok(Math.abs(geometry(town)-44.45)<.01)
  }
})
test('a cropped Pantheon or another building of the same name keeps its own geometry',()=>{
  const elsewhere=rome()
  elsewhere.grid.x=8296.4
  const hotel=rome()
  hotel.landmarks[0].name='Best Suites Pantheon'
  for(const town of [rome(201),elsewhere,hotel,{...rome(),grid:undefined}]){
    assert.equal(pantheonPlan(town),undefined)
    assert.equal(geometry(town),44)
  }
})
test('the London portico and galleries follow the actual theatre parts',()=>{
  const town=JSON.parse(readFileSync(new URL('../server/maps-example.json',import.meta.url),'utf8'))
  const parts=town.buildingInfo.map((_,i)=>architecture(town,i)).filter(p=>p.site==='drury')
  assert.ok(parts.some(p=>p.style==='portico'))
  assert.ok(parts.some(p=>p.form==='gabled'))
  geometry(town)
})

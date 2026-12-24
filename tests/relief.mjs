import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const result=await build({stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
  export * from './relief'
  export {drapeTown} from './terrain-mesh'
  export {prepareOcclusion,updateOcclusion} from './occlusion'
  export {District} from './town-geometry'
`},bundle:true,platform:'node',write:false,format:'esm'})
const {relief,level,pickGround,groundPoint,drapeTown,District,prepareOcclusion,updateOcclusion}=
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

const hill={radius:80,scenery:{terrain:{size:3,heights:[-21,4,14,5,0,8,21,19,-2]}}}

test('elevated points invert exactly when panning and tapping even at abrupt slopes',()=>{
  const cliff={radius:95,scenery:{terrain:{size:3,heights:[-900,-600,10,-400,0,600,15,800,1500]}}}
  for(const town of [hill,cliff,{radius:80}]){
    const {height}=relief(town)
    const origin={x:-42,y:14},start=groundPoint(origin,height)
    for(let y=-town.radius;y<=town.radius;y+=5)for(let x=-town.radius;x<=town.radius;x+=5){
      const q=groundPoint({x,y},height)
      const p=pickGround(q.x-start.x,q.y-start.y,origin,height)
      assert.ok(Math.hypot(p.x-x,p.y-y)<.003)
    }
  }
  assert.equal(relief({radius:80}).height,level)
  assert.equal(relief({radius:80,scenery:{terrain:{size:2,heights:[0,0,0,NaN]}}}).height,level)
})

test('a long road and its paint stay above the ground across grid cells',()=>{
  const world=new District()
  for(const y of [0,.12,.15])world.ground.floor(0xffbb44,0,y,0,160,160)
  const model=world.finish(),{height}=relief(hill)
  drapeTown(model,hill)
  const {attributes:{position:p},index}=model.children[0].geometry
  assert.ok(index.count>18)
  let area=0
  for(let i=0;i<index.count;i+=3){
    const [a,b,c]=[0,1,2].map(k=>{
      const j=index.getX(i+k)
      return {x:p.getX(j),y:p.getY(j),z:p.getZ(j)}
    })
    area+=Math.abs((a.x-b.x)*(a.z-c.z)-(a.z-b.z)*(a.x-c.x))/2
    const offset=(a.y+b.y+c.y)/3-height((a.x+b.x+c.x)/3,(a.z+b.z+c.z)/3)
    assert.ok([0,.12,.15].some(v=>Math.abs(v-offset)<.0001))
  }
  assert.ok(Math.abs(area-160*160*3)<.01)
})

test('hills move the building foundation and the visibility windows together',()=>{
  const world=new District(),{height}=relief(hill)
  world.anchor([{x:0,y:0}])
  world.building(0,0).box(0xffee77,0,165,0,20,330,15)
  const model=world.finish()
  drapeTown(model,hill)
  prepareOcclusion(model,hill)
  const origin={x:-5,y:3},other={x:31,y:11}
  updateOcclusion(model,[origin,other],5,other,[{...other,hidden:false}],[],1,.23)
  const wall=model.children.find(m=>m.userData.building)
  const {feet,stretch}=wall.material.uniforms
  assert.equal(stretch.value,.23)
  assert.equal(feet.value[1].y,height(other.x,other.y))
  assert.deepEqual(feet.value[1],feet.value[4])
  assert.equal(wall.children[0].visible,true)
  const {position,rise}=wall.geometry.attributes
  for(let i=0;i<position.count;i++){
    const h=rise.getX(i)
    const expected=h===0?height(position.getX(i),position.getZ(i)):330
    assert.ok(Math.abs(position.getY(i)-expected)<.0001)
  }
  updateOcclusion(model,[],5)
  assert.equal(wall.children[0].visible,false)
  assert.equal(stretch.value,1)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {toScreen} from '../build/shared/play.js'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {Group, Mesh, BoxGeometry} from 'three'
    export * from './occlusion'
    export * from './pickups'
  `},bundle:true,write:false,format:'esm',platform:'node',
})
const {Group,Mesh,BoxGeometry,prepareOcclusion,updateOcclusion,pickupWindow,pickupLayout,tappedPickup}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const prize={x:0,y:0,kind:'vacuum',hidden:false}
const frame={time:8,powers:[prize]}
const pin={x:192,y:355}
const layout=(p=pin,hud=[])=>pickupLayout(frame,()=>p,4,390,844,hud,true)[0]

test('six soft openings follow only visible pickups without moving the badges',()=>{
  const group=new Group(),wall=new Mesh(new BoxGeometry(16,330,15))
  wall.userData.occluder=true
  group.add(wall)
  prepareOcclusion(group)
  const camera={x:105,y:-61}
  const powers=Array.from({length:6},(_,i)=>({...prize,x:i*5}))
  updateOcclusion(group,[camera],4,undefined,powers)
  const uniforms=wall.material.uniforms
  assert.equal(uniforms.prizeCount.value,6)
  assert.equal(wall.children[0].visible,true)
  assert.equal(wall.children[0].material.uniforms.prizeCount,uniforms.prizeCount)
  const {lift,radius}=pickupWindow(4)
  const origin=toScreen(camera.x,camera.y)
  for(const [i,p] of powers.entries()){
    const goal=toScreen(p.x,p.y)
    const window=uniforms.prizes.value[i]
    assert.equal(window.x,goal.x-origin.x)
    assert.ok(Math.abs(window.y-(origin.y-goal.y+lift/4))<1e-6)
  }
  assert.ok(Math.abs(24*4/uniforms.prizeRatio.value-radius)<1e-6)
  assert.ok(lift<radius)
  updateOcclusion(group,[camera],4,undefined,powers.map(p=>({...p,hidden:true})))
  assert.equal(uniforms.prizeCount.value,0)
  assert.equal(wall.children[0].visible,false)
  updateOcclusion(group,[],4,undefined,powers)
  assert.equal(uniforms.prizeCount.value,0)
})
test('an icon stays over its street and taps select only the original visible pickup',()=>{
  const icon=layout()
  assert.equal(icon.leader,false)
  assert.equal(icon.x,pin.x)
  assert.ok(Math.abs(icon.y+icon.h-pin.y)<4)
  assert.equal(tappedPickup([icon],frame,icon),prize)
  assert.equal(tappedPickup([icon],frame,pin),prize)
  for(const change of [{hidden:true},{x:1},{kind:'giant'}]){
    assert.equal(tappedPickup([icon],{powers:[{...prize,...change}]},icon),undefined)
  }
})
test('near a screen edge the badge clears the scoreboard without moving its pin',()=>{
  const at={x:12,y:79}
  const icon=layout(at,[{x:195,y:35,w:195,h:35}])
  assert.deepEqual(icon.pin,at)
  assert.ok(icon.x>=icon.w&&icon.y-icon.h>=70)
  assert.equal(tappedPickup([icon],frame,icon),prize)
})

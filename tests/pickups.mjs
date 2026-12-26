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
    export * from './actor-windows'
    export {makeFigure,walkingSnack} from './figures'
  `},bundle:true,write:false,format:'esm',platform:'node',
})
const {Group,Mesh,BoxGeometry,prepareOcclusion,updateOcclusion,pickupWindow,pickupLayout,tappedPickup,actorWindows,makeFigure,walkingSnack}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const prize={x:0,y:0,kind:'vacuum',hidden:false}
const frame={time:8,powers:[prize]}
const pin={x:192,y:355}
const layout=(p=pin,hud=[])=>pickupLayout(frame,()=>p,4,390,844,hud,true)[0]

test('slow produce keeps its stride across repeated and uneven room updates',()=>{
  for(const kind of ['apple','berry','carrot','broccoli']){
    const figure=makeFigure(kind)
    let previous
    for(let i=0;i<120;i++){
      // A 120 Hz display reuses each server position for several frames.
      const tick=Math.floor((i+(i%2))/6)
      const walking=walkingSnack({x:tick*.13,y:7},{time:3+tick*.05})
      assert.equal(walking,true)
      figure.animate(3+i/120,Number(walking))
      const height=figure.group.children[0].position.y
      if(previous!==undefined)assert.ok(Math.abs(height-previous)<.01,kind+' jumped between frames')
      previous=height
    }
  }
})

test('produce waits for GO and only picnic food stands still during a picnic',()=>{
  const p={x:8,y:21,road:4}, picnic={time:8,trip:{kind:'picnic',trail:[{...p}]}}
  assert.equal(walkingSnack(p,{time:-1}),false)
  assert.equal(walkingSnack(p,picnic),false)
  assert.equal(walkingSnack({...p,x:8.01},picnic),true)
  assert.equal(walkingSnack({...p,road:7},picnic),true)
  assert.equal(walkingSnack(p,{time:12}),true)
})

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

test('a busy intersection never places a pickup label over a protected boss or runner',()=>{
  const boss={x:pin.x,y:pin.y-15,w:47,h:55}
  const icon=layout(pin,[boss])
  assert.ok(icon)
  assert.ok(Math.abs(icon.x-boss.x)>=boss.w+icon.w||Math.abs(icon.y-boss.y)>=boss.h+icon.h)
  assert.equal(tappedPickup([icon],frame,icon),prize)
  assert.equal(layout(pin,[{x:195,y:422,w:195,h:422}]),undefined)
})

test('moving openings follow interpolated faces, skip hidden pieces and cull outside the viewport',()=>{
  const apple={x:0,y:0,kind:'apple',hidden:false}
  const candy={...apple,kind:'candy'}
  const pieces=[apple,{...apple,hidden:true},{...candy,enemy:'mini'},{...candy,enemy:'mallow'},candy]
  const smoothed=[{x:31,y:20},{x:55,y:20},{x:92,y:20},{x:161,y:20},{x:-120,y:20}]
  const project=p=>({x:p.x,y:p.y+76})
  const frames=actorWindows(pieces,project,4,390,844,i=>smoothed[i])
  assert.deepEqual(frames.map(p=>p.x),[31,92,161])
  assert.ok(frames.every(p=>p.y<project(p.at).y&&p.y+p.radius>project(p.at).y))
  assert.ok(frames[1].radius<frames[0].radius&&frames[2].radius>frames[0].radius)
  const fallback=actorWindows([{...apple,x:42}],project,4,390,844)
  assert.equal(fallback[0].x,42)
  assert.equal(fallback[0].radius,frames[0].radius)
})

test('Fruit Frenzy can reveal all six sweets and 32 snacks alongside six powers, then close them',()=>{
  const group=new Group(),wall=new Mesh(new BoxGeometry(16,330,15))
  wall.userData.occluder=true
  group.add(wall)
  prepareOcclusion(group)
  const crowd=Array.from({length:38},(_,i)=>({kind:i<6?'choco':'berry',hidden:false,x:i,y:0}))
  const actors=actorWindows(crowd,p=>({x:130+p.x,y:230}),4,390,844)
  const camera={x:190,y:165}
  updateOcclusion(group,[camera],4,undefined,Array(6).fill(prize),actors)
  const uniforms=wall.material.uniforms
  assert.equal(uniforms.actorCount.value,38)
  assert.equal(uniforms.prizeCount.value,6)
  assert.equal(wall.children[0].visible,true)
  assert.equal(wall.children[0].material.uniforms.actors.value,uniforms.actors.value)
  updateOcclusion(group,[camera],4)
  assert.equal(uniforms.actorCount.value,0)
  assert.equal(wall.children[0].visible,false)
})

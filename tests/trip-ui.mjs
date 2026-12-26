import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({stdin:{
  resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {Group} from 'three'
    export {TripProps} from './trip-props'
    export {BossStage} from './boss-stage'
    export {tripLabel} from './trip-view'
    export {streetBand,tripSpot,tapTrip} from './trip-layout'
    export {hazardWindows} from './actor-windows'
    export {Roads} from '../shared/roads'
    export {crownCue} from '../shared/cues'
  `},bundle:true,platform:'node',format:'esm',write:false})
const {Group,TripProps,BossStage,tripLabel,streetBand,tripSpot,tapTrip,hazardWindows,Roads,crownCue}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('the gold zone stops at its road distance and never spills onto a disconnected bridge',()=>{
  const roads=new Roads({nodes:[{x:-60,y:0},{x:10,y:0},{x:10,y:40},{x:0,y:-50},{x:0,y:50}],
    edges:[{a:0,b:1},{a:1,b:2},{a:3,b:4,bridge:true}]})
  const paths=streetBand(roads,{x:0,y:0},23)
  assert.equal(paths.length,2)
  assert.ok(Math.abs(paths[0][0].x+23)<1e-6)
  assert.ok(Math.abs(paths[1].at(-1).y-13)<1e-6)
  assert.ok(paths.flat().every(p=>p.road===undefined))
  const raised=streetBand(roads,{x:0,y:0,road:2},35)
  assert.equal(raised.length,1)
  assert.ok(raised.flat().every(p=>p.road===2))
})

test('off-screen targets clear the scoreboard, route map, player and thumb regions',()=>{
  for(const [w,h] of [[320,568],[390,844],[640,320],[852,920]]){
    const me={x:w*.5,y:h*.53}
    const used=[{x:w*.5,y:38,w:w*.5,h:38},{x:57,y:137,w:47,h:47},
      {...me,w:29,h:58},{x:w-60,y:h-118,w:54,h:106}]
    for(const at of [{x:-300,y:-140},{x:2*w,y:h*.5},{x:w*.5,y:h*2},{x:40,y:h-24}]){
      const q=tripSpot(at,me,w,h,used,71)
      assert.ok(q)
      assert.ok(q.x>=q.w&&q.x<=w-q.w&&q.y>=q.h&&q.y<=h-q.h)
      assert.ok(q.x-q.w>=w*.42||q.y+q.h<=h*.68)
      assert.ok(!used.some(b=>Math.abs(q.x-b.x)<q.w+b.w&&Math.abs(q.y-b.y)<q.h+b.h))
    }
  }
})

test('sign and mini-map taps preserve the bridge id and cannot claim expired or changed trips',()=>{
  const trip={kind:'chest',starts:13,ends:23,x:74,y:302,road:17}
  const f={time:18,trip},marker={...trip,x:180,y:382,w:71,h:22}
  const project=p=>p
  assert.equal(tapTrip(f,marker,marker,project,false,3),trip)
  assert.equal(tapTrip(f,trip,undefined,project,true,3),trip)
  assert.equal(tapTrip({...f,time:23},marker,marker,project,false,3),undefined)
  assert.equal(tapTrip(f,marker,{...marker,starts:2},project,false,3),undefined)
  const food={x:90,y:160,road:3}
  assert.equal(tapTrip({...f,trip:{...trip,kind:'picnic',trail:[food]}},food,marker,project,false,3),food)
  const escape={...trip,kind:'infestation',danger:{x:25,y:99}}
  const elevated=(p,h=0)=>({x:p.x,y:p.y-7*h})
  assert.equal(tapTrip({...f,trip:escape},elevated(escape,4),undefined,elevated,false,7),escape)
})

test('landmark rewards, bonus time and the extended jump countdown match each frame',()=>{
  const place={kind:'landmark',name:'Royal Opera House'}
  assert.deepEqual(tripLabel(place,{flock:{}}),[place.name,'+2 pts'])
  assert.equal(tripLabel(place,{})[1],'+2s')
  assert.equal(tripLabel(place,{team:{lives:3,max:4}})[1],'Heal +2')
  assert.equal(tripLabel(place,{team:{lives:4,max:4}})[1],'Speed')
  assert.equal(tripLabel({kind:'zone',active:true},{})[1],'Scoring ×2')
  const cue={time:24,jump:6,holder:0}
  assert.equal(crownCue(cue,0).warning,false)
  assert.equal(crownCue({...cue,jumpWarning:7},0).warning,true)
})

test('3D reward props sit on the right street, get scenery cutouts and reuse geometry',()=>{
  const world=new Group(),props=new TripProps(world)
  const trip={kind:'chest',x:10,y:4,road:3,starts:0,ends:10}
  const ground=(x,y,id)=>id*10
  props.draw(trip,ground,1)
  const prize=world.children[0],lid=prize.children[1],angle=lid.rotation.x
  assert.ok(prize.visible&&prize.position.y>30)
  props.draw(trip,ground,2)
  assert.notEqual(lid.rotation.x,angle)
  const pin={...trip,kind:'landmark'}
  props.draw(pin,ground,3)
  assert.ok(!prize.visible&&world.children[1].visible)
  for(const goal of [trip,pin]){
    const [win]=hazardWindows({trip:goal},(p,h=0)=>({x:p.x,y:p.y-h}),4)
    assert.equal(win.at,goal)
    assert.ok(win.radius>=30&&win.lift>0)
  }
  props.draw(trip,ground,0)
  props.draw(undefined,ground,0)
  assert.equal(world.children.length,2)
  assert.ok(world.children.every(o=>!o.visible))
})

test('the escaping boss leaps and banks while running and settles on arrival or reduced motion',()=>{
  const world=new Group(),stage=new BossStage(world)
  function pose(escaping,still=false){
    stage.draw({time:1,trip:{x:40,y:10},bosses:[{kind:'donut',x:12,y:23,escaping}]},4,()=>0,still)
    const actor=world.getObjectByName('boss donut')
    return {y:actor.position.y,bank:actor.rotation.z,stretch:actor.scale.y/actor.scale.x}
  }
  const rest=pose(false),running=pose(true)
  assert.ok(running.y>rest.y&&running.bank!==0&&running.stretch!==1)
  assert.deepEqual(pose(true,true),rest)
  assert.deepEqual(pose(false),rest)
})

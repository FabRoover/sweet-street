import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {Roads} from '../shared/roads'
    export {dashReach,dangerLane,heartTargets} from './team-actions'
    export {creditSeats} from '../shared/survival'
  `},bundle:true,write:false,format:'esm',platform:'node'
})
const {Roads,dashReach,dangerLane,heartTargets,creditSeats}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const roads=new Roads({
  radius:225,
  nodes:[{x:0,y:0},{x:110,y:0},{x:110,y:5},{x:0,y:5}],
  edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}]
})
const me={x:0,y:0,burst:0,cooldown:0,stun:0}
test('only the missing helper sees food targets, and CPU credit uses one slot in solo',()=>{
  const team={snacks:8,goal:8,lives:4,max:9,helpers:[1,2],solo:0}
  const apple={kind:'apple'},veg={kind:'carrot'}
  const f={team,players:[me,me,me],pieces:[apple,veg,{kind:'candy'},{kind:'berry',hidden:true}]}
  assert.deepEqual(creditSeats(team),[1])
  assert.deepEqual(heartTargets(f,0),[apple,veg])
  assert.deepEqual(heartTargets(f,1),[])
  for(const busy of [{bosses:[{}]},{event:{}},{intro:{}},{done:true},{team:{...team,jelly:{seat:2}}}]){
    assert.deepEqual(heartTargets({...f,...busy},0),[])
  }
  assert.deepEqual(creditSeats({...team,helpers:[1,2,0]}),[1,0])
  delete team.solo
  assert.deepEqual(creditSeats(team),[1,2])
  assert.deepEqual(heartTargets(f,0),[])
  team.helpers=[1]
  assert.deepEqual(heartTargets(f,2),[apple,veg])
  team.people=[0,1]
  team.helpers=[2]
  assert.deepEqual(creditSeats(team),[])
  assert.deepEqual(heartTargets(f,0),[])
  team.helpers=[2,1]
  assert.deepEqual(creditSeats(team),[1])
  assert.deepEqual(heartTargets(f,0),[apple,veg])
  assert.deepEqual(heartTargets(f,1),[])
})
test('the rescue cue uses street distance, speed and the remaining trap time',()=>{
  const close={x:44,y:0}
  assert.ok(dashReach(me,close,'rescue',2,roads,.8))
  assert.ok(!dashReach(me,{x:0,y:5},'rescue',2,roads,.8))
  assert.ok(!dashReach(me,close,'rescue',2,roads,.5))
  assert.ok(!dashReach(me,close,'rescue',.35,roads,.8))
  assert.ok(!dashReach({...me,cooldown:1},close,'rescue',2,roads,.8))
  assert.ok(!dashReach({...me,burst:.8},close,'rescue',2,roads,.8))
})
test('boss assist prompts leave time for a buffered Dash and match the larger boss hit radius',()=>{
  const at={x:15,y:0},late={...me,cooldown:.15}
  assert.ok(!dashReach(late,at,'assist',.2,roads,.8))
  assert.ok(dashReach(late,at,'assist',.44,roads,.8))
  assert.ok(!dashReach(late,at,'rescue',.44,roads,.8))
  assert.ok(!dashReach({...me,stun:.8},at,'assist',1.4,roads,.8))
})
test('a warning near the runner beats a more distant boss and respects bends and bridges',()=>{
  const far={warning:.3,lane:[{x:-80,y:0},{x:-40,y:0}]}
  const bent={warning:1.5,lane:[{x:5,y:80},{x:5,y:35},{x:5,y:-20}]}
  const bridge={warning:.8,lane:[{x:-10,y:0,road:4},{x:10,y:0,road:4}]}
  assert.equal(dangerLane(me,[far,bridge,bent]),bent)
  assert.equal(dangerLane({...me,road:4},[far,bridge,bent]),bridge)
  assert.equal(dangerLane(me,[far,bridge]),undefined)
  const sooner={...bent,warning:.9}
  assert.equal(dangerLane(me,[bent,sooner]),sooner)
})

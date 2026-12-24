import {test} from 'node:test'
import assert from 'node:assert/strict'
import {crownCue} from '../build/shared/cues.js'

test('all players see the same marker countdown with or without a wearer',()=>{
  const f={holder:0,time:25,jump:5}

  for(const holder of [-1,0,1])for(const seat of [0,1,2,3]){
    assert.equal(crownCue({...f,holder},seat).label,'Race to the marker!')
  }
  for(const i of [0,1]){
    assert.equal(crownCue(f,i).seconds,5)
    assert.equal(crownCue(f,i).warning,true)
    assert.equal(crownCue({...f,jump:5.025},i).warning,false)
    assert.equal(crownCue({...f,jump:.025},i).seconds,1)
    assert.equal(crownCue({...f,holder:-1},i).seconds,5)
  }
})
test('the game never promises a jump at or after the final whistle',()=>{
  const f={holder:1,time:90,jump:30}
  assert.equal(crownCue(f,0).seconds,0)
  assert.equal(crownCue({...f,jump:0},0).label,'Dash to steal!')
  assert.equal(crownCue({...f,jump:0,crownLock:1.5},0).label,'Catch up!')
  assert.equal(crownCue({...f,jump:0,holder:-1},0).label,'Grab the crown!')
  assert.equal(crownCue({...f,jump:0},1).label,'Keep it to the finish!')
  assert.equal(crownCue({...f,time:89.975},1).seconds,30)
  assert.equal(crownCue({...f,time:119,jump:2},1).warning,false)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {crownCue} from '../build/shared/cues.js'

test('both players see the same jump countdown and the correct recipient',()=>{
  const f={holder:0,time:25,jump:5}
  assert.equal(crownCue(f,0).label,'Crown jumps to Eloise in')
  assert.equal(crownCue(f,1).label,'Crown jumps to YOU in')
  assert.equal(crownCue({...f,holder:1},1).label,'Crown jumps to Clara in')
  for(const i of [0,1]){
    assert.equal(crownCue(f,i).seconds,5)
    assert.equal(crownCue(f,i).warning,true)
    assert.equal(crownCue({...f,jump:5.025},i).warning,false)
    assert.equal(crownCue({...f,jump:.025},i).seconds,1)
    assert.equal(crownCue({...f,holder:-1},i).seconds,0)
  }
})
test('the game never promises a jump at or after the final whistle',()=>{
  const f={holder:1,time:90,jump:30}
  assert.equal(crownCue(f,0).seconds,0)
  assert.equal(crownCue({...f,time:89.975},1).seconds,30)
  assert.equal(crownCue({...f,time:119,jump:2},1).warning,false)
})

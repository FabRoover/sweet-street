import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recap} from '../build/shared/recap.js'

const race=(...scores)=>({players:scores.map(score=>({score}))})
test('the podium and commentator use the same hundredths as the results',()=>{
  const tied=recap(race(10.001,8,10.004,9))
  assert.deepEqual(tied.featured,[0,2])
  assert.equal(tied.cue,'tie')
  const photo=recap(race(0,30.25,18.1,30.3))
  assert.deepEqual(photo.featured,[3])
  assert.equal(photo.cue,'photo')
  assert.match(photo.line,/0\.05s/)
  assert.equal(recap(race(0,0)).cue,'tie')
  assert.equal(recap(race(60,0)).cue,'bow')
  assert.equal(recap(race(45,32)).cue,'whistle')
})
test('a late grab only gets a last gasp call for the winner in a close race',()=>{
  const reel={moment:'grab',focus:1,at:118}
  assert.equal(recap({...race(25,28),reel}).cue,'lastGasp')
  assert.equal(recap({...race(28,25),reel}).cue,'whistle')
  assert.equal(recap({...race(20,31),reel}).cue,'whistle')
})
test('the whole team shares the celebration, including when the sweets win',()=>{
  const team=lives=>recap({team:{lives,wave:4},time:118,players:[2,6,2,8].map(smashes=>({smashes,score:0}))})
  assert.deepEqual(team(1).featured,[0,1,2,3])
  assert.equal(team(1).stat,'18 sweets smashed')
  assert.equal(team(1).cue,'oneHeart')
  assert.equal(team(2).cue,'dentists')
  assert.equal(team(0).cue,'pudding')
})

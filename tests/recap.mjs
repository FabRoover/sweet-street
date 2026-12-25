import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recap} from '../build/shared/recap.js'
import {Director} from '../build/shared/reel.js'

const race=(...scores)=>({players:scores.map(score=>({score}))})
test('Duck Duck Dash counts whole points and replays a finish-line delivery',()=>{
  const round={...race(12,13),mode:'ducks',holder:-1}
  const director=new Director()
  director.capture({...round,time:7,events:[{id:1,what:'snatch',count:2,who:0,target:1}]})
  assert.equal(director.clip.moment,'snatch')
  director.capture({...round,time:119,events:[{id:2,what:'deliver',points:6,who:1}]})
  assert.equal(director.clip.moment,'deliver')
  const result=recap({...round,reel:director.clip})
  assert.equal(result.stat,'13 points banked')
  assert.equal(result.cue,'duckWin')
  assert.match(result.line,/final five/)
  assert.deepEqual(result.featured,[1])
  assert.equal(recap({...race(0,0),mode:'ducks'}).cue,'duckTie')
})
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
test('replays feature the shield defender or the thief, and recognise a last-gasp steal',()=>{
  const director=new Director()
  director.capture({...race(4,3),time:11,holder:0,events:[{id:1,what:'block',who:0,target:1}]})
  assert.equal(director.clip.moment,'block')
  assert.equal(director.clip.focus,0)
  director.capture({...race(21,23),time:118,holder:1,events:[{id:2,what:'steal',who:1,target:0}]})
  const reel=director.clip
  assert.equal(reel.moment,'steal')
  assert.equal(reel.focus,1)
  const result=recap({...race(21,23),reel})
  assert.equal(result.cue,'lastGasp')
  assert.match(result.line,/Stole the crown/)
  assert.equal(recap({...race(23,21),reel}).cue,'whistle')
})
test('the whole team shares the celebration, including when the sweets win',()=>{
  const team=lives=>recap({team:{lives,wave:4},time:118,players:[2,6,2,8].map(smashes=>({smashes,score:0}))})
  assert.deepEqual(team(1).featured,[0,1,2,3])
  assert.equal(team(1).stat,'18 sweets smashed')
  assert.equal(team(1).cue,'oneHeart')
  assert.equal(team(2).cue,'dentists')
  assert.equal(team(0).cue,'pudding')
})

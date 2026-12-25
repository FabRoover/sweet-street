import test from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {dashDelay,dashDuration,toScreen} from '../build/shared/play.js'

function race(mode='classic'){
  const town={nodes:[{x:-80,y:0},{x:0,y:0},{x:80,y:0},{x:0,y:80}],
    edges:[{a:0,b:1},{a:1,b:2},{a:1,b:3}],radius:120,parks:[],water:[],buildings:[]}
  const g=new Chase(town,()=>.34,2,mode)
  g.time=3;g.nextHunt=100;g.holder=1
  for(const p of g.pieces)p.rest=300
  for(const [i,p] of g.girls.entries())Object.assign(p,{a:0,b:1,x:i?-70:-6,y:0,path:[],moving:false})
  return g
}
test('a buffered turn previews the same junction exit as the simulation and a new tap cancels it',()=>{
  const g=race()
  const swipe={type:'turn',...toScreen(0,1)}
  g.girls[0].moving=true
  g.input(0,swipe)
  const next=g.frame().players[0].turn
  assert.deepEqual(next,[{x:0,y:0},{x:0,y:80}])
  assert.deepEqual(g.frame().players[0].turn,next)
  for(let i=0;i<80&&g.girls[0].b===1;i++)g.step(.025)
  assert.equal(g.girls[0].b,3)
  assert.equal(g.frame().players[0].turn,undefined)
  g.input(0,swipe)
  g.input(0,{type:'go',x:50,y:0})
  assert.equal(g.frame().players[0].turn,undefined)
})
test('three unblocked hits grant exactly one free sprint after the shorter stun',()=>{
  const g=race(),p=g.girls[0]
  for(let n=0;n<3;n++){
    p.immune=0;p.stun=0;p.cooldown=3
    assert.ok(g.sweetHit(0))
    assert.equal(p.stun,.8)
    assert.equal(!!g.frame().players[0].revenge,n===2)
  }
  g.input(0,{type:'dash'})
  assert.equal(p.burst,0)
  for(let i=0;i<32;i++)g.step(.025)
  g.input(0,{type:'dash'})
  assert.equal(p.burst,dashDuration)
  assert.equal(p.cooldown,dashDuration)
  assert.equal(g.frame().players[0].revenge,undefined)
  for(let i=0;i<60;i++)g.step(.025)
  g.input(0,{type:'dash'})
  assert.equal(p.cooldown,dashDelay)
})
test('a smash resets the hit streak and guarded hits do not add to it',()=>{
  const g=race(),p=g.girls[0]
  g.notice(0,'hit');g.notice(0,'hit')
  g.notice(0,'smash',{sweet:'candy'})
  p.guard=true;g.sweetHit(0)
  g.notice(0,'hit');g.notice(0,'hit')
  assert.ok(!p.revenge)
})
test('a locked contact explains a failed steal and never takes the crown as the lock expires',()=>{
  const g=race()
  g.crownLock=.15;g.girls[1].x=g.girls[0].x
  g.input(0,{type:'dash'})
  g.step(.025)
  assert.equal(g.frame().players[0].blocked,g.time)
  for(let i=0;i<45;i++)g.step(.025)
  assert.equal(g.frame().players[0].blocked,undefined)
  assert.equal(g.holder,1)
})
test('sweeping a rival trail counts only the live peels once',()=>{
  const g=race('chaos')
  g.peels=[[-6,1,5],[-36,1,5],[-36,1,1],[-8,0,5]].map(([x,owner,until])=>({x,y:0,a:0,b:1,owner,until}))
  g.input(0,{type:'dash'})
  g.step(.025)
  assert.equal(g.frame().players[0].peelsCleared,2)
  assert.equal(g.peels.length,1)
})

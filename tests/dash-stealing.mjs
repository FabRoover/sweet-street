import test from 'node:test'
import assert from 'node:assert/strict'
import { Chase } from '../build/server/simulation.js'
import { dashDuration, DURATION, shieldDuration, stealProtection } from '../build/shared/play.js'

const dt=.025
const town={
  nodes:[{x:-220,y:0},{x:220,y:0},{x:220,y:3},{x:-220,y:3}],
  edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}],radius:225,parks:[],water:[],buildings:[],
}
const dash=(g,i)=>g.input(i,{type:'dash'})
const tick=(g,n=1)=>{for(let i=0;i<n;i++)g.step(dt)}
const contests=g=>g.events.filter(e=>e.what==='steal'||e.what==='block')
function place(p,x=0){
  Object.assign(p,{a:0,b:1,x,y:0,moving:false,path:[]})
}
function setup(mode='classic',count=2,map=town){
  let seed=7
  const g=new Chase(map,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32),count,mode)
  g.time=1
  g.nextHunt=DURATION
  if(!g.team)g.holder=0
  for(const p of [...g.pieces,...g.prizes])p.rest=200
  g.girls.forEach((p,i)=>place(p,i?-18:0))
  return g
}

for(const mode of ['classic','chaos']){
  test(mode+' transfers the crown only to a dashing challenger, crediting each runner exactly once',()=>{
    for(const wearer of [0,1]){
      const g=setup(mode)
      g.holder=wearer
      const winner=1-wearer
      const defender=g.girls[wearer],attacker=g.girls[winner]
      place(defender);place(attacker,-18)
      dash(g,winner)
      for(let i=0;i<60&&g.holder===wearer;i++)tick(g)
      assert.equal(g.holder,winner)
      const f=g.frame()
      assert.equal(f.crownLock,3)
      assert.equal(f.players[winner].score,0)
      assert.ok(f.players[wearer].score>0)
      if(mode==='chaos')assert.equal(f.royal,0)
      assert.deepEqual(contests(g).map(e=>[e.what,e.who,e.target]),[['steal',winner,wearer]])
      tick(g,60)
      assert.equal(attacker.score,dashDuration)
      assert.equal(defender.score,f.players[wearer].score)
      assert.equal(g.frame().crownLock,stealProtection-dashDuration)
      assert.equal(g.holder,winner)
      assert.equal(contests(g).length,1)
    }
  })

  test(mode+' blocks a whole dash with one shield and still lets the attacker smash sweets',()=>{
    const g=setup(mode)
    const [wearer,attacker]=g.girls
    wearer.shield=shieldDuration
    place(g.pieces[0],14);g.pieces[0].rest=0
    dash(g,1)
    tick(g,60)
    assert.equal(g.holder,0)
    assert.equal(wearer.shield,0)
    assert.equal(wearer.guard,false)
    assert.equal(wearer.score,dashDuration)
    assert.equal(g.frame().crownLock,undefined)
    assert.ok(attacker.x>14)
    assert.deepEqual(contests(g).map(e=>[e.what,e.who,e.target]),[['block',0,1]])
    assert.equal(g.events.at(-1).what,'smash')
  })
}

test('any rival can dash into a floating crown holder, including the runner who cast the bubble',()=>{
  for(const challenger of [1,2]){
    const g=setup('chaos',3)
    const [wearer,caster,third]=g.girls
    place(caster,-15);place(third,30)
    caster.queue.push('bubble')
    g.input(1,{type:'power'})
    assert.equal(g.events.at(-1).target,0)
    place(g.girls[challenger],-8.5)
    tick(g)
    assert.equal(g.holder,0)
    dash(g,challenger);tick(g)
    assert.equal(g.holder,challenger)
    assert.equal(contests(g)[0].combo,'pop')
    assert.equal(wearer.effects.bubble,undefined)
    assert.ok(wearer.immune>0&&wearer.stun===0)
    assert.equal(g.crownLock,stealProtection)
    assert.deepEqual(contests(g).map(e=>[e.what,e.who,e.target]),[['steal',challenger,0]])
  }
})

test('a bubble does not remove a shield or override a fresh steal lock',()=>{
  for(const protectedBy of ['shield','lock']){
    const g=setup('chaos')
    const [wearer,rival]=g.girls
    wearer.shield=shieldDuration
    if(protectedBy==='lock')g.crownLock=1
    rival.queue.push('bubble')
    g.input(1,{type:'power'})
    dash(g,1);tick(g,60)
    assert.equal(g.holder,0)
    assert.equal(wearer.guard,protectedBy==='lock')
    assert.ok(wearer.effects.bubble>0&&wearer.stun>0)
    assert.deepEqual(contests(g).map(e=>e.what),protectedBy==='lock'?[]:['block'])
  }
})

test('tapping a bubble at a rounded bridge crossing follows the wearer’s road',()=>{
  const map=structuredClone(town)
  map.nodes[3].y=-2.992
  const g=setup('chaos',2,map)
  const [wearer,rival]=g.girls
  // Both roads round to y=0 in the frame, while the wearer is on the second one.
  Object.assign(wearer,g.roads.point(2,3,.5))
  Object.assign(rival,g.roads.point(2,3,.46))
  rival.queue.push('bubble')
  g.input(1,{type:'power'})
  g.input(1,{type:'go',...g.frame().crown})
  dash(g,1);tick(g,30)
  assert.equal(g.holder,1)
})

test('ordinary contact, the wearer dashing and speed powers do not steal or break a shield',()=>{
  for(const action of ['run','wearer','toot','giant','vacuum']){
    const g=setup('chaos')
    const [wearer,attacker]=g.girls
    wearer.shield=shieldDuration
    place(attacker,-2);attacker.moving=true
    if(action==='wearer')dash(g,0)
    if(action!=='run'&&action!=='wearer'){
      attacker.queue.push(action)
      g.input(1,{type:'power'})
    }
    tick(g,40)
    assert.equal(g.holder,0)
    assert.equal(wearer.shield,shieldDuration-1)
    assert.deepEqual(contests(g),[])
  }
})

test('steal protection lasts three real seconds, cannot consume a shield and cannot store a counterattack',()=>{
  for(const speed of [.5,1.5]){
    const g=setup('classic',4)
    g.setSpeed(speed)
    const [,first,early,late]=g.girls
    place(first)
    dash(g,1);tick(g)
    assert.equal(g.holder,1)
    assert.equal(g.crownLock,stealProtection)
    first.shield=shieldDuration
    tick(g,118)
    place(first);place(early)
    dash(g,2);tick(g)
    assert.equal(g.crownLock,.025)
    assert.ok(first.guard)
    tick(g)
    assert.equal(g.frame().crownLock,undefined)
    assert.equal(g.holder,1)
    assert.ok(first.guard)
    place(late)
    dash(g,3);tick(g)
    assert.equal(g.holder,1)
    assert.equal(first.shield,0)
    tick(g,15)
    assert.deepEqual(contests(g).map(e=>[e.what,e.who,e.target]),[['steal',1,0],['block',1,3]])
  }
})

test('a sweet can still dislodge a protected crown and another player can immediately contest the drop',()=>{
  const g=setup()
  const [former,wearer]=g.girls
  place(wearer);dash(g,1);tick(g,60)
  assert.ok(g.crownLock>0)
  place(g.pieces[0],wearer.x);g.pieces[0].rest=0
  tick(g)
  assert.equal(g.holder,-1)
  assert.equal(g.frame().crownLock,undefined)
  assert.equal(g.events.at(-1).what,'drop')
  place(former,g.crown.x);tick(g,8)
  assert.equal(g.holder,0)
  assert.equal(g.crownLock,0)
})

test('a last-second steal cannot delay a scheduled jump, move its target or lock the landing',()=>{
  const g=setup()
  g.time=28;tick(g)
  const target={...g.landing}
  place(g.girls[1]);dash(g,1);tick(g)
  assert.equal(g.holder,1)
  assert.deepEqual(g.landing,target)
  tick(g,78)
  assert.equal(g.time,30)
  assert.equal(g.holder,-1)
  assert.equal(g.crownLock,0)
  assert.deepEqual(g.crown,target)
  Object.assign(g.girls[0],target)
  tick(g,8)
  assert.equal(g.holder,0)
})

test('a sprint through a wearer works at full speed and on the last fractional tick, never through a wall',()=>{
  const fast=setup()
  fast.setSpeed(1.5);dash(fast,1);fast.step(.5)
  assert.ok(fast.girls[1].x>0)
  assert.equal(fast.holder,1)
  const last=setup()
  place(last.girls[1],-6.7);dash(last,1)
  last.girls[1].burst=.01
  tick(last)
  assert.equal(last.holder,1)
  assert.equal(last.girls[1].burst,0)
  const parallel=setup()
  Object.assign(parallel.girls[0],{a:2,b:3,y:3})
  dash(parallel,1);tick(parallel,60)
  assert.equal(parallel.holder,0)
  assert.deepEqual(contests(parallel),[])
})

test('simultaneous challenges in a four-player room resolve once regardless of input order',()=>{
  for(const shield of [0,shieldDuration]){
    const play=order=>{
      const g=setup('chaos',4)
      g.girls[0].shield=shield
      for(const i of order)dash(g,i)
      tick(g,60)
      assert.equal(contests(g).length,1)
      const event=contests(g)[0]
      assert.equal(event.what,shield?'block':'steal')
      assert.equal(g.holder,shield?0:event.who)
      return {holder:g.holder,event}
    }
    assert.deepEqual(play([1,2,3]),play([3,2,1]))
  }
})

test('dashing into a loose crown together is one pickup, and team play never creates a steal',()=>{
  for(const mode of ['classic','apocalypse']){
    const g=setup(mode)
    g.holder=-1
    for(const i of [0,1]){
      place(g.girls[i]);dash(g,i)
    }
    tick(g,20)
    assert.equal(g.holder,g.team?-1:g.tie)
    assert.equal(g.events.filter(e=>e.what==='grab').length,g.team?0:1)
    assert.deepEqual(contests(g),[])
  }
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {Bot} from '../build/shared/bot.js'
import {DURATION} from '../build/shared/play.js'

const street={nodes:[{x:-300,y:0},{x:300,y:0}],edges:[{a:0,b:1}],radius:225}
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
const run=(g,seconds)=>{for(let i=0;i<seconds*40&&!g.done;i++)g.step(.025)}
function place(p,x){
  Object.assign(p,{a:0,b:1,x,y:0,rest:0,moving:false,path:[]})
  return p
}
function setup(mode='chaos',count=2){
  const g=new Chase(street,seed(23),count,mode)
  g.time=0;g.nextHunt=200
  place(g.girls[0],-60);place(g.girls[1],60)
  for(const item of [...g.pieces,...g.prizes,...g.bonuses])item.rest=Infinity
  return g
}
function offer(g,kind,x=-60){
  Object.assign(g.prizes[0],{x,a:0,b:1,y:0,kind,rest:0})
  run(g,.025)
}

test('classic keeps the original race, spawn order and deterministic input stream',()=>{
  const implicit=new Chase(street,seed(17)),classic=new Chase(street,seed(17),2,'classic')
  assert.equal(classic.pieces.length,16)
  for(const game of [implicit,classic]){
    game.input(0,{type:'go',...game.crown})
    run(game,18)
  }
  assert.deepEqual(classic.frame(),implicit.frame())
  assert.equal(classic.frame().powers,undefined)
  assert.equal(classic.frame().team,undefined)
})

test('chicken slows rivals, bubble traps one, and banana skins trip everyone except their owner',()=>{
  const g=setup()
  offer(g,'chicken')
  assert.equal(g.frame().players[1].effects.chicken,5)
  assert.equal(g.frame().players[0].effects.chicken,undefined)
  g.girls[1].moving=true
  run(g,1)
  assert.ok(g.girls[1].x<60+g.speed)
  offer(g,'bubble')
  const x=g.girls[1].x
  run(g,3)
  assert.equal(g.girls[1].x,x)
  assert.equal(g.girls[1].effects.bubble,undefined)
  offer(g,'banana')
  assert.equal(g.frame().peels.length,1)
  place(g.girls[1],-60)
  run(g,.025)
  assert.equal(g.frame().peels.length,0)
  assert.equal(g.girls[1].effects.spin,1.25)
  assert.equal(g.girls[0].stun,0)
})
test('turbo toot pushes sweets away, giants squash them and clones disperse',()=>{
  const g=setup()
  const sweet=place(g.pieces[0],-42)
  offer(g,'toot')
  assert.ok(sweet.x>-25)
  assert.ok(g.girls[0].moving)
  run(g,2.5)
  const before=g.frame().players[0].smashes
  place(g.girls[0],-60)
  place(sweet,-50)
  offer(g,'giant')
  assert.equal(g.frame().players[0].smashes,before+1)
  offer(g,'clones')
  run(g,.5)
  const clones=g.frame().doubles
  assert.equal(clones.length,3)
  assert.equal(new Set(clones.map(p=>p.x)).size,3)
  run(g,7)
  assert.equal(g.frame().doubles.length,0)
})
test('the royal vacuum scoops up snacks and a loose crown, never an occupied one',()=>{
  const g=setup()
  place(g.girls[0],-45)
  place(g.pieces.find(p=>p.kind==='apple'),-2)
  offer(g,'vacuum',-45)
  assert.equal(g.holder,0)
  assert.equal(g.girls[0].boost,4)
  place(g.girls[1],-12)
  offer(g,'vacuum',-12)
  assert.equal(g.holder,0)
  run(g,25)
  assert.ok(g.frame().royal>=25)
  run(g,5)
  assert.equal(g.holder,1)
  assert.ok(g.frame().royal<1)
})
test('replay snapshots retain exact effect times and early health when the game moves on',()=>{
  const g=setup('apocalypse')
  offer(g,'clones')
  const original=g.frame()
  const snapshot=JSON.parse(JSON.stringify(original))
  place(g.pieces[0],g.girls[0].x)
  run(g,8)
  assert.deepEqual(original,snapshot)
  assert.equal(original.players[0].effects.clones,7)
  assert.equal(g.frame().players[0].effects.clones,undefined)
  assert.ok(g.team.lives<original.team.lives)
  assert.equal(g.frame().doubles.length,0)
})
test('a bridge blocks peels, stomps and the vacuum even when the roads overlap',()=>{
  const map={nodes:[{x:-100,y:0},{x:100,y:0},{x:100,y:1},{x:-100,y:1}],
    edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}],radius:225}
  const g=new Chase(map,seed(3),2,'chaos')
  g.time=0;g.nextHunt=200
  for(const o of [...g.pieces,...g.prizes,...g.bonuses])o.rest=Infinity
  place(g.girls[0],0)
  const below={a:2,b:3,x:0,y:1,moving:false,rest:0,path:[]}
  Object.assign(g.girls[1],below)
  Object.assign(g.pieces[0],below)
  g.girls[1].immune=4
  offer(g,'banana',0)
  assert.equal(g.girls[1].stun,0)
  g.girls[1].x=80
  Object.assign(g.pieces.find(o=>o.kind==='apple'),below)
  for(const kind of ['giant','vacuum'])offer(g,kind,0)
  assert.equal(g.girls[0].boost,0)
  assert.equal(g.frame().players[0].smashes,0)
})

test('all five villains have stable slots, panic and charge reactions, and mini marshmallows',()=>{
  const g=setup()
  assert.deepEqual(g.frame().pieces.slice(0,5).map(o=>o.enemy),['baron','gary','mallow','lol','donut'])
  const baron=place(g.pieces[0],-43)
  const lol=place(g.pieces[3],170)
  baron.moving=lol.moving=true
  const mallow=place(g.pieces[2],-57)
  g.input(0,{type:'dash'})
  run(g,.025)
  assert.ok(baron.panic)
  assert.ok(lol.charging)
  assert.ok(mallow.rest>0)
  assert.equal(g.frame().pieces.filter(p=>p.enemy==='mini'&&!p.hidden).length,2)
})

test('world events are distinct, announced in advance and removed when their timers expire',()=>{
  const demo=setup()
  assert.equal(demo.schedule.length,2)
  assert.notEqual(demo.schedule[0].kind,demo.schedule[1].kind)
  for(const kind of ['rain','frenzy','jelly','duck','tiny','disco']){
    const g=setup()
    const shape=g.frame().pieces.map(p=>p.kind)
    g.schedule=[{kind,starts:5,ends:15}]
    run(g,.5)
    assert.equal(g.frame().event,undefined)
    run(g,.5)
    assert.equal(g.frame().event.kind,kind)
    assert.equal(g.active,undefined)
    run(g,4)
    assert.equal(g.active,kind)
    const f=g.frame()
    assert.deepEqual(f.pieces.map(p=>p.kind),shape)
    if(kind==='frenzy')assert.equal(f.pieces.filter(p=>!p.hidden).length,20)
    if(kind==='duck')assert.ok(f.duck)
    if(kind==='rain'){
      assert.equal(f.rain.length,2)
      assert.ok(f.rain[0].impact>g.time)
      run(g,1.7)
      assert.ok(g.events.some(e=>e.what==='splat'))
    }
    if(kind==='tiny'){
      place(g.pieces[0],-50)
      run(g,.025)
      assert.equal(g.frame().players[0].smashes,1)
    }
    run(g,11)
    assert.equal(g.frame().event,undefined)
    assert.equal(g.frame().duck,undefined)
    assert.ok(!g.frame().rain.length)
  }
})

test('shared hearts, team healing, no crown, no friendly fire and a final result on early defeat',()=>{
  const g=setup('apocalypse')
  place(g.girls[0],0);place(g.girls[1],0)
  place(g.pieces[0],0);place(g.pieces[1],0)
  run(g,.025)
  assert.equal(g.team.lives,g.team.max-1)
  assert.equal(g.holder,-1)
  assert.equal(g.frame().players[0].score,0)
  assert.ok(g.prizes.every(p=>!['chicken','bubble','banana'].includes(p.kind)))
  for(const o of g.pieces.filter(p=>!p.enemy).slice(0,6))place(o,0)
  g.input(1,{type:'dash'})
  run(g,.025)
  assert.equal(g.team.lives,g.team.max)
  assert.ok(g.events.some(e=>e.what==='heal'))
  assert.equal(g.frame().players[1].smashes,1)
  run(g,4)
  g.team.lives=1
  g.girls[0].shield=0
  place(g.pieces[0],0)
  run(g,1)
  const end=g.frame()
  assert.ok(g.time<DURATION&&g.done&&end.done)
  assert.equal(end.team.lives,0)
  assert.equal(end.awards.length,2)
  g.input(0,{type:'dash'});run(g,1)
  assert.deepEqual(g.frame(),end)
})
test('four survival waves share the original timer and pool, and the bot helps a solo runner',()=>{
  const g=new Chase(street,seed(1),2,'apocalypse')
  const bot=new Bot(g,1,seed(43))
  const shape=g.frame().pieces.map(p=>p.kind)
  g.time=0
  g.nextDamage=Infinity
  for(let tick=0;tick<4800;tick++){
    bot.update(.025);g.step(.025)
    const wave=Math.min(4,1+Math.floor((tick+1)/1200))
    assert.equal(g.team.wave,wave)
    if(tick%1200===0)assert.deepEqual(g.frame().pieces.map(p=>p.kind),shape)
  }
  assert.ok(g.done)
  assert.equal(g.time,DURATION)
  assert.equal(g.holder,-1)
  assert.ok(g.highlights[1].metres>100&&g.highlights[1].count.smash>0)
})

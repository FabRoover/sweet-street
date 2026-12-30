import test from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {distance} from '../build/shared/roads.js'
import {COUNTDOWN,DURATION,shieldDuration} from '../build/shared/play.js'
import {recordedRace,replayFinish} from '../build/shared/record.js'
import {boardPoints} from '../build/shared/scores.js'
import town from '../server/maps-example.json' with {type:'json'}

const dt=.025
const seeded=s=>()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
const street={
  radius:225,nodes:[{x:-180,y:0},{x:180,y:0}],edges:[{a:0,b:1}],
  parks:[],water:[],buildings:[],attribution:'Fixture'
}
function advance(g,seconds){
  for(let t=0;t<Math.round(seconds/dt);t++)g.step(dt)
}
function isolated(map=street){
  const g=new Chase(map,seeded(25),2,'ducks')
  g.time=0
  for(const o of g.pieces)o.rest=500
  g.ducks.loose.length=0
  g.ducks.pools=[g.roads.point(0,1,.98)]
  return g
}
const at=(g,p,t)=>Object.assign(p,g.roads.point(0,1,t))
const duck=(g,id,t)=>({...g.roads.point(0,1,t),id,wildUntil:0,facing:0})

test('each lane has a berry and a real shared juice blender, with no crown clock',()=>{
  for(const map of [town,street])for(const count of [2,3,4]){
    const g=new Chase(map,seeded(6),count,'ducks')
    const d=g.ducks,f=g.frame()
    assert.ok(f.flock.pools.length>=2)
    assert.ok(f.pieces.some(p=>p.kind==='apple'))
    assert.ok(!f.pieces.some(p=>p.kind==='berry'),'berries are followers, apples are speed boosts')
    assert.ok(f.flock.loose.some(b=>b.gold))
    assert.equal(f.holder,-1);assert.equal(f.jump,0)
    assert.equal(f.powers,undefined)
    for(const [i,p] of g.girls.entries()){
      assert.ok(g.roads.within(p,d.loose[i],12.01))
      g.input(i,{type:'go',...f.flock.pools[0]})
    }
    for(const o of g.pieces)o.rest=500
    advance(g,COUNTDOWN)
    assert.deepEqual(g.frame().flock,f.flock)
    advance(g,4)
    assert.ok(g.girls.every(p=>p.score>=1),'everyone delivered')
    assert.ok(!g.events.some(e=>['grab','jump','steal','drop'].includes(e.what)))
  }
})

test('ducks join before a bend, follow its corners, and only score once at the pool',()=>{
  const g=isolated({...street,nodes:[{x:0,y:0},{x:90,y:0},{x:90,y:120}],edges:[{a:0,b:1},{a:1,b:2}]})
  const player=g.girls[0],d=g.ducks
  at(g,player,.5);at(g,g.girls[1],0)
  d.pools=[g.roads.point(1,2,.6)]
  d.loose=[duck(g,1,.55),{...duck(g,2,.75),gold:true}]
  g.input(0,{type:'go',x:90,y:72})
  advance(g,2.95)
  const frozen=g.frame()
  assert.equal(player.score,0)
  assert.equal(d.lines[0].length,2)
  assert.equal(d.lines[0][0].x,90)
  assert.equal(d.lines[0][1].y,0)
  advance(g,4)
  assert.equal(player.score,6)
  assert.equal(boardPoints(g.frame(),0),6)
  assert.equal(frozen.flock.lines[0].length,2)
  assert.equal(d.lines[0].length,0)
  const delivery=g.events.find(e=>e.what==='deliver')
  assert.deepEqual([delivery.count,delivery.points,delivery.gold],[2,6,true])
  advance(g,1)
  assert.equal(player.score,6)
})

function intercept(){
  const g=isolated(),d=g.ducks
  at(g,g.girls[0],.5)
  d.lines[0]=[0,1,2,3].map(id=>duck(g,id,.5))
  g.step(dt)
  at(g,g.girls[1],.5-22/360)
  return g
}
test('Dash through the middle takes only the cut and the tail, once per Dash',()=>{
  const g=intercept(),d=g.ducks
  assert.equal(g.frame().players[1].dashTip,'snatch')
  g.step(dt)
  assert.equal(d.lines[0].length,4)
  g.input(1,{type:'dash'})
  advance(g,1)
  assert.deepEqual(d.lines.map(line=>line.map(b=>b.id)),[[0,1],[2,3]])
  assert.equal(g.events.filter(e=>e.what==='snatch').length,1)
  const cut=g.events.find(e=>e.what==='snatch')
  assert.deepEqual([cut.who,cut.target,cut.count],[1,0,2])
  assert.deepEqual(g.girls.map(p=>p.score),[0,0])
})

test('carrots and broccoli cover the entire line against one full Dash or one sweet',()=>{
  for(const snack of ['broccoli','carrot'])for(const threat of ['dash','sweet']){
    const g=intercept(),me=g.girls[0]
    const serve=kind=>Object.assign(at(g,g.pieces.find(o=>o.kind===kind),.5),{rest:0})
    serve(snack)
    g.step(dt)
    assert.equal(me.shield,shieldDuration)
    assert.equal(me.guard,true)
    if(threat==='dash')g.input(1,{type:'dash'})
    else serve('choco')
    advance(g,1)
    assert.equal(me.guard,false);assert.equal(me.shield,0);assert.equal(me.stun,0)
    assert.equal(g.ducks.lines[0].length,4)
    const event=g.events.find(e=>e.what==='protect')
    assert.equal(event.who,0)
    assert.equal(event.target,threat==='dash'?1:undefined)
  }
})

test('a sweet scatters half the line after shield expiry, while Dash smashes it',()=>{
  for(const dash of [false,true]){
    const g=intercept(),d=g.ducks
    const p=g.girls[0]
    Object.assign(p,{guard:true,shield:shieldDuration})
    advance(g,shieldDuration)
    assert.equal(p.guard,false)
    Object.assign(at(g,g.pieces[0],.5),{rest:0})
    if(dash)g.input(0,{type:'dash'})
    g.step(dt)
    assert.equal(d.lines[0].length,dash?4:2)
    assert.equal(d.loose.length,dash?0:2)
    assert.ok(g.events.some(e=>e.what===(dash?'smash':'scatter')))
  }
})

function train(){
  const g=intercept()
  at(g,g.girls[1],.93)
  g.nextHunt=Infinity
  const hit=(index,kind)=>Object.assign(g.pieces.find(o=>o.kind===kind),
    g.ducks.lines[0][index],{rest:0,moving:false})
  return {g,hit}
}

test('either sweet can break a train at the exact berry, even when the runner is clear',()=>{
  for(const kind of ['choco','candy'])for(const k of [0,1,2,3]){
    const {g,hit}=train(),d=g.ducks,me=g.girls[0]
    d.lines[0][2].gold=true
    const sweet=hit(k,kind)
    me.boost=2
    g.step(dt)
    assert.ok(sweet.rest>0)
    assert.equal(me.stun,0)
    assert.ok(me.boost>1,'a hit behind you leaves your speed alone')
    assert.deepEqual(d.lines[0].map(b=>b.id),[0,1,2,3].slice(0,k))
    assert.deepEqual(d.loose.map(b=>b.id),[0,1,2,3].slice(k))
    assert.ok(d.loose.every(b=>b.wildUntil===g.time+1.5))
    const e=g.frame().events.find(e=>e.what==='scatter')
    assert.equal(e.cutLine,true)
    assert.equal(e.count,4-k)
    assert.equal(e.points,4-k+(k<=2?4:0))
    assert.ok(distance(e.at,sweet)<.01)
    assert.equal(me.score,0)
  }
})

test('one shield saves every berry and a crowd never strips two sections in the same tick',()=>{
  for(const guarded of [true,false]){
    const {g,hit}=train(),me=g.girls[0]
    if(guarded)Object.assign(me,{guard:true,shield:4})
    const first=hit(2,'choco')
    hit(0,'candy')
    advance(g,.5)
    assert.equal(me.guard,false)
    assert.equal(me.shield,0)
    assert.equal(g.ducks.lines[0].length,guarded?4:2)
    const contacts=g.events.filter(e=>e.what==='scatter'||e.what==='protect')
    assert.equal(contacts.length,1)
    assert.equal(contacts[0].what,guarded?'protect':'scatter')
    assert.ok(distance(contacts[0].at,first)<.01)
  }
})

test('a cut at the blender banks only the survivors and loose berries wait for green',()=>{
  const {g,hit}=train(),d=g.ducks
  d.pools=[{...g.girls[0]}]
  hit(2,'candy')
  g.step(dt)
  assert.equal(g.girls[0].score,2)
  assert.deepEqual(g.events.map(e=>e.what),['scatter','deliver'])
  const lost=d.loose.find(b=>b.id===2)
  Object.assign(g.girls[1],lost)
  d.resolve(lost.wildUntil-.001)
  assert.equal(d.lines[1].length,0)
  d.resolve(lost.wildUntil)
  assert.equal(d.lines[1][0].id,2)
})

test('sweets below the train or on a parallel street cannot cut through to it',()=>{
  for(const bridge of [false,true]){
    const nodes=[...street.nodes,...(bridge?[{x:0,y:-90},{x:0,y:90}]:[{x:-90,y:2},{x:90,y:2}])]
    const g=isolated({...street,nodes,edges:[...street.edges,{a:2,b:3,bridge},{a:1,b:2}]})
    at(g,g.girls[0],.5+15/360);at(g,g.girls[1],.94)
    g.ducks.lines[0]=[0,1].map(id=>duck(g,id,.5))
    const sweet=Object.assign(g.pieces[0],g.roads.point(2,3,.5),{rest:0,moving:false})
    g.nextHunt=Infinity
    g.step(dt)
    assert.ok(distance(sweet,g.ducks.lines[0][1])<3)
    assert.equal(g.ducks.lines[0].length,2)
    assert.equal(sweet.rest,0)
  }
})

test('Berry races scale both kinds of sweet with the room, preserving the opening and snack supply',()=>{
  for(const n of [2,3,4]){
    const g=new Chase(town,seeded(40),n,'ducks')
    const enemies=g.pieces.filter(p=>['candy','choco'].includes(p.kind))
    assert.equal(enemies.length,2*n)
    assert.equal(g.pieces.length-enemies.length,12)
    assert.equal(enemies.filter(p=>p.kind==='candy').length,n)
    assert.ok(enemies.every(p=>p.rest>=3.75))
    const goals=[]
    g.follow=(p,q)=>goals.push(q)
    for(const p of enemies)p.rest=0
    for(const [i,line] of g.ducks.lines.entries())line.push(...g.ducks.loose.splice(0,3))
    g.hunt()
    assert.deepEqual(goals,[...g.girls,...g.ducks.lines.map(line=>line[1])])
    g.move=(_,d)=>goals.push(d)
    for(const s of [enemies[0],enemies.at(-1)]){
      g.time=10;g.enemyMove(s,1)
      g.time=110;g.enemyMove(s,1)
      assert.ok(goals.at(-1)>goals.at(-2))
    }
  }
})

test('a crossing on a different level cannot collect, steal or deliver through a bridge',()=>{
  const map={...street,nodes:[...street.nodes,{x:0,y:-90},{x:0,y:90}],
    edges:[...street.edges,{a:2,b:3,bridge:true},{a:1,b:2}]}
  const g=isolated(map),d=g.ducks
  const bridge=g.roads.point(2,3,.5)
  Object.assign(g.girls[0],bridge)
  d.lines[0]=[duck(g,0,.5)]
  d.pools=[g.roads.point(0,1,.5)]
  d.loose=[duck(g,1,.5)]
  at(g,g.girls[1],.4)
  g.step(dt)
  assert.ok(distance(g.girls[0],d.loose[0])<1)
  assert.equal(g.girls[0].score,0)
  assert.equal(g.frame().flock.lines[0][0].road,1)
  Object.assign(d.loose[0],bridge)
  at(g,g.girls[1],.5)
  g.input(1,{type:'dash'})
  g.step(dt)
  assert.equal(d.lines[1].length,0)
  assert.equal(g.girls[1].score,0)
  assert.equal(d.lines[0].length,2)
})

test('archived four-runner simulation keeps every duck unique and gives distinct titles',()=>{
  const rand=seeded(20),g=new Chase(town,rand,4,'ducks'),d=g.ducks
  const total=d.loose.length
  g.setSpeed(.8)
  for(let n=0;n<(DURATION+COUNTDOWN)*40;n++){
    if(n%20===0)g.girls.forEach((runner,i)=>{
      const targets=d.lines[i].length?d.pools:d.loose.filter(b=>b.wildUntil<=g.time)
      const next=targets.slice().sort((a,b)=>distance(runner,a)-distance(runner,b))[0]
      if(next)g.input(i,{type:'go',x:next.x,y:next.y})
      if(!runner.cooldown)g.input(i,{type:'dash'})
    })
    g.step(dt)
    if(n%20===0){
      const ducks=d.loose.concat(...d.lines)
      assert.equal(new Set(ducks.map(b=>b.id)).size,total)
      assert.equal(ducks.length,total)
    }
  }
  const frame=g.frame()
  assert.equal(frame.time,DURATION);assert.equal(frame.done,true)
  assert.equal(new Set(frame.awards.map(a=>a.title)).size,4)
  assert.ok(frame.players.every(p=>p.score>0&&Number.isInteger(p.score)))
  assert.ok(frame.awards.every(a=>a.title&&!/crown/i.test(a.title+a.reason)))
})

test('an old Berry Bonkers solo setup launches Chaos, but archived scores cannot be relabelled',async()=>{
  const {match,step}=recordedRace(town,1,77,'ducks')
  assert.equal(match.mode,'chaos')
  assert.equal(match.girls.length,3)
  assert.equal(match.ducks,undefined)
  const run={seed:77,seat:1,game:'ducks',paces:[[0,.8],[800,1.4]],moves:[],ticks:0}
  for(let n=0;n<(DURATION+COUNTDOWN)*40;n++){
    const pace=run.paces.find(([at])=>at===n)
    if(pace)match.setSpeed(pace[1])
    if(n%188===0){
      const {x,y}=match.crown
      const action={type:'go',x,y}
      run.moves.push([n,action]);match.input(1,action)
    }
    step();run.ticks++
  }
  await assert.rejects(replayFinish(town,run),/Invalid recording/)
  const checked=await replayFinish(town,{...run,game:'chaos'})
  assert.deepEqual(checked,match.frame())
  assert.ok(checked.players[1].score>0)
})

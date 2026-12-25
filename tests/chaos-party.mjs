import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {Director} from '../build/shared/reel.js'
import {Bot} from '../build/shared/bot.js'
import {bossNames} from '../build/shared/survival.js'

const street={nodes:[{x:-200,y:0},{x:200,y:0}],edges:[{a:0,b:1}],radius:225}
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
const tick=(g,n=1)=>{for(let i=0;i<n;i++)g.step(.025)}
const place=(p,x,y=0,a=0,b=1)=>Object.assign(p,{x,y,a,b,rest:0,moving:false,path:[]})
const power=(g,i,type)=>{
  g.girls[i].queue.push(type)
  g.input(i,{type:'power'})
}
function race(players=2,town=street,mode='chaos'){
  const g=new Chase(town,seed(13),players,mode)
  g.time=4;g.schedule=[];g.nextHunt=200
  for(const p of [...g.prizes,...g.pieces])p.rest=200
  for(const [i,p] of g.girls.entries())place(p,-70+i*55)
  return g
}
function reel(g){
  const d=new Director()
  d.capture(g.frame())
  return d.clip
}

test('four previews fit without overlaps, including all three possible jumps and all four named guests',()=>{
  const jumps=new Set(),guests=new Set()
  for(let i=1;i<=300;i++){
    const g=new Chase(street,seed(i*173),2,'chaos')
    let end=0
    for(const e of g.schedule){
      assert.ok(e.starts-(e.kind==='mirage'?5:4)>end)
      end=e.ends
      if(e.kind==='mirage')jumps.add(e.starts)
      if(e.kind==='boss')guests.add(e.bossKind)
    }
    assert.equal(g.schedule.length,4)
    assert.ok(end<120)
  }
  assert.deepEqual(jumps,new Set([30,60,90]))
  assert.deepEqual(guests,new Set(Object.keys(bossNames)))
})

test('Crown Clones keeps normal scoring, marker and pickup timing, without extra jumps',()=>{
  for(const starts of [30,60,90]){
    const g=race(4)
    g.holder=1
    g.time=starts-5.025
    g.schedule=[{kind:'mirage',starts,ends:starts+6}]
    assert.equal(g.frame().event,undefined)
    tick(g)
    const warning=g.frame()
    assert.equal(warning.jump,5)
    assert.equal(warning.event.kind,'mirage')
    assert.equal(warning.fakes,undefined)
    tick(g,199)
    assert.equal(g.holder,1)
    assert.deepEqual(g.frame().landing,warning.landing)
    tick(g)
    const jump=g.frame()
    assert.equal(jump.players[1].score,5.025)
    assert.equal(jump.events.filter(e=>e.what==='jump').length,1)
    assert.equal(g.holder,-1)
    assert.deepEqual(jump.crown,warning.landing)
    assert.equal(jump.fakes.length,2)
    place(g.girls[1],jump.fakes[0].x)
    place(g.girls[2],jump.crown.x)
    tick(g,7)
    assert.equal(g.holder,-1)
    assert.equal(g.frame().fakes.length,1)
    assert.equal(g.events.filter(e=>e.what==='fake').length,1)
    assert.equal(g.events.at(-1).when,starts+.025)
    assert.equal(reel(g).moment,'fake')
    tick(g)
    assert.equal(g.holder,2)
    tick(g,232)
    assert.equal(g.frame().fakes,undefined)
    assert.equal(g.frame().event,undefined)
    assert.equal(jump.fakes.length,2)
  }
})

test('a named boss takes two Dashes, drops a four-second speed prize and makes the replay',()=>{
  for(const bossKind of Object.keys(bossNames)){
    const g=race()
    g.time=66.975
    g.schedule=[{kind:'boss',starts:71,ends:83,bossKind}]
    tick(g)
    assert.equal(g.frame().event.bossKind,bossKind)
    assert.equal(g.frame().bosses,undefined)
    tick(g,160)
    const f=g.frame()
    assert.equal(f.bosses[0].kind,bossKind)
    assert.equal(f.bosses[0].hp,2)
    const x=g.bosses[0].x
    place(g.girls[0],x)
    power(g,0,'giant')
    tick(g)
    assert.equal(g.bosses[0].hp,2)
    g.input(0,{type:'dash'})
    tick(g,3)
    assert.equal(g.bosses[0].hp,1)
    place(g.girls[1],x)
    g.input(1,{type:'dash'})
    const win=g.frame()
    assert.equal(win.chaosWin.who,1)
    assert.equal(win.chaosWin.kind,bossKind)
    assert.equal(win.chaosWin.until,g.time+4)
    assert.equal(win.players[1].boost,4)
    assert.equal(win.bosses,undefined)
    assert.equal(win.team,undefined)
    assert.equal(reel(g).moment,'chaosBoss')
    assert.equal(reel(g).focus,1)
    tick(g,160)
    assert.equal(g.frame().event,undefined)
    assert.equal(g.frame().chaosWin,undefined)
    assert.equal(g.frame().players[1].boost,0)
    assert.equal(f.bosses[0].hp,2)
  }
})

test('Bubble previews the nearest rival and combines with Chicken, then a successful Dash pops it',()=>{
  const g=race(4)
  const [caster,,,rival]=g.girls
  place(rival,-60)
  caster.queue.push('chicken','bubble')
  g.holder=3
  assert.equal(g.frame().players[0].bubbleTarget,undefined)
  g.input(0,{type:'power'})
  tick(g)
  assert.equal(g.frame().players[0].bubbleTarget,3)
  g.input(0,{type:'power'})
  assert.equal(g.events.at(-1).combo,'hen')
  assert.equal(g.events.at(-1).when,g.time)
  assert.equal(g.events.at(-1).target,3)
  assert.equal(reel(g).focus,3)
  assert.equal(g.frame().players[0].bubbleTarget,undefined)
  assert.ok(rival.effects.bubble&&rival.effects.chicken)
  g.input(0,{type:'dash'})
  tick(g,5)
  assert.equal(g.holder,0)
  assert.equal(rival.effects.bubble,undefined)
  assert.ok(rival.effects.chicken)
  assert.equal(reel(g).moment,'pop')
})

test('a Giant can become a giant chicken either way around',()=>{
  for(const first of [true,false]){
    const g=race()
    power(g,first?0:1,first?'giant':'chicken')
    power(g,first?1:0,first?'chicken':'giant')
    assert.equal(g.events.at(-1).combo,'rooster')
    assert.equal(reel(g).focus,0)
    assert.ok(g.girls[0].effects.giant&&g.girls[0].effects.chicken)
  }
})

test('Banana and Toot relaunch one clearable trail around corners, in either order',()=>{
  const corner={nodes:[{x:-110,y:0},{x:0,y:0},{x:0,y:150}],edges:[{a:0,b:1},{a:1,b:2}],radius:225}
  for(const banana of [true,false]){
    const g=race(2,corner)
    place(g.girls[0],-12);place(g.girls[1],-90)
    power(g,0,banana?'banana':'toot')
    tick(g)
    power(g,0,banana?'toot':'banana')
    assert.equal(g.events.at(-1).combo,'blast')
    const f=g.frame()
    assert.equal(f.peels.length,4)
    assert.ok(f.peels[0].x<0&&f.peels[0].y===0)
    assert.ok(f.peels.slice(1).every(q=>q.x===0&&q.y>0))
    place(g.girls[1],0,f.peels[2].y,1,2)
    g.input(1,{type:'dash'})
    tick(g,70)
    assert.equal(g.frame().peels.length,0)
    assert.equal(g.frame().players[1].peelsCleared,4)
    assert.equal(g.girls[0].effects.banana,undefined)
    assert.equal(f.peels.length,4)
  }
})

test('giant bodyguards smash sweets on their street only, without affecting co-op clones',()=>{
  for(const mode of ['chaos','apocalypse'])for(const giant of [true,false]){
    const g=race(2,street,mode)
    power(g,0,giant?'giant':'clones')
    tick(g)
    power(g,0,giant?'clones':'giant')
    assert.equal(g.events.at(-1).combo,mode==='chaos'?'guards':undefined)
    tick(g,72)
    const f=g.frame()
    assert.equal(f.doubles.length,3)
    assert.ok(f.doubles.every(d=>!!d.giant===(mode==='chaos')))
    place(g.pieces[0],f.doubles[1].x)
    tick(g)
    assert.equal(g.pieces[0].rest>0,mode==='chaos')
    assert.equal(g.frame().players[0].smashes,mode==='chaos'?1:0)
  }
})

test('Vacuum advice requires a loose, collectible crown on a connected road within 52m',()=>{
  const bridge={nodes:[{x:-150,y:0},{x:150,y:0},{x:150,y:2},{x:-150,y:2}],
    edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}],radius:225}
  const g=race(2,bridge)
  const [me]=g.girls
  const pull=()=>g.frame().players[0].vacuumCrown
  place(me,0)
  me.queue.push('vacuum')
  g.crown=g.roads.point(2,3,.5)
  assert.equal(pull(),undefined)
  g.crown=g.roads.point(0,1,.68)
  assert.equal(pull(),undefined)
  g.crown=g.roads.point(0,1,.66)
  g.looseAt=g.time+.05
  assert.equal(pull(),undefined)
  tick(g,2)
  assert.equal(pull(),true)
  g.input(0,{type:'power'})
  tick(g)
  assert.equal(g.holder,0)
  me.queue.push('vacuum')
  assert.equal(pull(),undefined)
})

test('CPU can spend a normal Dash on a nearby visitor, respecting its cooldown',()=>{
  const g=race()
  g.holder=1
  g.time=70.975;g.schedule=[{kind:'boss',starts:71,ends:83,bossKind:'count'}]
  tick(g)
  place(g.girls[1],g.bosses[0].x)
  const bot=new Bot(g,1,()=>.12)
  bot.update(.5)
  assert.ok(g.girls[1].cooldown>0)
  assert.equal(g.bosses[0].hp,1)
})

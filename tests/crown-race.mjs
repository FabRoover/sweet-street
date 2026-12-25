import test from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {Bot} from '../build/shared/bot.js'
import {distance} from '../build/shared/roads.js'
import {toScreen} from '../build/shared/play.js'

const fork={
  nodes:[{x:-100,y:0},{x:0,y:0},{x:100,y:0},{x:0,y:100},{x:100,y:3},{x:0,y:3}],
  edges:[{a:0,b:1},{a:1,b:2},{a:1,b:3},{a:2,b:4},{a:4,b:5}],radius:225
}
function race(n=2,mode='classic'){
  const g=new Chase(fork,()=>.35,n,mode)
  g.time=4;g.nextHunt=120;g.holder=1;g.setSpeed(.8)
  for(const p of [...g.pieces,...g.prizes])p.rest=200
  for(const [i,p] of g.girls.entries())put(p,-50+30*i)
  return g
}
const tick=(g,num=1)=>{for(let i=0;i<num;i++)g.step(.025)}
function put(p,x,y=0,a=x<=0?0:1,b=a+1){
  Object.assign(p,{x,y,a,b,path:[],moving:false})
}
const swipe=(x,y)=>({type:'turn',...toScreen(x,y)})
const go=target=>({type:'go',x:target.x,y:target.y})

test('a previewed turn lasts to its junction at all paces, even after a stun',()=>{
  for(const speed of [.5,.8,1.5]){
    const g=race(),me=g.girls[0]
    g.setSpeed(speed)
    me.moving=true
    me.stun=1
    g.input(0,swipe(0,1))
    const next=[{x:0,y:0},{x:0,y:100}]
    assert.deepEqual(g.frame().players[0].turn,next)
    tick(g,106)
    assert.deepEqual(g.frame().players[0].turn,next)
    tick(g,Math.ceil(40*(1+50/(g.speed*1.11)))-105)
    assert.equal(me.b,3)
    assert.equal(g.frame().players[0].turn,undefined)
  }
})

function waiting(){
  const g=race()
  g.time=25;g.landing=g.roads.point(1,3,.0655)
  g.input(0,go(g.frame().landing))
  tick(g,170)
  assert.equal(distance(g.girls[0],g.landing),0)
  assert.equal(g.frame().players[0].ready,true)
  return g
}
test('an early marker tap waits through the landing then releases naturally',()=>{
  const g=waiting()
  tick(g,30)
  assert.equal(g.time,30)
  assert.equal(g.holder,-1)
  assert.equal(g.girls[1].score,5)
  tick(g,8)
  assert.equal(g.holder,0)
  assert.equal(g.frame().players[0].ready,undefined)
  tick(g,8)
  assert.ok(distance(g.girls[0],g.crown)>1)
})
test('waiting is voluntary, vulnerable, and never reserves a pickup',()=>{
  for(const cancel of [swipe(0,-1),{type:'dash'},go({x:-50,y:0})]){
    const g=waiting()
    g.input(0,cancel);tick(g,20)
    assert.equal(g.frame().players[0].ready,undefined)
    assert.ok(distance(g.girls[0],g.landing)>3)
  }
  const g=waiting()
  tick(g,24)
  Object.assign(g.pieces[0],g.landing,{rest:0,moving:false})
  Object.assign(g.girls[1],g.landing)
  tick(g,14)
  assert.ok(g.girls[0].stun>0)
  assert.equal(g.holder,1)
})
test('an ordinary route across a landing never pauses a runner',()=>{
  const g=race()
  g.time=25;g.landing=g.roads.point(0,1,.8)
  g.input(0,go({x:45,y:0}))
  tick(g,120)
  assert.ok(g.girls[0].x>g.landing.x+10)
  assert.equal(g.frame().players[0].ready,undefined)
})

test('a short crown bounce traces the route to the nearest challenger through a corner',()=>{
  const g=race()
  put(g.girls[1],-4)
  put(g.girls[0],0,26,1,3)
  g.sweetHit(1)
  const f=g.frame()
  assert.deepEqual(f.bounce,{starts:4,ends:4.45,path:[{x:-4,y:0},{x:0,y:0},{x:0,y:8}]})
  assert.deepEqual(f.crown,{x:0,y:8})
  assert.deepEqual(g.events.at(-1).at,f.crown)
  put(g.girls[0],0,8,1,3)
  tick(g,17)
  assert.equal(g.holder,-1)
  tick(g)
  assert.equal(g.holder,0)
  assert.equal(g.frame().bounce,undefined)
  assert.equal(f.bounce.path.length,3)
})
test('the bounce respects close contests, street distance, the 40% limit and all seats',()=>{
  const g=race(4)
  put(g.girls[1],-4)
  put(g.girls[0],-44)
  put(g.girls[2],-24)
  put(g.girls[3],1,3,4,5)
  g.sweetHit(1)
  assert.equal(g.crown.x,-12)
  for(const x of [-19,-51]){
    const g=race(4)
    put(g.girls[1],-4)
    put(g.girls[0],x===-19?-46:-50)
    put(g.girls[2],x)
    put(g.girls[3],1,3,4,5)
    g.sweetHit(1)
    assert.equal(g.frame().bounce,undefined)
    assert.equal(g.crown.x,-4)
  }
})
test('jump sites put the two closest runners within reach at comparable times',()=>{
  const g=race()
  put(g.girls[1],-40);put(g.girls[0],40)
  g.time=25;tick(g)
  const [a,b]=g.girls.map((p,i)=>distance(p,g.landing)/(g.speed*(i===g.holder?.93:1.11)))
  assert.ok(Math.abs(a-b)<1,[a,b].join())
  assert.ok(Math.max(a,b)<4.8)
})
test('repeated same-tick pickups rotate fairly even between subsets of runners',()=>{
  for(const count of [2,3,4]){
    const g=race(count)
    const all=g.seats
    // A simultaneous power-up draw does not spend a crown tie.
    assert.equal(g.draw(all),g.tie)
    const first=all.map(()=>g.winner(all))
    assert.equal(first[0],g.tie)
    assert.equal(new Set(first).size,count)
    assert.equal(g.winner(all),g.tie)
    const a=g.winner([0,1]),b=g.winner([0,1])
    assert.notEqual(a,b)
  }
})
test('Dash guidance uses actual turns, timing, guards and road connectivity without altering play',()=>{
  const g=race(),me=g.girls[0],rival=g.girls[1]
  const tip=()=>g.frame().players[0].dashTip
  assert.equal(tip(),'steal')
  rival.shield=3;assert.equal(tip(),'shield')
  g.crownLock=2;assert.equal(tip(),'lock')
  g.crownLock=.1;rival.shield=.1;assert.equal(tip(),'steal')
  put(rival,-70);assert.equal(tip(),'close')
  put(rival,0,15,1,3);put(me,-15)
  assert.equal(tip(),'close')
  me.moving=true
  g.input(0,swipe(0,1))
  const before=JSON.stringify(g.girls)
  assert.equal(tip(),'steal')
  assert.equal(JSON.stringify(g.girls),before)
  g.input(0,{type:'dash'});tick(g,48)
  assert.equal(g.holder,0)
  const other=race()
  put(other.girls[0],1);put(other.girls[1],1,3,4,5)
  assert.equal(other.frame().players[0].dashTip,'close')
  put(other.pieces[0],12);other.pieces[0].rest=0
  assert.equal(other.frame().players[0].dashTip,'smash')
  assert.equal(race(2,'apocalypse').frame().players[0].dashTip,undefined)
})
test('the computer can line up an interception along the visible street',()=>{
  const g=race()
  g.girls[1].moving=true
  const bot=new Bot(g,0,()=>.12),moves=[]
  const input=g.input.bind(g)
  g.input=(i,m)=>{moves.push(m);input(i,m)}
  for(let n=0;n<14;n++){bot.update(.025);tick(g)}
  assert.equal(moves[0].type,'go')
  assert.ok(moves[0].x>g.girls[0].x)
})

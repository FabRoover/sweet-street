import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {Roads} from '../build/shared/roads.js'
import {Bot} from '../build/shared/bot.js'
import {Director} from '../build/shared/reel.js'
import {recordedRace,replayFinish,validRun} from '../build/shared/record.js'
import {groundPoint,relief} from '../build/shared/relief.js'
import {toScreen} from '../build/shared/play.js'

// A two-leg bridge crosses a separate road exactly at (0,0). To get
// underneath you must follow the street around the eastern block.
const town={nodes:[[-90,0],[0,0],[90,0],[90,90],[0,90],[0,-90],[-160,0],[160,0]].map(([x,y])=>({x,y})),
  edges:[{a:0,b:1,bridge:true},{a:1,b:2,bridge:true},{a:2,b:3},{a:3,b:4},
    {a:4,b:5},{a:6,b:0},{a:2,b:7}],radius:225}
const up=(x=0)=>({x,y:0,a:x>0?1:0,b:x>0?2:1})
const down=(y=0)=>({x:0,y,a:4,b:5})
const put=(p,q)=>Object.assign(p,q,{moving:false,path:[],rest:0})
function race(mode='chaos',count=2){
  const g=new Chase(town,()=>.36,count,mode)
  g.time=4;g.schedule=[];g.nextHunt=150
  for(const p of [...g.pieces,...g.prizes])p.rest=300
  for(const [i,p] of g.girls.entries())put(p,i?down(15*(i-1)):up(-4))
  g.holder=g.team?-1:0
  return g
}
const tick=(g,n=1)=>{for(let i=0;i<n;i++)g.step(.025)}
function power(g,kind,who=0){
  g.girls[who].queue.push(kind)
  g.input(who,{type:'power'})
}

test('index zero, reverse, lower tap, approach and crossing all keep the correct deck',()=>{
  const r=new Roads(town),shape=relief(town)
  assert.equal(r.index(1,0),0)
  const deck=r.nearest({x:0,y:0,road:0})
  assert.equal(deck.road,0)
  assert.ok(shape.at(deck)>3)
  assert.equal(shape.at(r.nearest({x:0,y:0})),0)
  assert.equal(r.nearest({x:0,y:0}).a,4)
  assert.equal(r.nearest({x:.4,y:0,road:4}).a,4)
  assert.equal(shape.at(r.nearest({x:-90,y:0,road:0})),0)
  assert.equal(r.within(up(),down(),52),false)
  assert.equal(r.within(up(-3),up(3),6.5),true)
  assert.deepEqual(r.corners(r.point(6,0,.9),r.point(2,7,.2)),
    [{x:-90,y:0},{x:0,y:0,road:0},{x:90,y:0,road:1}])
})

test('aiming directly under a landing is distinct from tapping its gold marker',()=>{
  const g=race('classic')
  g.time=26;g.landing=up()
  const landing=g.frame().landing
  assert.equal(landing.road,0)
  g.input(1,{type:'go',x:0,y:0,road:4})
  assert.equal(g.girls[1].waitAt,undefined)
  g.input(1,{type:'go',...landing})
  assert.ok(g.girls[1].path.length>0)
  assert.equal(g.frame().players[1].ready,undefined)
  g.input(0,{type:'go',...landing})
  tick(g,20)
  assert.equal(g.frame().players[0].ready,true)
  assert.equal(g.frame().players[1].ready,undefined)
  tick(g,148)
  assert.equal(g.holder,0)
  assert.equal(g.events.find(e=>e.what==='jump').at.road,0)
})

test('the crown, runner and turn arrows track road changes without altering speed or score',()=>{
  const g=race('classic')
  g.girls[0].moving=true
  g.input(0,{type:'turn',...toScreen(1,0)})
  const original=g.frame()
  assert.deepEqual(original.players[0].turn.map(p=>p.road),[0,1,undefined])
  tick(g,40)
  const f=g.frame()
  assert.equal(f.crown.road,1)
  assert.equal(f.players[0].road,1)
  assert.equal(f.players[0].score,1)
  assert.equal(f.players[0].x,-4+.93*17)
  tick(g,240)
  const after=g.frame()
  assert.equal(after.players[0].score,7)
  assert.ok(after.players[0].x>90)
  assert.ok(!('road' in after.players[0])&&!('road' in after.crown))
  assert.equal(original.crown.road,0)
})

test('a Dash, hit, prize, peel, fruit and Vacuum cannot connect through the deck',()=>{
  const g=race('chaos',4)
  const sweet=put(g.pieces[0],up())
  const fruit=put(g.pieces.find(p=>p.kind==='apple'),up())
  put(g.prizes[0],up())
  const runner=g.girls[1]
  g.girls[0].immune=2
  power(g,'banana')
  power(g,'vacuum',1)
  g.input(1,{type:'dash'})
  tick(g)
  const f=g.frame()
  assert.equal(f.holder,0)
  assert.equal(f.pieces[0].road,0)
  assert.equal(f.peels[0].road,0)
  assert.equal(f.powers[0].road,0)
  assert.equal(runner.queue.length,0)
  assert.equal(runner.boost,0)
  assert.equal(runner.stun,0)
  assert.equal(runner.peelsCleared,undefined)
  assert.equal(sweet.rest,0)
  // The upper runner eats the apple and collects the prize normally.
  assert.equal(f.players[0].boost,4)
  assert.ok(fruit.rest>0)
  assert.equal(g.events.find(e=>e.what==='collect').at.road,0)
  g.holder=-1;g.crown=up()
  put(g.girls[0],up(-70))
  tick(g)
  assert.equal(g.holder,-1)
})

test('no false rescues, high fives or hits when runners pass on separate levels',()=>{
  const g=race('apocalypse')
  for(const p of g.girls)p.moving=true
  tick(g)
  assert.equal(g.frame().team.cheer,undefined)
  g.team.jelly={seat:0,until:g.time+4}
  g.girls[0].stun=4
  g.input(1,{type:'dash'})
  tick(g)
  assert.ok(g.team.jelly)
  put(g.girls[1],up(-3))
  tick(g)
  const f=g.frame()
  assert.equal(f.team.jelly,undefined)
  assert.equal(f.team.cheer.road,0)
  assert.equal(f.team.cheer.kind,'Jelly Rescue')
})

test('summons, boss lanes, juice, rain, bounce effects and replay frames retain the deck',()=>{
  const g=race()
  power(g,'clones')
  assert.ok(g.frame().doubles.every(p=>p.road===0))
  g.schedule=[{kind:'rain',starts:4,ends:14}]
  tick(g)
  assert.equal(g.frame().rain[0].road,0)
  put(g.girls[1],up(26))
  g.sweetHit(0)
  const f=g.frame()
  assert.deepEqual(f.bounce.path.map(p=>p.road),[0,0,1])
  assert.equal(f.crown.road,1)
  assert.equal(f.events.at(-1).at.road,1)
  const b=g.monster('ice',up(-30),1)
  g.telegraph(b,1.5)
  assert.deepEqual(b.lane.map(p=>p.road),[0,0,1])
  const d=new Director()
  d.capture(f)
  tick(g,40)
  const shot=d.clip.frames[0]
  assert.equal(shot.crown.road,1)
  assert.equal(shot.players[0].road,0)
  assert.equal(shot.events.at(-1).at.road,1)
  const t=race('apocalypse')
  t.team.lives--
  t.restore(0,1,up())
  assert.equal(t.frame().team.energy[0].road,0)
})

test('a bot targets the actual bridge marker even when the closer street is directly underneath',()=>{
  const g=race('classic')
  g.time=26;g.landing=up()
  const bot=new Bot(g,0,()=>.22)
  let goal
  const input=g.input.bind(g)
  g.input=(i,m)=>{if(m.type==='go')goal=m;input(i,m)}
  bot.update(.5)
  assert.equal(goal.road,0)
  tick(g,20)
  assert.equal(g.frame().players[0].ready,true)
})

test('arrows and swipes use the visible slope while legacy turns stay flat and hills never cost speed',()=>{
  const hill={nodes:[{x:-120,y:0},{x:0,y:0},{x:100,y:0},{x:100,y:-24}],
    edges:[{a:0,b:1},{a:1,b:2},{a:1,b:3}],radius:225,
    scenery:{terrain:{size:2,heights:[-70,70,-70,70]}}}
  const visible=groundPoint(hill.nodes[2],relief(hill).height)
  for(const projected of [false,true]){
    const g=new Chase(hill,()=>.4)
    g.time=1;g.holder=0;g.nextHunt=100
    for(const p of g.pieces)p.rest=300
    const me=put(g.girls[0],up(-5))
    g.input(0,{type:'turn',...visible,...(projected?{relief:true}:{})})
    const expected=projected?2:3
    assert.deepEqual(g.frame().players[0].turn.at(-1),hill.nodes[expected])
    tick(g,40)
    assert.equal(me.b,expected)
    assert.ok(Math.abs(5+Math.hypot(me.x,me.y)-g.speed*.93)<1e-6)
    assert.equal(me.score,1)
    assert.equal(g.time,2)
  }
  const r=new Roads(town),local=r.direction(0,1)
  // On a bridge the two endpoints can be at similar heights, but the
  // visible ramp at the junction still climbs steeply.
  assert.ok(local.y<toScreen(90,0).y-10)
})

test('malformed edge ids are rejected and a complete recorded crossing reproduces exactly',async()=>{
  const g=race('classic'),seat=0,seed=134
  for(const road of [-1,1.3,NaN,Infinity,null,'0',town.edges.length]){
    const intent={type:'go',x:0,y:0,road}
    g.input(0,intent)
    assert.equal(g.girls[0].moving,false)
    const invalid={seat,seed,moves:[[0,intent]]}
    assert.equal(validRun(invalid,town.edges.length),false)
    await assert.rejects(replayFinish(town,invalid),/Invalid recording/)
  }
  const recording={seat,seed,moves:[[0,{type:'go',x:0,y:0,road:0}],
    [400,{type:'turn',x:1,y:0,relief:true}],
    [800,{type:'go',x:0,y:0,road:4}],[1600,{type:'go',x:60,y:0,road:1}],
    [2100,{type:'go',x:-50,y:0}]]}
  const {match,step}=recordedRace(town,seat,seed)
  assert.ok(validRun(recording,town.edges.length))
  for(let t=0;!match.done;t++){
    for(const [at,move] of recording.moves)if(t===at)match.input(seat,move)
    step()
  }
  assert.deepEqual(await replayFinish(town,JSON.parse(JSON.stringify(recording))),match.frame())
})

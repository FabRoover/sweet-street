import test from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {recordedRace,replayFinish} from '../build/shared/record.js'
import {boardPoints} from '../build/shared/scores.js'
import {distance,Roads} from '../build/shared/roads.js'
import {alongRoads,destination,invitation,StreetVisits,trail} from '../build/shared/trips.js'
import {zoneRadius,infestationRadius} from '../build/shared/play.js'
import town from '../server/maps-example.json' with {type:'json'}

const street={radius:225,nodes:[{x:-225,y:0},{x:225,y:0}],edges:[{a:0,b:1,name:'Market Street'}],
  landmarks:[{x:90,y:8,kind:'museum',name:'Museum'}]}
const seeded=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
const advance=(g,duration)=>{for(let i=0;i<Math.round(duration*40);i++)g.step(.025)}
const point=x=>({a:0,b:1,x,y:0})
const put=(p,x)=>Object.assign(p,point(x),{moving:false,path:[]})
function game(mode,start=0,count=2){
  const g=new Chase(street,seeded(34),count,mode)
  g.time=start;g.schedule=[];g.nextHunt=Infinity
  for(const [i,p] of g.girls.entries())put(p,-8*i)
  for(const item of [...g.pieces,...g.prizes])item.rest=Infinity
  return g
}
test('first delivery bonuses work independently for every player, once per pool, with immutable replay frames',()=>{
  const g=game('ducks',1,4),d=g.ducks
  d.loose=[]
  const first=g.frame()
  for(const [pool,delta] of [[0,3],[0,1],[1,3],[1,1]]){
    for(const [i,p] of g.girls.entries()){
      const before=p.score
      put(p,d.pools[pool].x)
      d.lines[i].push({...point(p.x),id:i,wildUntil:0,facing:0})
      d.resolve(g.time)
      const e=g.events.filter(e=>e.what==='deliver').at(-1)
      assert.equal(p.score-before,delta)
      assert.equal(e.points,delta)
      assert.equal(!!e.poolBonus,delta===3)
      assert.equal(e.gold,undefined)
      assert.equal(g.frame().flock.poolBonus[i][pool],false)
    }
  }
  assert.ok(first.flock.poolBonus.every(row=>row.every(Boolean)))
  assert.ok(g.girls.every(p=>p.score===8))
})

test('a gathering and a gold expedition use actual loose ducks and release the marker at pickup',()=>{
  const g=game('ducks'),d=g.ducks
  const ids=()=>[...d.loose,...d.lines.flat()].map(p=>p.id).sort((a,b)=>a-b)
  const all=ids()
  for(const [starts,kind] of [[10,'gather'],[30,'gold']]){
    g.time=starts-.025
    for(const bird of d.loose)put(bird,165)
    advance(g,.025)
    const f=g.frame()
    assert.equal(f.trip.kind,kind)
    assert.equal(f.trip.starts,starts)
    assert.ok(f.flock.loose.some(p=>distance(f.trip,p)<.01&&!!p.gold===(kind==='gold')))
    const group=d.loose.filter(b=>distance(b,f.trip)<34&&!!b.gold===(kind==='gold'))
    assert.equal(group.length,kind==='gold'?1:5)
    g.input(0,{type:'go',...f.trip})
    for(let i=0;i<400&&g.journey;i++)advance(g,.025)
    assert.equal(g.frame().trip,undefined)
    assert.deepEqual(ids(),all)
    assert.ok(g.events.some(e=>e.what==='follow'&&!!e.gold===(kind==='gold')))
    put(g.girls[0],0)
  }
})

test('a chest adds two powers behind existing ones once, including a simultaneous arrival',()=>{
  const g=game('chaos',12.975,4)
  for(const p of g.girls)p.queue=['bubble']
  advance(g,.025)
  const {trip}=g.frame()
  assert.equal(trip.kind,'chest')
  for(const p of g.girls)put(p,trip.x)
  advance(g,.5)
  const rewards=g.events.filter(e=>e.what==='travel')
  assert.equal(rewards.length,1)
  const q=g.girls[rewards[0].who].queue
  assert.equal(q.length,3)
  assert.equal(q[0],'bubble')
  assert.equal(g.girls.flatMap(p=>p.queue).length,6)
  assert.equal(g.frame().trip,undefined)
})

test('the golden zone doubles only actual possession in range for exactly 15 seconds',()=>{
  const g=game('chaos',33.975)
  g.holder=0
  advance(g,.025)
  const trip=g.frame().trip
  assert.equal(trip.kind,'zone')
  assert.equal(trip.ends-trip.starts,15)
  const p=g.girls[0]
  p.score=0
  put(p,trip.x+zoneRadius+1)
  advance(g,1)
  assert.equal(p.score,1)
  g.input(0,{type:'go',...trip})
  advance(g,2)
  assert.ok(g.frame().trip.active)
  assert.equal(g.frame().players[0].ready,undefined)
  assert.ok(distance(p,trip)<.01)
  const score=p.score
  advance(g,12)
  assert.equal(g.frame().trip,undefined)
  assert.equal(p.score,score+24)
  advance(g,1)
  assert.equal(p.score,score+25)
  assert.ok(distance(p,trip)>10)
})

test('perfect uninterrupted Chaos possession can only earn bonus seconds from the gold street',()=>{
  for(const pace of [.5,.8,1.5]){
    const g=game('chaos')
    g.setSpeed(pace)
    for(let tick=0;tick<4800;tick++){
      // Force possession even through all three normally unscored crown flights.
      g.holder=0
      if(g.journey)put(g.girls[0],g.journey.target.x)
      advance(g,.025)
    }
    assert.equal(g.time,120)
    assert.equal(g.girls[0].score,120+15)
    assert.equal(boardPoints(g.frame(),0),13500)
  }
})

test('later Chaos jumps use fresh contested streets, early stable previews, and the same 30 second clock',()=>{
  const g=game('chaos')
  g.holder=0
  const marked=[]
  for(const [starts,warning] of [[25,5],[53,7],[83,7]]){
    advance(g,starts-.025-g.time)
    assert.equal(g.frame().landing,undefined)
    advance(g,.025)
    const f=g.frame()
    assert.equal(f.jump,warning)
    assert.equal(f.jumpWarning??5,warning)
    assert.ok(f.landing&&g.girls.every((p,i)=>g.roads.within(p,g.landing,g.speed*warning*(i===g.holder?.93:1.11))))
    marked.push(f.landing)
    advance(g,warning-.025)
    assert.deepEqual(g.frame().landing,f.landing)
    advance(g,.025)
    assert.deepEqual(g.frame().crown,f.landing)
    assert.equal(g.time,starts+warning)
  }
  assert.equal(new Set(marked.map(p=>p.x)).size,3)
})

test('a picnic is a road trail of three actual snacks, shared and consumed only once',()=>{
  const g=game('apocalypse',5.975)
  g.team.lives--
  advance(g,.025)
  const f=g.frame(),items=f.trip.trail
  assert.equal(f.trip.kind,'picnic')
  assert.equal(items.length,3)
  for(const [i,p] of items.entries()){
    assert.ok(f.pieces.find(q=>!q.hidden&&distance(p,q)<.01))
    put(g.girls[i%2],p.x)
    advance(g,.025)
    assert.equal(g.team.snacks,i+1)
  }
  assert.ok(g.girls[0].shield&&g.girls[1].boost)
  assert.equal(g.frame().trip,undefined)
  advance(g,5)
  assert.equal(g.team.snacks,3)
  assert.equal(items.length,3)
  assert.ok(g.picnic.every(p=>!Number.isFinite(p.rest)))
})

test('real landmarks are scenery without a marker, reward, heal or team speed burst in any mode',()=>{
  for(const [mode,starts] of [['ducks',50],['chaos',103],['apocalypse',36]]){
    const g=game(mode,starts-.025)
    g.looseAt=Infinity
    if(g.team){g.team.lives--;g.team.wave=2}
    if(g.ducks)g.ducks.loose=[]
    advance(g,.025)
    assert.equal(g.frame().trip,undefined)
    put(g.girls[1],90);advance(g,.025)
    put(g.girls[0],90);advance(g,.025)
    assert.ok(!g.events.some(e=>e.what==='travel'))
    assert.equal(g.team?.snacks??0,0)
    assert.ok(g.girls.every(p=>!p.boost&&!p.score))
    assert.equal(g.frame().trip,undefined)
  }
})

test('only mode objectives appear throughout a race and across repeating survival waves',()=>{
  const stops=(mode,duration)=>{
    const kinds=new Set()
    for(let t=0;t<duration;t++){
      const goal=invitation(mode,t)
      if(goal)kinds.add(goal.kind)
    }
    return kinds
  }
  assert.deepEqual(stops('ducks',120),new Set(['gather','gold']))
  assert.deepEqual(stops('chaos',120),new Set(['chest','zone']))
  assert.deepEqual(stops('apocalypse',30*50),new Set(['picnic','escape','infestation']))
  for(const wave of [1,3,9,17])assert.equal(invitation('apocalypse',30*(wave-1)+6)?.kind,'picnic')
  for(const wave of [5,10,15,25])assert.equal(invitation('apocalypse',30*(wave-1)+8)?.kind,'escape')
})

test('a boss makes a visible, hittable road escape without changing health or jumping across the map',()=>{
  const g=game('apocalypse',119.975)
  advance(g,.025)
  for(const o of g.pieces)o.rest=Infinity
  for(let i=0;i<600&&!g.journey;i++)advance(g,.025)
  const f=g.frame(),b=g.bosses[0]
  assert.equal(f.trip.kind,'escape')
  assert.equal(f.bosses[0].escaping,true)
  assert.ok(!f.bosses[0].lane&&distance(f.trip,b)>35)
  advance(g,.025)
  assert.ok(distance(f.bosses[0],b)>0&&distance(f.bosses[0],b)<1)
  assert.equal(b.hp,b.max)
  put(g.girls[0],b.x)
  g.input(0,{type:'dash'});advance(g,.025)
  assert.equal(b.hp,b.max-1)
  advance(g,f.trip.warningUntil-g.time+.05)
  assert.ok(distance(b,f.trip)<.01)
  assert.equal(g.frame().bosses[0].escaping,undefined)
})

test('an infestation warns before redirecting sweets, marks an exit and skips boss and disaster waves',()=>{
  const g=game('apocalypse',185.975)
  g.team.wave=7
  advance(g,.025)
  const f=g.frame()
  assert.equal(f.trip.kind,'infestation')
  assert.ok(f.trip.warningUntil-g.time>=5)
  assert.ok(distance(f.trip,f.trip.danger)>infestationRadius)
  const me=g.girls[0]
  g.input(0,{type:'go',...f.trip})
  advance(g,f.trip.warningUntil-g.time)
  assert.ok(distance(me,f.trip.danger)>infestationRadius)
  const aimed=[]
  g.follow=(p,target)=>aimed.push(target)
  for(const o of g.pieces.filter(p=>p.enemy))o.rest=0
  g.hunt()
  assert.ok(aimed.filter(p=>p===g.journey.danger).length>=3)
  for(const t of [155,160,170,225,340])assert.notEqual(invitation('apocalypse',t)?.kind,'infestation')
})

test('targets and snack trails follow reachable roads at bridges and ignore disconnected fragments',()=>{
  const r=new Roads({nodes:[{x:0,y:0},{x:50,y:0},{x:50,y:50},{x:55,y:15},{x:110,y:15}],
    edges:[{a:0,b:1,bridge:true},{a:1,b:2},{a:3,b:4}],radius:200})
  const start=r.point(0,1,0),finish=r.point(1,2,.2)
  const points=trail(r,start,finish,3,12).map(p=>r.position(p))
  assert.deepEqual(points,[{x:36,y:0,road:0},{x:48,y:0,road:0},{x:50,y:10}])
  for(const speed of [8,15,26]){
    const d=destination(r,[start],speed,new StreetVisits(),invitation('ducks',10))
    assert.ok(d.walk<speed*16)
    assert.equal(d.walk,alongRoads(r,start)(d.target))
    assert.ok(d.target.b<3)
  }
})

test('a recorded Chaos race with travel taps and speed changes matches server verification',async()=>{
  const {match,step}=recordedRace(town,0,288,'chaos')
  const run={seed:288,seat:0,game:'chaos',paces:[[0,.8],[1000,1.4]],moves:[],ticks:0}
  let last
  for(let n=0;n<4920;n++){
    if(n===0||n===1000)match.setSpeed(n?1.4:.8)
    const trip=match.journey
    if(trip&&trip!==last){
      const {x,y,road}=match.frame().trip
      const action={type:'go',x,y,road}
      match.input(0,action)
      run.moves.push([n,action])
      last=trip
    }
    step()
    run.ticks++
  }
  assert.equal(run.moves.length,2)
  const verified=await replayFinish(town,run)
  assert.deepEqual(verified.players,match.frame().players)
})

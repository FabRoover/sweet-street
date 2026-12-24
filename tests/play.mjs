import test from 'node:test'
import assert from 'node:assert/strict'
import { Chase } from '../build/server/simulation.js'
import { example } from '../build/server/maps.js'
import { distance,Roads } from '../build/shared/roads.js'
import { COUNTDOWN, DURATION, JUMP, JUMP_WARNING, dashBuffer, dashDelay, dashDuration, shieldDuration, fromScreen, names, toScreen } from '../build/shared/play.js'

const junction = {
  nodes: [{ x: -60, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 70 },
    { x: 150, y: 0 }, { x: 60, y: -70 }],
  edges: [
    { a: 0, b: 1, name: 'Middle' }, { a: 1, b: 2, name: 'South' },
    { a: 1, b: 3, name: 'East' }, { a: 1, b: 4, name: 'North' },
  ],
  parks: [], water: [], buildings: [], radius: 225, attribution: 'Fixture',
}
const dt = .025
test('tags and pickups cannot cross a wall between neighbouring streets',()=>{
  const roads=new Roads({nodes:[{x:0,y:0},{x:30,y:0},{x:30,y:3},{x:0,y:3}],
    edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}]})
  assert.equal(roads.within(roads.point(0,1,.5),roads.point(2,3,.5),7),false)
  assert.equal(roads.within(roads.point(0,1,.95),roads.point(2,3,.05),7),true)
})
const step = (game, ticks = 1) => { for (let i = 0; i < ticks; i++) game.step(dt) }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' differs from ' + b)
function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}
function fixture() {
  const game = new Chase(junction, seeded(7))
  // Isolate each rule by keeping all unrelated pieces off the road.
  game.time = 0
  for (const p of game.pieces) p.rest = DURATION + 10
  return game
}
function encounter(game, kind, seat=0) {
  const { x, y, a, b } = game.girls[seat]
  const piece = game.pieces.find(p => p.kind === kind)
  Object.assign(piece, { x, y, a, b, rest: 0, moving: false, path: [] })
  step(game)
  return piece
}
function sweetAt(game,index,x){
  game.nextHunt=DURATION
  const o=game.pieces[index]
  Object.assign(o,{a:0,b:1,x,y:0,moving:false,path:[],rest:0})
  return o
}

test('a pin beside a winding street starts both runners equally close across short segments', () => {
  const town = {
    ...junction,
    nodes: [
      {x:-100,y:6}, {x:-11,y:6}, {x:-4,y:4}, {x:4,y:4}, {x:11,y:5}, {x:160,y:5},
      {x:-100,y:-1}, {x:160,y:-1},
    ],
    edges: [
      ...[0,1,2,3,4].map(a => ({a,b:a+1,name:'Market Lane',width:6})),
      {a:0,b:6}, {a:6,b:7,width:2}, {a:7,b:5},
    ],
  }
  const times = []
  for (const seat of [0,1]) for (const type of ['go','turn']) {
    const game = new Chase(town, seeded(7))
    game.time = 0
    for (const p of game.pieces) p.rest = DURATION + 10
    const p = game.girls[seat], crown = game.crown
    near(crown.x, 0)
    near(crown.y, 4)
    assert.equal(p.street, 'Market Lane')
    assert.ok(game.roads.within(p, crown, 24.0001))
    assert.ok(!game.roads.within(p, crown, 23.9999))
    const aim = type === 'go' ? game.frame().crown : toScreen(crown.x-p.x, crown.y-p.y)
    game.input(seat, {type, ...aim})
    while (game.time < 1.5 && game.holder < 0) step(game)
    assert.equal(game.holder, seat)
    times.push(game.time)
  }
  assert.equal(new Set(times).size, 1)
})

test('an off-centre address on a long road keeps the crown by the pin', () => {
  const town = {...junction,nodes:[{x:-180,y:3},{x:46,y:3}],edges:[{a:0,b:1,name:'High Street'}]}
  const game = new Chase(town,seeded(7))
  near(game.crown.x,0)
  near(game.crown.y,3)
  near(distance(game.girls[0],game.crown),distance(game.girls[1],game.crown))
})

test('screen and world directions round trip for both players',()=>{
  for(const [x,y] of [[1,0],[0,1],[-4,5],[7,-8]]){
    const aim=toScreen(x,y),world=fromScreen(aim.x,aim.y)
    near(world.x,x);near(world.y,y)
  }
})

test('countdown freezes actors but accepts steering, then awards only crown time and stops at 120 s', () => {
  const game = fixture()
  game.time = -COUNTDOWN
  const start = game.frame()
  const [first, second] = game.girls
  near(distance(first, game.crown), distance(second, game.crown))
  game.input(0, { type: 'go', ...start.crown })
  game.input(1, { type: 'dash' })
  step(game, COUNTDOWN / dt)
  assert.equal(game.time, 0)
  assert.deepEqual(game.frame().players, start.players)
  assert.equal(game.holder, -1)
  step(game, 45)
  assert.equal(game.holder, 0)
  assert.equal(game.events[0].what, 'grab')
  first.moving = false
  const previous = first.score
  step(game, 40)
  near(first.score, previous + 1)
  assert.equal(second.score, 0)
  step(game, DURATION / dt)
  const end = game.frame()
  assert.equal(end.time, 120)
  near(first.score+second.score, DURATION - 45 * dt + previous)
  game.input(0, { type: 'dash' })
  step(game, 5)
  assert.deepEqual(game.frame(), end)
})

test('the five-second warning pauses on a drop, then transfers after 30 earned seconds', () => {
  assert.equal(JUMP,30)
  assert.equal(JUMP_WARNING,5)
  const game=fixture()
  Object.assign(game.girls[0],game.crown)
  step(game)
  assert.equal(game.holder,0)
  step(game,(JUMP-JUMP_WARNING)/dt-1)
  assert.equal(game.frame().jump,JUMP_WARNING+dt)
  encounter(game,'candy').rest=DURATION
  assert.equal(game.holder,-1)
  const dropped=game.frame()
  assert.equal(dropped.graceTotal,.18)
  assert.equal(dropped.jump,JUMP_WARNING)
  assert.equal(dropped.players[0].score,25)
  step(game,20)
  assert.equal(game.holder,-1)
  assert.equal(game.jump,dropped.jump)
  while(game.holder<0&&game.time<dropped.time+2)step(game)
  assert.equal(game.holder,0)
  assert.equal(game.frame().jump,JUMP_WARNING)
  step(game,JUMP_WARNING/dt-1)
  assert.equal(game.holder,0)
  assert.equal(game.jump,dt)
  step(game)
  assert.equal(game.holder,1)
  assert.equal(game.girls[0].score,JUMP)
  assert.equal(game.jump,JUMP)
  assert.equal(game.events.at(-1).what,'jump')
  assert.equal(game.frame().graceTotal,2.7)
  assert.ok(game.grace>0)
})

test('a steal or a different runner claiming a loose crown starts a full transfer clock',()=>{
  for(const drop of [false,true]){
    const game=fixture()
    Object.assign(game.girls[0],game.crown)
    step(game)
    step(game,(JUMP-JUMP_WARNING)/dt)
    assert.equal(game.frame().jump,JUMP_WARNING)
    if(drop)encounter(game,'candy').rest=DURATION
    Object.assign(game.girls[1],game.crown)
    while(game.holder!==1&&game.time<26)step(game)
    assert.equal(game.holder,1)
    assert.equal(game.jump,JUMP)
    assert.equal(game.events.at(-1).what,drop?'grab':'steal')
    assert.equal(game.girls[1].tags,drop?0:1)
  }
})

test('three automatic transfers split two minutes equally and there is no jump on the whistle',()=>{
  const game=fixture()
  game.holder=game.lastHolder=0
  for(let cycle=0;cycle<4;cycle++){
    step(game,(JUMP-JUMP_WARNING)/dt)
    assert.equal(game.jump,JUMP_WARNING)
    assert.equal(game.holder,cycle%2)
    step(game,JUMP_WARNING/dt)
    assert.equal(game.time,(cycle+1)*30)
  }
  assert.equal(game.time,120)
  assert.deepEqual(game.girls.map(p=>p.score),[60,60])
  assert.deepEqual(game.events.map(e=>[e.what,e.who]),[['jump',1],['jump',0],['jump',1]])
  assert.equal(game.holder,1)
  assert.equal(game.jump,0)
})

test('a fractional tick crossing a transfer awards time to both wearers',()=>{
  const game=fixture()
  game.holder=game.lastHolder=0
  step(game,JUMP/dt-1)
  game.step(.01)
  game.step(.025)
  assert.equal(game.holder,1)
  assert.deepEqual(game.girls.map(p=>p.score),[30,.01])
  assert.equal(game.jump,29.99)
})

test('simultaneous pickups have a single winner, with protected periods between steals in either direction', () => {
  const game = fixture()
  assert.equal(game.frame().graceTotal,0)
  for (const p of game.girls) Object.assign(p, game.crown)
  step(game)
  const winner = game.holder
  assert.equal(winner, game.tie)
  assert.equal(game.frame().graceTotal,2.35)
  step(game, 92)
  assert.equal(game.holder, winner)
  assert.equal(game.frame().graceTotal,2.35)
  assert.equal(game.frame().grace,.05)
  step(game, 4)
  assert.equal(game.holder, 1 - winner)
  assert.equal(game.frame().graceTotal,2.7)
  step(game, 100)
  assert.equal(game.holder, 1 - winner)
  step(game, 12)
  assert.equal(game.holder, winner)
  assert.deepEqual(game.events.map(e => e.what), ['grab', 'steal', 'steal'])
  near(game.girls[0].score + game.girls[1].score, game.time - dt)
})

test('fruit gives a temporary speed increase and returns to play after collection', () => {
  for (const fruit of ['apple', 'berry']) {
    const game = fixture()
    const p = game.girls[0]
    const piece = encounter(game, fruit)
    assert.equal(p.boost, 4)
    assert.equal(game.frame().pieces[game.pieces.indexOf(piece)].hidden, true)
    game.input(0, { type: 'go', x: -50, y: 0 })
    const start = p.x
    step(game, 20)
    assert.ok(start - p.x > game.speed * 1.11 * .5)
    p.moving = false
    step(game, 142)
    assert.equal(p.boost, 0)
    assert.ok(piece.rest <= 0)
    near(distance(piece, game.roads.nearest(piece)), 0)
  }
})

test('veg absorbs one sweet, brief immunity prevents double hits, next hit stuns and drops the crown', () => {
  for (const [veg, sweet] of [['carrot', 'choco'], ['broccoli', 'candy']]) {
    const game = fixture()
    const [p, other] = game.girls
    game.holder = 0
    encounter(game, veg)
    assert.ok(p.guard)
    assert.equal(game.frame().players[0].shield,shieldDuration)
    const piece = encounter(game, sweet)
    assert.ok(!p.guard && p.stun === 0 && p.immune > 0)
    assert.equal(game.frame().players[0].shield,0)
    assert.equal(game.holder, 0)
    encounter(game, sweet)
    assert.equal(p.stun, 0)
    piece.rest = 20
    step(game, 90)
    encounter(game, 'apple')
    encounter(game, sweet)
    assert.ok(p.stun > 0)
    assert.equal(p.boost, 0)
    assert.equal(game.holder, -1)
    near(distance(p, game.crown), 0)
    assert.deepEqual(game.events.map(e => e.what), ['veg', 'save', 'fruit', 'drop'])
    const before = { x: p.x, y: p.y }
    game.input(0, { type: 'dash' })
    game.input(0, { type: 'go', x: 60, y: 0 })
    Object.assign(other, game.crown)
    step(game, 10)
    near(distance(p, before), 0)
    assert.equal(p.burst, 0)
    assert.equal(game.holder, 1)
    step(game, 42)
    assert.ok(distance(p, before) > 0)
  }
})

test('vegetables renew one twelve-second shield that expires exactly on time',()=>{
  assert.equal(shieldDuration,12)
  for(const seat of [0,1]){
    const game=fixture(), p=game.girls[seat]
    encounter(game,'carrot',seat).rest=DURATION
    step(game,5/dt)
    assert.equal(game.frame().players[seat].shield,7)
    encounter(game,'broccoli',seat).rest=DURATION
    assert.equal(p.shield,12)
    step(game,shieldDuration/dt-1)
    assert.equal(p.shield,dt)
    assert.equal(p.guard,true)
    encounter(game,'choco',seat)
    assert.equal(game.frame().players[seat].shield,0)
    assert.equal(p.guard,false)
    assert.ok(p.stun>0)
    assert.equal(game.events.at(-1).what,'hit')
  }
})

test('tap routing, screen-relative turns, reversing, dash cooldown and invalid input', () => {
  const game = fixture()
  const p = game.girls[0]
  for (const bad of [null, { type: 'go', x: 1e8, y: 0 }, { type: 'turn', x: NaN, y: 1 }]) {
    game.input(0, bad)
  }
  assert.ok(!p.moving)
  game.input(0, { type: 'go', x: 63, y: 35 })
  step(game, 200)
  assert.equal(p.street, 'South')
  assert.ok(p.y > 0)
  near(p.x, 60)
  const north = toScreen(0, -10)
  near(fromScreen(north.x, north.y).y, -10)
  game.input(0, { type: 'turn', ...north })
  step(game, 35)
  assert.equal(p.street, 'North')
  assert.ok(p.y < 0)
  game.input(0, { type: 'dash' })
  assert.equal(p.cooldown, dashDelay)
  const start = p.y
  step(game, 10)
  assert.ok(start - p.y > game.speed * 2 * .25)
  const remaining = p.cooldown
  game.input(0, { type: 'dash' })
  assert.equal(p.cooldown, remaining)
  step(game, dashDelay / dt - 11)
  assert.equal(p.cooldown,dt)
  game.input(0,{type:'dash'})
  assert.equal(p.cooldown,dt)
  step(game)
  assert.equal(p.cooldown,dashDelay)
  assert.equal(p.burst,dashDuration)
  game.input(0, { type: 'dash' })
  assert.equal(p.cooldown, dashDelay)
  assert.equal(game.events.filter(e => e.what === 'dash').length, 2)
})

test('both girls can dash from a standstill for 1.5 s, including a fractional last tick', () => {
  assert.equal(dashDuration,1.5)
  assert.equal(dashDelay,5)
  assert.equal(dashBuffer,.2)
  for(const seat of [0,1]){
    const game=fixture(), p=game.girls[seat]
    assert.deepEqual([names[seat],p.kind],seat===0?['Clara','curl']:['Eloise','bob'])
    // Keep the crown off the run-up so no mid-sprint speed change occurs.
    game.crown=game.roads.point(1,3,.95)
    const start={...p}
    assert.equal(p.moving,false)
    game.input(seat,{type:'dash'})
    step(game,dashDuration/dt-1)
    game.step(.01)
    assert.equal(p.burst,.015)
    near(distance(start,p),game.speed*1.11*2.25*1.485)
    step(game)
    assert.equal(p.burst,0)
    near(distance(start,p),game.speed*1.11*(2.25*dashDuration+.01))
    assert.equal(p.cooldown,dashDelay-1.51)
    assert.equal(game.girls[1-seat].cooldown,0)
  }
})

test('a dash clears every sweet in reach, keeps the crown and shield, and reports each impact',()=>{
  for(const seat of [0,1]){
    const game=fixture(), p=game.girls[seat]
    game.holder=game.lastHolder=seat
    Object.assign(p,game.roads.point(0,1,.15))
    Object.assign(game.girls[1-seat],game.roads.point(0,1,.97))
    encounter(game,'carrot',seat).rest=DURATION
    p.immune=2.2
    const xs=[-48.4,-30,-30,-11]
    const sweets=xs.map((x,j)=>sweetAt(game,j,x))
    game.input(seat,{type:'dash'})
    // This first sweet would be out of reach after a single movement tick.
    assert.equal(sweets[0].rest,4)
    step(game,32)
    assert.equal(game.holder,seat)
    assert.equal(p.stun,0)
    assert.equal(p.guard,true)
    assert.equal(p.shield,shieldDuration-.8)
    assert.equal(p.immune,1.4)
    assert.ok(game.frame().pieces.slice(0,4).every(o=>o.hidden))
    const smashes=game.frame().events.filter(e=>e.what==='smash')
    assert.deepEqual(smashes.map(e=>[e.who,e.at,e.sweet]),
      sweets.map((s,i)=>[seat,{x:xs[i],y:0},s.kind]))
    // The defeated sweet is hidden for four seconds, then respawns.
    p.moving=false
    step(game,4/dt-33)
    assert.equal(sweets[0].rest,dt)
    step(game)
    assert.equal(game.frame().pieces[0].hidden,false)
    assert.deepEqual(smashes[0].at,{x:xs[0],y:0})
  }
})

test('the final movement tick still smashes, the next tick is vulnerable',()=>{
  const game=fixture(), p=game.girls[0]
  game.crown=game.roads.point(1,3,.95)
  Object.assign(p,game.roads.point(0,1,.1))
  Object.assign(game.girls[1],game.roads.point(0,1,.97))
  const finish=p.x+game.speed*1.11*2.25*dashDuration
  const last=sweetAt(game,0,finish+6.25), after=sweetAt(game,1,finish+6.7)
  game.input(0,{type:'dash'})
  step(game,dashDuration/dt-1)
  assert.equal(last.rest,0)
  step(game)
  assert.equal(last.rest,4)
  assert.equal(after.rest,0)
  assert.equal(p.burst,0)
  assert.equal(p.stun,0)
  step(game)
  assert.ok(p.stun>0)
  assert.deepEqual(game.events.map(e=>e.what),['dash','smash','hit'])
})

test('either runner smashing a shared sweet takes priority over ordinary damage',()=>{
  for(const seat of [0,1]){
    const game=fixture()
    game.crown=game.roads.point(1,3,.95)
    Object.assign(game.girls[seat],game.roads.point(0,1,.44))
    Object.assign(game.girls[1-seat],game.roads.point(0,1,.5))
    const sweet=sweetAt(game,1,0)
    game.input(seat,{type:'dash'})
    assert.equal(sweet.rest,0)
    step(game)
    assert.equal(sweet.rest,4)
    assert.ok(game.girls.every(g=>g.stun===0))
    assert.deepEqual(game.events.map(e=>[e.what,e.who]),[['dash',seat],['smash',seat]])
  }
})

test('a nearby sweet on the other side of a wall survives a dash',()=>{
  const game=new Chase({...junction,
    nodes:[{x:-60,y:0},{x:60,y:0},{x:60,y:3},{x:-60,y:3}],
    edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}]},seeded(7))
  game.time=0
  for(const o of game.pieces)o.rest=DURATION
  Object.assign(game.girls[0],game.roads.point(0,1,.25))
  Object.assign(game.girls[1],game.roads.point(0,1,.8))
  const across=sweetAt(game,0,-26)
  Object.assign(across,{a:2,b:3,y:3})
  game.input(0,{type:'dash'})
  step(game,8)
  assert.equal(across.rest,0)
  assert.deepEqual(game.events.map(e=>e.what),['dash'])
})

test('only recent presses survive the countdown and they preserve the latest steering', () => {
  const game=fixture(), [a,b]=game.girls
  game.time=-(dashBuffer+dt)
  game.input(0,{type:'dash'})
  step(game)
  game.input(1,{type:'dash'})
  game.input(1,{type:'turn',...toScreen(1,0)})
  game.input(1,{type:'dash'})
  const x=b.x
  step(game,dashBuffer/dt-1)
  assert.equal(b.burst,0)
  step(game)
  assert.equal(game.time,0)
  assert.equal(b.x,x)
  assert.equal(b.burst,dashDuration)
  assert.equal(a.moving,false)
  step(game)
  assert.ok(b.x>x)
  assert.deepEqual(game.events.map(e=>[e.who,e.what]),[[1,'dash']])
})

test('dash waits for both cooldown and stun and only covers the playable part of a split tick', () => {
  const game=fixture(), [a,b]=game.girls
  a.stun=.16
  a.cooldown=.125
  b.cooldown=dashBuffer+dt
  for(const seat of [0,1])game.input(seat,{type:'dash'})
  const x=a.x
  step(game,6)
  assert.equal(a.cooldown,0)
  assert.equal(a.burst,0)
  assert.equal(a.x,x)
  step(game)
  near(a.x-x,game.speed*1.11*2.25*.015)
  near(a.burst,dashDuration-.015)
  near(a.cooldown,dashDelay-.015)
  step(game,4)
  assert.equal(b.cooldown,0)
  assert.equal(b.moving,false)
  assert.deepEqual(game.events.map(e=>[e.who,e.what]),[[0,'dash']])
})

test('a new sweet hit or the final whistle cancels a pending dash', () => {
  for(const hit of [true,false]){
    const game=fixture(), p=game.girls[0]
    if(!hit)game.time=DURATION-.1
    p.cooldown=.1
    game.input(0,{type:'dash'})
    if(hit)encounter(game,'candy')
    step(game,60)
    assert.equal(p.burst,0)
    assert.equal(p.cooldown,0)
    assert.equal(game.events.some(e=>e.what==='dash'),false)
  }
})

test('a loose crown stays on its street until a runner reaches it',()=>{
  const game=fixture(),spot=game.frame().crown
  step(game,160)
  assert.equal(game.holder,-1)
  assert.deepEqual(game.frame().crown,spot)
  game.input(1,{type:'go',...spot})
  step(game,50)
  assert.equal(game.holder,1)
})

test('a tag separates the runners briefly, then both keep their normal speeds even far apart',()=>{
  const game=fixture()
  const [a,b]=game.girls
  game.holder=1
  for(const p of game.girls)Object.assign(p,game.roads.point(0,1,.24),{moving:true})
  step(game)
  assert.equal(game.holder,0)
  assert.equal(a.tags,1)
  step(game,36)
  assert.ok(a.x-b.x>8)
  game.grace=0
  Object.assign(a,game.roads.point(0,1,.72))
  Object.assign(b,game.roads.point(0,1,.12))
  const first=a.x,second=b.x
  step(game,24)
  near(a.x-first,game.speed*.93*24*dt)
  near(b.x-second,game.speed*1.11*24*dt)
})

test('both villains approach their assigned players and unguarded contact costs movement', () => {
  const game = fixture()
  const [choco, candy] = game.pieces
  for (const [p, t] of [[choco, .018], [candy, .982]]) {
    Object.assign(p, game.roads.point(0, 1, t), { rest: 0 })
  }
  const gaps = () => [distance(choco, game.girls[0]), distance(candy, game.girls[1])]
  const start = gaps()
  step(game, 40)
  assert.ok(gaps().every((d, i) => d < start[i]))
  step(game, 60)
  assert.ok(game.girls.every(g => g.stun > 0))
  assert.deepEqual(game.events.map(e => e.what), ['hit', 'hit'])
})

test('full match on the stored neighbourhood keeps every actor on a connected road', async () => {
  const town = await example()
  const game = new Chase(town, seeded(3))
  const rand = seeded(12)
  assert.deepEqual(new Set(game.pieces.map(p => p.kind)),
    new Set(['choco', 'candy', 'apple', 'berry', 'carrot', 'broccoli']))
  for (const p of game.pieces.slice(0, 4)) {
    assert.ok(game.girls.every(g => distance(g, p) > 35))
  }
  for (let n = 0; n <= (COUNTDOWN + DURATION) / dt; n++) {
    if (n % 100 === 0) {
      for (const i of [0, 1]) {
        game.input(i, { type: 'go', x: (rand() * 2 - 1) * town.radius, y: (rand() * 2 - 1) * town.radius })
      }
    }
    step(game)
    for (const p of [...game.girls, ...game.pieces]) {
      assert.ok(game.roads.exits[p.a].some(e => e.to === p.b))
      const a = town.nodes[p.a], b = town.nodes[p.b]
      near(distance(p, a) + distance(p, b), distance(a, b))
    }
  }
  assert.equal(game.time, DURATION)
  assert.ok(game.girls[0].score + game.girls[1].score <= DURATION)
})

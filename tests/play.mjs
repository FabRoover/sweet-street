import test from 'node:test'
import assert from 'node:assert/strict'
import { Chase } from '../build/server/simulation.js'
import { example } from '../build/server/maps.js'
import { distance,Roads } from '../build/shared/roads.js'
import { COUNTDOWN, DURATION, JUMP, dashDelay, fromScreen, toScreen } from '../build/shared/play.js'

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
function encounter(game, kind) {
  const { x, y, a, b } = game.girls[0]
  const piece = game.pieces.find(p => p.kind === kind)
  Object.assign(piece, { x, y, a, b, rest: 0, moving: false, path: [] })
  step(game)
  return piece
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

test('two runners can steer right at the same fork with different cameras', () => {
  const fork = {
    ...junction, nodes: [...junction.nodes, {x:150,y:-45}],
    edges: [...junction.edges, {a:1,b:5,name:'Diagonal'}],
  }
  const game = new Chase(fork,seeded(7))
  game.time = 0
  for (const p of game.pieces) p.rest = DURATION + 10
  for (const p of game.girls) Object.assign(p,game.roads.point(0,1,.98))
  game.input(0,{type:'turn',x:1,y:0,north:true})
  game.input(1,{type:'turn',x:1,y:0})
  step(game,12)
  assert.deepEqual(game.girls.map(p=>p.street),['East','Diagonal'])
  // Taps give a world destination, so the two cameras agree on that target.
  for (const i of [0,1]) game.input(i,{type:'go',x:60,y:-30,north:i===0})
  step(game,24)
  assert.deepEqual(game.girls.map(p=>p.street),['North','North'])
})

test('north-up reversals use map bearings and switching back restores isometric steering', () => {
  const game = fixture()
  const p = game.girls[0]
  p.moving = true
  game.input(0,{type:'turn',x:-1,y:.9,north:true})
  assert.equal(p.b,0)
  game.input(0,{type:'turn',x:1,y:0,north:true})
  assert.equal(p.b,1)
  game.input(0,{type:'turn',x:-1,y:.9})
  assert.equal(p.b,1)
})

test('countdown freezes actors but accepts steering, then awards only crown time and stops at 60 s', () => {
  const game = fixture()
  game.time = -COUNTDOWN
  const start = game.frame()
  const [first, second] = game.girls
  near(distance(first, game.crown), distance(second, game.crown))
  game.input(0, { type: 'go', ...start.crown })
  game.input(1, { type: 'dash' })
  step(game, COUNTDOWN / dt)
  near(game.time, 0)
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
  assert.equal(end.time, 60)
  near(first.score+second.score, DURATION - 45 * dt + previous)
  game.input(0, { type: 'dash' })
  step(game, 5)
  assert.deepEqual(game.frame(), end)
})

test('the crown changes sides after 12 scored seconds even if the wearer drops and reclaims it', () => {
  const game=fixture()
  Object.assign(game.girls[0],game.crown)
  step(game)
  assert.equal(game.holder,0)
  step(game,120)
  encounter(game,'candy').rest=DURATION
  assert.equal(game.holder,-1)
  step(game,55)
  assert.equal(game.holder,0)
  assert.ok(game.frame().jump<9)
  step(game,360)
  assert.equal(game.holder,1)
  near(game.girls[0].score,JUMP)
  assert.equal(game.events.at(-1).what,'jump')
  assert.ok(game.grace>0)
})

test('simultaneous pickups have a single winner, with protected periods between steals in either direction', () => {
  const game = fixture()
  for (const p of game.girls) Object.assign(p, game.crown)
  step(game)
  const winner = game.holder
  assert.equal(winner, game.tie)
  step(game, 92)
  assert.equal(game.holder, winner)
  step(game, 4)
  assert.equal(game.holder, 1 - winner)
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
    const piece = encounter(game, sweet)
    assert.ok(!p.guard && p.stun === 0 && p.immune > 0)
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

test('tap routing, screen-relative turns, reversing, dash cooldown and invalid input', () => {
  const game = fixture()
  // Exercise uncharged dashes in isolation.
  game.stars=[]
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
  step(game, dashDelay / dt)
  game.input(0, { type: 'dash' })
  assert.equal(p.cooldown, dashDelay)
  assert.equal(game.events.filter(e => e.what === 'dash').length, 2)
})

test('five stars recharge a dash and let the runner smash through a sweet',()=>{
  const game=fixture()
  const p=game.girls[0]
  assert.ok(game.stars.length>5)
  game.input(0,{type:'go',x:59,y:0})
  game.input(0,{type:'dash'})
  for(let i=0;i<155&&p.charge<5;i++)step(game)
  assert.equal(p.charge,5)
  assert.equal(p.cooldown,0)
  assert.equal(game.frame().emptyStars.length,5)
  assert.ok(game.time<dashDelay)
  game.input(0,{type:'dash'})
  assert.equal(p.charge,0)
  assert.equal(p.collected,5)
  assert.ok(p.superTime>1)
  const candy=encounter(game,'candy')
  assert.ok(candy.rest>0)
  assert.equal(p.smashes,1)
  assert.equal(p.stun,0)
  assert.equal(game.events.at(-1).what,'smash')
  p.moving=false
  step(game,300)
  assert.equal(game.frame().emptyStars.length,0)
  assert.equal(p.superTime,0)
  encounter(game,'choco')
  assert.ok(p.stun>0)
})

test('a shared star can only be scooped once, and stays on its own street',()=>{
  const game=fixture()
  const mid=game.roads.point(0,1,.5)
  game.stars=[mid]
  for(const p of game.girls)Object.assign(p,mid,{moving:true})
  step(game,2)
  assert.equal(game.girls[0].charge+game.girls[1].charge,1)
  const replay=new Chase(junction,seeded(41))
  for(const star of replay.stars)near(distance(star,replay.roads.nearest(star)),0)
})

test('a runner can recover an unattended crown with a star even at full charge',()=>{
  for(const seat of [0,1]){
    const game=fixture()
    const p=game.girls[seat]
    p.charge=5
    step(game,119)
    assert.equal(game.frame().starCrown,false)
    step(game,2)
    assert.equal(game.frame().starCrown,true)
    game.stars=[game.roads.point(p.a,p.b,.1)]
    Object.assign(p,game.stars[0],{moving:true})
    assert.ok(distance(p,game.crown)>15)
    step(game)
    assert.equal(game.holder,seat)
    assert.equal(game.frame().starCrown,false)
    assert.equal(p.charge,5)
  }
})

test('a tag separates the runners, then the pursuer can close a long gap',()=>{
  const game=fixture()
  game.stars=[]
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
  const gap=a.x-b.x
  step(game,24)
  assert.ok(a.x-b.x<gap-6)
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

import test from 'node:test'
import assert from 'node:assert/strict'
import { Bot } from '../build/shared/bot.js'
import { Chase } from '../build/server/simulation.js'
import { example } from '../build/server/maps.js'
import { DURATION, COUNTDOWN, JUMP, shieldDuration } from '../build/shared/play.js'
import { distance } from '../build/shared/roads.js'

const dt = .025
const fork = {
  nodes: [{ x: -60, y: 0 }, { x: 60, y: 0 }, { x: 150, y: 0 }, { x: 60, y: -90 }],
  edges: [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 1, b: 3 }],
  radius: 225, parks: [], water: [], buildings: [], attribution: 'Fixture',
}
function seeded(s) {
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}
function emptyRoads() {
  const game = new Chase(fork, seeded(7))
  for (const p of game.pieces) p.rest = DURATION + 10
  return game
}
function advance(game, bot, ticks) {
  for (let i = 0; i < ticks; i++) {
    bot.update(dt)
    game.step(dt)
  }
}

function closePass(seat, mode='classic', town=fork, count=2, holder=1-seat) {
  const game = new Chase(town, seeded(19), count, mode)
  for (const p of game.pieces) p.rest = DURATION + 10
  for (const p of game.availablePowers) p.rest = DURATION + 10
  game.time = 10
  game.nextHunt = DURATION
  game.holder = holder
  const me = game.girls[seat], wearer = game.girls[holder]
  Object.assign(me, game.roads.point(0, 1, .5))
  Object.assign(wearer, game.roads.point(0, 1, .4))
  return { game, me, wearer }
}

test('a substitute in any seat recognises the actual crown holder in a larger race',()=>{
  for(const count of [3,4])for(let seat=0;seat<count;seat++){
    const {game}=closePass(seat,'classic',fork,count,(seat+2)%count)
    advance(game,new Bot(game,seat,()=>.05),28)
    assert.equal(game.holder,seat)
    assert.ok(game.events.some(e=>e.what==='steal'&&e.who===seat))
  }
})

for (const mode of ['classic', 'chaos']) {
  test(mode + ' bot can turn and dash into a passing crown wearer on either seat', () => {
    for (const seat of [0, 1]) {
      const {game} = closePass(seat, mode)
      const controls = []
      const input = game.input.bind(game)
      game.input = (i, move) => { controls.push(move.type); input(i, move) }
      advance(game, new Bot(game, seat, () => .05), 28)
      assert.deepEqual(controls, ['go','dash'])
      assert.equal(game.holder, seat)
      assert.ok(game.events.some(e => e.what === 'steal' && e.who === seat))
    }
  })
}

test('bot saves a steal dash against a shield or lock, on cooldown, or when leading and distracted', () => {
  for (const avoid of ['shield','lock','cooldown','leading']) {
    const {game, me, wearer} = closePass(1)
    if (avoid === 'shield') Object.assign(wearer, {shield:3,guard:true})
    if (avoid === 'lock') game.crownLock = 2
    if (avoid === 'cooldown') me.cooldown = 1
    if (avoid === 'leading') me.score = 5
    advance(game, new Bot(game, 1, () => avoid === 'leading' ? .32 : .05), 28)
    assert.equal(game.events.some(e => e.what === 'dash'), false, avoid)
    assert.equal(game.holder, 0)
  }
})

test('bot cannot reach through a block and gives priority to the marked landing', () => {
  const town = {...fork, nodes:[...fork.nodes, {x:60,y:7}, {x:-60,y:7}],
    edges:[...fork.edges,{a:1,b:4},{a:4,b:5}]}
  const {game, wearer} = closePass(0, 'classic', town)
  Object.assign(wearer, game.roads.point(4, 5, .5))
  const bot = new Bot(game, 0, () => .05)
  advance(game,bot,13)
  assert.equal(game.events.some(e => e.what === 'dash'),false)
  const next = closePass(0)
  next.game.time = 25
  next.game.landing = next.game.roads.point(0, 1, .55)
  advance(next.game,new Bot(next.game,0,()=>.05),13)
  assert.equal(next.game.events.some(e => e.what === 'dash'),false)
  assert.ok(next.me.x > 0)
})

for (const seat of [0, 1]) {
  test('seat ' + seat + ' waits, grabs and races for the marked landing', () => {
    const game = emptyRoads()
    const bot = new Bot(game, seat, seeded(7))
    const me = game.girls[seat], rival = game.girls[1 - seat]
    const initial = game.frame()
    advance(game, bot, COUNTDOWN / dt)
    assert.deepEqual(game.frame().players, initial.players)
    assert.equal(me.moving, false)
    advance(game, bot, 2 / dt)
    assert.equal(game.holder, seat)

    advance(game, bot, (JUMP - 7) / dt)
    assert.equal(game.time,25)
    assert.ok(game.landing)
    const marker = game.frame().landing
    const before=distance(me,marker)
    advance(game,bot,2/dt)
    assert.ok(distance(me,marker)<before)
    advance(game,bot,3/dt)
    assert.equal(game.holder,-1)
    assert.deepEqual(game.frame().crown,marker)
    advance(game, bot, 12 / dt)
    assert.equal(game.holder,seat)
    assert.equal(game.events.filter(e=>e.what==='grab'&&e.who===seat).length,2)
    assert.equal(rival.moving, false)
    assert.equal(distance(initial.players[1-seat],rival),0)
  })

  test('seat ' + seat + ' chooses a safe exit and diverts for useful food', () => {
    function atFork(kind, edge) {
      const game = emptyRoads()
      game.time = 0
      game.holder = seat
      game.nextHunt = DURATION
      const me = game.girls[seat]
      Object.assign(me, game.roads.point(0, 1, .975))
      Object.assign(game.girls[1 - seat], game.roads.point(0, 1, .27))
      if (kind) {
        const piece = game.pieces.find(p => p.kind === kind)
        Object.assign(piece, game.roads.point(1, edge, .155), { moving: false, rest: 0 })
      }
      advance(game, new Bot(game, seat, seeded(3)), 58)
      return me
    }
    assert.equal(atFork().b, 3)
    for (const threat of ['choco', 'candy']) {
      const me = atFork(threat, 3)
      // Continuing straight or turning back both avoid the dangerous branch.
      assert.ok(me.b===0 || me.b===2)
      assert.equal(me.stun, 0)
    }
    for (const fruit of ['apple', 'berry']) assert.ok(atFork(fruit, 2).boost > 0)
    for (const veg of ['carrot', 'broccoli']) {
      const me=atFork(veg,2)
      assert.equal(me.guard,true)
      assert.ok(me.shield>shieldDuration-1.5 && me.shield<=shieldDuration)
    }
  })

  test('seat ' + seat + ' uses only its legal controls across a complete neighbourhood match', async () => {
    const town = await example()
    const game = new Chase(town, seeded(241 + seat))
    // Replay the same commands into an independent simulation. Any direct
    // changes to scores, timers, actors, or other state would break parity.
    const replay = new Chase(town, seeded(241 + seat))
    const bot = new Bot(game, seat, seeded(21 + seat))
    const input = game.input.bind(game)
    let commands = 0
    game.input = (i, move) => {
      assert.equal(i, seat)
      assert.ok(game.time >= 0 && game.time < DURATION)
      assert.equal(game.girls[seat].stun, 0)
      if (move.type === 'dash') assert.equal(game.girls[seat].cooldown, 0)
      else {
        assert.equal(move.type, 'go')
        assert.ok(Number.isFinite(move.x) && Number.isFinite(move.y))
        assert.ok(distance(move, game.roads.nearest(move)) < 1e-5)
      }
      commands++
      replay.input(i, move)
      input(i, move)
    }
    const rival = 1 - seat
    for (let tick = 0; tick <= (DURATION + COUNTDOWN) / dt; tick++) {
      if (tick % 57 === 0) {
        const dest = game.holder === seat ? game.girls[seat] :
          game.holder === rival ? town.nodes[tick % town.nodes.length] : game.crown
        const move = { type: 'go', x: dest.x, y: dest.y }
        input(rival, move)
        replay.input(rival, move)
      }
      advance(game, bot, 1)
      replay.step(dt)
      if (tick % 40 === 0) assert.deepEqual(game.frame(), replay.frame())
    }
    assert.equal(game.time, DURATION)
    assert.ok(game.girls.every(g => g.score > 0))
    assert.ok(commands > 25 && commands < 4 * DURATION)
    advance(game, bot, 60)
    assert.deepEqual(game.frame(), replay.frame())
  })
}

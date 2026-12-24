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

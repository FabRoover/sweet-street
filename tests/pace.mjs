import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { pace, RaceClock } from '../build/shared/pace.js'
import { COUNTDOWN, dashDelay, dashDuration } from '../build/shared/play.js'
import { distance } from '../build/shared/roads.js'
import { example } from '../build/server/maps.js'

// The browser-only module isn't emitted by the server build. Load the same
// solo game in memory so this test exercises the real bot and simulation.
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/solo.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node',
})
const { SoloRace } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('speed is a finite number in tenths, bounded from 0.5 to 1.5', () => {
  for (const value of [undefined, null, NaN, Infinity, -Infinity, '1.5', false, {}, [1.5]]) {
    assert.equal(pace(value), 1)
  }
  for (const [value, expected] of [[-1,.5],[.54,.5],[.55,.6],[1,1],[1.23,1.2],[9,1.5]]) {
    assert.equal(pace(value), expected)
  }
})

test('countdown boundary, partial ticks, speed changes and rematch reset', () => {
  const clock = new RaceClock()
  assert.equal(clock.speed, 1)
  clock.speed = .5
  assert.equal(clock.ticks(90, -.1), 3)
  // The next 10 real ms finish the countdown. The last 50 earn 25 game ms.
  assert.equal(clock.ticks(60, -.025), 2)
  assert.equal(clock.ticks(25, .025), 0)
  clock.speed = 1.5
  assert.equal(clock.ticks(25, .025), 2)
  assert.equal(clock.ticks(15, .075), 0)
  clock.reset()
  assert.equal(clock.speed, 1.5)
  assert.equal(clock.ticks(24, -COUNTDOWN), 0)
  assert.equal(clock.ticks(1, -COUNTDOWN), 1)
  assert.equal(clock.ticks(5000, 0), 18) // retain the 300 ms stall limit
})

test('solo keeps a real countdown, then scales play, cooldowns and the bot together', async () => {
  const town = await example()
  for (const [value, rate] of [[undefined,1],[NaN,1],[.5,.5],[1.27,1.3],[1.5,1.5]]) {
    const race = new SoloRace(town, 0, value)
    const start = race.frame()
    for (let i = 0; i < COUNTDOWN * 4; i++) race.advance(250)
    assert.equal(race.frame().time, 0)
    assert.deepEqual(race.frame().players, start.players)
    race.input({ type: 'dash' })
    for (let i = 0; i < 4; i++) race.advance(250)
    const frame = race.frame()
    assert.equal(frame.time, rate)
    assert.equal(frame.players[0].cooldown, dashDelay - rate)
    assert.ok(Math.abs(frame.players[0].burst - (dashDuration - rate)) < 1e-6)
    race.setSpeed(.5)
    for (let i = 0; i < 4; i++) race.advance(250)
    assert.equal(race.frame().time, rate + .5)
    assert.ok(distance(race.frame().players[1], start.players[1]) > 0)
    race.setSpeed(NaN)
    assert.equal(race.advance(250).time, rate + .75)
  }
})

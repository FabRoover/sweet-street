import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from '@colyseus/sdk'
import { COUNTDOWN, JUMP, dashDelay } from '../build/shared/play.js'
import { distance } from '../build/shared/roads.js'

const host = '127.0.0.1'

async function until(read, description, timeout = 6500) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = read()
    if (value) return value
    await sleep(12)
  }
  assert.fail('Timed out waiting for ' + description)
}

async function startServer(t) {
  const probe = createServer()
  probe.listen(0, host)
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise(resolve => probe.close(resolve))
  const server = spawn(process.execPath, [process.env.CHECK_BUNDLE ? 'sweet-street.mjs' : 'build/server/main.js'], {
    cwd: process.env.CHECK_BUNDLE || new URL('../', import.meta.url), windowsHide: true,
    env: { ...process.env, PORT: String(port), HOST: host },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let logs = ''
  server.stdout.on('data', chunk => { logs += chunk })
  server.stderr.on('data', chunk => { logs += chunk })
  const closed = once(server, 'close')
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) server.kill('SIGKILL')
    await closed
  })
  const address = host + ':' + port
  await until(() => {
    assert.equal(server.exitCode, null, logs)
    return logs.includes('http://' + address + '/')
  }, 'test server to listen')
  const http = 'http://' + address
  const health = await fetch(http + '/health')
  assert.deepEqual(await health.json(), { ok: true })
  return { http, client: () => new Client('ws://' + address) }
}

function track(room) {
  // Reconnect explicitly below, so a failed assertion cannot leave a retry timer.
  room.reconnection.enabled = false
  const received = {}
  room.onMessage('*', (type, message) => (received[type] ??= []).push(message))
  const next = (type, condition = () => true) =>
    until(() => received[type]?.find(condition), type + ' in ' + room.roomId)
  room.send('hello', {})
  return { room, received, next }
}

test('two Colyseus clients share a private map, countdown, movement, reconnect and leave', { timeout: 25000 }, async t => {
  const { http, client } = await startServer(t)
  const response = await fetch(http + '/api/build', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"example":true}',
  })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const { key, town } = await response.json()
  assert.ok(key && town.nodes.length && town.edges.length)
  const host = track(await client().create('chase', { key, seat: 1 }))
  const roomId = host.room.roomId
  assert.match(roomId, /^[A-Z2-9]{6}$/)
  assert.deepEqual(await host.next('welcome'), { seat: 1, town })
  assert.deepEqual((await host.next('lobby')).seats, [false, true])
  assert.equal((await host.next('lobby')).speed, .8)
  host.room.send('ready', {})
  await host.next('lobby', m => m.ready[1])
  const guest = track(await client().joinById(roomId))
  assert.deepEqual(await guest.next('welcome'), { seat: 0, town })
  assert.equal((await guest.next('lobby')).speed, .8)
  assert.deepEqual((await host.next('lobby', m => m.seats[0])).seats, [true, true])
  await assert.rejects(client().joinById(roomId), /full|locked|capacity/i)
  assert.equal(host.received.start, undefined)
  guest.room.send('ready', {})
  const start = await host.next('start')
  assert.deepEqual(await guest.next('start'), start)
  assert.equal(start.time, -COUNTDOWN)
  assert.equal(start.jump, JUMP)
  assert.equal(start.holder, -1)
  assert.ok(start.players.every(p=>p.score===0&&p.cooldown===0))
  assert.deepEqual(start.players.map(p => p.kind), ['curl', 'bob'])
  guest.room.send('move', { type: 'go', ...start.crown })
  const countdown = await host.next('frame', m => m.time < 0)
  assert.deepEqual(countdown.players, start.players)
  assert.deepEqual(countdown.pieces, start.pieces)
  assert.equal(countdown.jump, JUMP)
  const moved = await host.next('frame', f => f.time >= .22)
  assert.deepEqual(await guest.next('frame', f => f.time === moved.time), moved)
  assert.ok(distance(moved.players[0], start.players[0]) > 1)
  assert.equal(distance(moved.players[1], start.players[1]), 0)
  host.room.send('move', { type: 'dash' })
  const dash = await guest.next('frame', f => f.players[1].cooldown > 0)
  assert.deepEqual(await host.next('frame', f => f.time === dash.time), dash)
  assert.ok(distance(dash.players[1], start.players[1]) > 0)
  assert.equal(dash.players[0].cooldown, 0)
  assert.ok(dash.players[1].cooldown<=dashDelay)
  const owned=await host.next('frame',f=>f.holder>=0&&f.jump<JUMP)
  assert.deepEqual(await guest.next('frame',f=>f.time===owned.time),owned)
  // The clock runs while the crown is loose. Only possession earns points.
  assert.equal(moved.time + moved.jump, JUMP)
  assert.equal(owned.time + owned.jump, JUMP)
  assert.ok(owned.players[owned.holder].score < owned.time)
  const held = await guest.next('frame', f => f.time > owned.time && f.holder === owned.holder)
  assert.deepEqual(await host.next('frame', f => f.time === held.time), held)
  const gained = held.players[held.holder].score - owned.players[owned.holder].score
  assert.ok(Math.abs(gained - (owned.jump - held.jump)) < 1e-6)

  // A temporary network loss pauses the clock instead of ending the round.
  const token = guest.room.reconnectionToken
  await guest.room.leave(false)
  await host.next('lobby', m => m.paused)
  const frozen = host.received.frame.at(-1)
  await sleep(180)
  assert.equal(host.received.frame.at(-1), frozen)
  const restored = track(await client().reconnect(token))
  assert.deepEqual(await restored.next('welcome'), { seat: 0, town })
  const resumed = await host.next('frame', m => m.time > frozen.time)
  assert.deepEqual(await restored.next('frame', f => f.time === resumed.time), resumed)
  assert.equal(host.received.lobby.at(-1).paused, false)
  await restored.room.leave()
  await host.next('left')
  await host.room.leave()
})

test('the host sets movement speed and two rooms at opposite speeds share the same time scale', { timeout: 20000 }, async t => {
  const { http, client } = await startServer(t)
  const { key } = await (await fetch(http + '/api/build', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"example":true}',
  })).json()
  const invalid = track(await client().create('chase', { key, speed: 'fast' }))
  assert.equal((await invalid.next('lobby')).speed, .8)
  await invalid.room.leave()

  async function pair(speed, expected) {
    const host = track(await client().create('chase', { key, speed }))
    assert.equal((await host.next('lobby')).speed, expected)
    const guest = track(await client().joinById(host.room.roomId, { speed: 2 - expected }))
    assert.equal((await guest.next('lobby')).speed, expected)
    assert.equal((await host.next('lobby', m => m.seats[1])).speed, expected)
    return { host, guest }
  }
  const slow = await pair(-10, .5), fast = await pair(1.46, 1.5)
  for (const { host, guest } of [slow, fast]) {
    host.room.send('ready', {})
    guest.room.send('ready', { speed: 1 })
  }
  for (const { host, guest } of [slow, fast]) {
    assert.equal((await host.next('start')).time, -COUNTDOWN)
    assert.deepEqual(await guest.next('start'), host.received.start[0])
    host.room.send('move', { type:'go', ...host.received.start[0].crown })
  }
  // Compare game clocks on the same local server, without timing network
  // round trips. Both rooms start simultaneously and count down at 1x.
  await fast.host.next('frame', f => f.time >= 1.5)
  const a = slow.host.received.frame.at(-1), b = fast.host.received.frame.at(-1)
  assert.ok(a.time > 0 && Math.abs(a.time - b.time) < .2, [a.time, b.time].join(' vs '))
  const runUp = ({host}) => distance(host.received.start[0].players[0],host.received.frame.find(f=>f.time===.1).players[0])
  assert.ok(runUp(slow)>0 && runUp(fast)>2.8*runUp(slow))
  assert.deepEqual(await slow.guest.next('frame', f => f.time === a.time), a)
  assert.deepEqual(await fast.guest.next('frame', f => f.time === b.time), b)
  const token = fast.guest.room.reconnectionToken
  await fast.guest.room.leave(false)
  assert.equal((await fast.host.next('lobby', m => m.paused)).speed, 1.5)
  const restored = track(await client().reconnect(token))
  assert.equal((await restored.next('lobby', m => !m.paused)).speed, 1.5)
  await Promise.all([restored.room.leave(), slow.guest.room.leave()])
  await Promise.all([fast.host.room.leave(), slow.host.room.leave()])
})

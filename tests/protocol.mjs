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
    env: { ...process.env, STREET_DB: '', STREET_PUBLISHABLE: '', RENDER: '', PORT: String(port), HOST: host },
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

function track(room, hello = true) {
  // Reconnect explicitly below, so a failed assertion cannot leave a retry timer.
  room.reconnection.enabled = false
  const received = {}
  room.onMessage('*', (type, message) => (received[type] ??= []).push(message))
  const next = (type, condition = () => true) =>
    until(() => received[type]?.find(condition), type + ' in ' + room.roomId)
  if (hello) room.send('hello', {})
  return { room, received, next }
}

async function exampleMap(http, saved) {
  const response = await fetch(http + (saved ? '/api/restore' : '/api/build'), {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(saved || { example: true }),
  })
  assert.equal(response.status, 200)
  return response.json()
}

test('a background map check rejects altered snapshots and never reserves a room key', async t => {
  const { http } = await startServer(t)
  const saved = await exampleMap(http)
  const response = await fetch(http + '/api/restore', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refresh: true, stamp: saved.stamp, town: { ...saved.town, radius: 100 } }),
  })
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { refreshed: false })
  const fallback = await fetch(http + '/api/build', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refresh: true, example: true }),
  })
  const copy = await fallback.json()
  assert.deepEqual(Object.keys(copy).sort(), ['stamp', 'town'])
  assert.equal(copy.stamp, saved.stamp)
  assert.ok((await exampleMap(http, copy)).key)
})

test('a lobby map change requires a valid server key and fresh ready messages on the same room', async t => {
  const { http, client } = await startServer(t)
  const original = await exampleMap(http)
  const { key, town } = await exampleMap(http, original)
  const host = track(await client().create('chase', { key: original.key, seat: 1 }))
  const roomId = host.room.roomId
  host.room.send('ready', { nickname: 'Clover' })
  await host.next('lobby', l => l.ready[1])
  const guest = track(await client().joinById(roomId))
  guest.room.send('nickname', { nickname: 'Peach' })
  guest.room.send('pickMap', {})
  const { id, stage, live, by } = (await host.next('lobby', l => l.mapChoice)).mapChoice
  assert.deepEqual({ stage, live, by }, { stage: 'pick', live: false, by: 0 })
  host.room.send('applyMap', { id, key })
  await host.next('mapError')
  guest.room.send('ready', {})
  guest.room.send('applyMap', { id, key: 'unknown', town: { name: 'Untrusted' } })
  await guest.next('mapError')
  assert.equal(host.received.start, undefined)
  assert.equal(guest.received.mapChanged, undefined)
  guest.room.send('applyMap', { id, key, town: { name: 'Ignored' } })
  for (const p of [host, guest]) {
    assert.deepEqual(await p.next('mapChanged'), { town, by: 0, mapVersion: 1 })
    const l = await p.next('lobby', l => l.mapVersion === 1)
    assert.equal(l.mapChoice, undefined)
    assert.deepEqual(l.ready, [false, false])
    assert.deepEqual(l.nicknames, ['Peach', 'Clover'])
  }

  host.room.send('ready', { mapVersion: 0 })
  host.room.send('pickMap', {})
  await until(() => host.received.mapError?.length === 2, 'old map request rejected')
  guest.room.send('pickMap', { mapVersion: 1 })
  const next = await host.next('lobby', l => l.mapChoice?.id > id)
  assert.deepEqual(next.ready, [false, false])
  guest.room.send('applyMap', { id, key })
  await until(() => guest.received.mapError?.length === 2, 'old map commit rejected')
  await guest.room.leave()
  await host.next('lobby', l => l.mapVersion === 1 && !l.mapChoice && !l.seats[0])
  const replacement = track(await client().joinById(roomId))
  assert.deepEqual(await replacement.next('welcome'), { seat: 0, town })
  for (const p of [host, replacement]) p.room.send('ready', { mapVersion: 1 })
  const start=await host.next('start')
  assert.deepEqual(start, await replacement.next('start'))
  assert.equal(start.players.length,3)
  assert.equal(start.mode,'chaos')
  host.room.send('pickMap',{mapVersion:1})
  const vote=(await host.next('lobby',l=>l.mapChoice?.stage==='vote')).mapChoice
  assert.deepEqual(vote.votes,[false,true])
  replacement.room.send('voteMap',{id:vote.id,yes:true})
  await host.next('lobby',l=>l.mapChoice?.id===vote.id&&l.mapChoice.stage==='pick')
  host.room.send('applyMap',{id:vote.id,key})
  for(const p of [host,replacement]){
    const lobby=await p.next('lobby',l=>l.mapVersion===2)
    assert.deepEqual(lobby.seats,[true,true])
    assert.deepEqual(lobby.ready,[false,false])
    assert.equal(lobby.bots,undefined)
    p.room.send('ready',{mapVersion:2})
  }
  const replay=await until(()=>host.received.start[1],'three runners after changing maps')
  assert.equal(replay.players.length,3)
  assert.deepEqual(await until(()=>replacement.received.start[1],'matching guest countdown'),replay)
  const moving=await host.next('frame',f=>f.time>0&&distance(f.players[2],replay.players[2])>1)
  assert.deepEqual(await replacement.next('frame',f=>f.time===moving.time),moving)
  await Promise.all([host.room.leave(), replacement.room.leave()])
})

test('live map changes require unanimity, preserve the paused race on cancellation and restart together', async t => {
  const { http, client } = await startServer(t)
  const { key } = await exampleMap(http)
  const host = track(await client().create('chase', { key, count: 3, mode: 'chaos', speed: 1.2 }))
  const roomId = host.room.roomId
  const guest = track(await client().joinById(roomId))
  let picker = track(await client().joinById(roomId))
  const labels = ['Peach', 'Mango', 'Plum']
  for (const [i, p] of [host, guest, picker].entries()) p.room.send('ready', { nickname: labels[i] })
  host.room.send('move', { type: 'go', ...(await host.next('start')).crown })
  await host.next('frame', f => f.players[0].score > 0)
  const latest = () => host.received.lobby.at(-1)
  let id = 0
  async function request() {
    picker.room.send('pickMap', {})
    const choice = (await host.next('lobby', l => l.mapChoice?.id > id)).mapChoice
    assert.deepEqual(choice.votes, [false, false, true])
    assert.equal(choice.stage, 'vote')
    assert.equal(choice.live, true)
    assert.equal(choice.seconds, 15)
    assert.equal(latest().paused, false)
    id = choice.id
  }
  async function agree() {
    for (const p of [host, guest]) p.room.send('voteMap', { id, yes: true })
    await until(() => latest().mapChoice?.stage === 'pick', 'all three players agreed')
    assert.equal(latest().mapChoice.seconds, 150)
  }
  await request()
  const before = host.received.frame.at(-1)
  guest.room.send('move', { type: 'dash' })
  guest.room.send('voteMap', { id, yes: true })
  await until(() => latest().mapChoice?.votes[1], 'second vote')
  picker.room.send('applyMap', { id, key })
  await picker.next('mapError')
  await sleep(200)
  assert.equal(host.received.frame.at(-1), before)
  host.room.send('voteMap', { id, yes: false })
  const resumed = await host.next('frame', f => f.time > before.time)
  assert.ok(resumed.time - before.time < .06)
  assert.ok(resumed.players[0].score >= before.players[0].score)
  assert.equal(resumed.players[1].cooldown, 0)

  await request()
  host.room.send('voteMap', { id: id - 1, yes: false })
  await host.next('mapError')
  await agree()
  picker.room.send('cancelMap', { id })
  await until(() => !latest().mapChoice, 'first map cancelled')
  await request()
  await agree()
  const token = picker.room.reconnectionToken
  await picker.room.leave(false)
  await until(() => latest().paused && !latest().mapChoice, 'picker disconnected')
  // Normal automatic reconnection does not repeat the initial hello message.
  picker = track(await client().reconnect(token), false)
  await picker.next('frame')
  await request()
  if (process.env.FULL === '1') {
    await until(() => !latest().mapChoice, 'vote timed out', 17000)
    await request()
  }
  await agree()
  const roster = latest().looks
  picker.room.send('applyMap', { id, key })
  for (const p of [host, guest, picker]) {
    assert.equal((await p.next('mapChanged')).by, 2)
    const l = await p.next('lobby', l => l.mapVersion === 1)
    assert.equal(p.room.roomId, roomId)
    assert.equal(l.speed, 1.2)
    assert.equal(l.mode, 'chaos')
    assert.deepEqual(l.looks, roster)
    assert.deepEqual(l.nicknames, labels)
    assert.deepEqual(l.ready, [false, false, false])
    p.room.send('ready', { mapVersion: l.mapVersion })
  }
  const restart = await until(() => host.received.start?.[1], 'new countdown')
  assert.equal(restart.time, -COUNTDOWN)
  assert.deepEqual(await picker.next('start'), restart)
  assert.deepEqual(await until(() => guest.received.start?.[1], 'guest restart'), restart)
  await Promise.all([host.room.leave(), guest.room.leave(), picker.room.leave()])
})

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
  assert.equal(start.mode,'chaos')
  assert.deepEqual(start.players.map(p => p.kind), ['curl', 'bob','curl'])
  guest.room.send('move', { type: 'go', ...start.crown })
  const countdown = await host.next('frame', m => m.time < 0)
  assert.deepEqual(countdown.players, start.players)
  assert.deepEqual(countdown.pieces, start.pieces)
  assert.equal(countdown.jump, JUMP)
  const moved = await host.next('frame', f => f.time >= .22)
  assert.deepEqual(await guest.next('frame', f => f.time === moved.time), moved)
  assert.ok(distance(moved.players[0], start.players[0]) > 1)
  assert.equal(distance(moved.players[1], start.players[1]), 0)
  assert.equal(distance(moved.players[2], start.players[2]), 0)
  host.room.send('move', { type: 'dash' })
  const dash = await guest.next('frame', f => f.players[1].cooldown > 0)
  assert.deepEqual(await host.next('frame', f => f.time === dash.time), dash)
  assert.ok(distance(dash.players[1], start.players[1]) > 0)
  assert.equal(dash.players[0].cooldown, 0)
  assert.ok(dash.players[1].cooldown<=dashDelay)
  const cpu=await host.next('frame', f=>distance(f.players[2],start.players[2])>1)
  assert.deepEqual(await guest.next('frame', f=>f.time===cpu.time),cpu)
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
  for (const mode of ['ducks', 'classic', 'unknown']) {
    const invalid = track(await client().create('chase', { key, speed: 'fast', mode }))
    const lobby = await invalid.next('lobby')
    assert.equal(lobby.speed, .8)
    assert.equal(lobby.mode, 'chaos')
    await invalid.room.leave()
  }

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

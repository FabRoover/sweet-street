import test from 'node:test'
import assert from 'node:assert/strict'
import { Bot } from '../build/shared/bot.js'
import { Chase } from '../build/server/simulation.js'
import { example } from '../build/server/maps.js'
import { DURATION, COUNTDOWN, JUMP, shieldDuration } from '../build/shared/play.js'
import { distance } from '../build/shared/roads.js'
import { recordedRace } from '../build/shared/record.js'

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

function teamStreet(people){
  // The far end is the only connection between the two decks.
  const town={...fork,nodes:[{x:-130,y:0},{x:130,y:0},{x:-130,y:5},{x:130,y:5}],
    edges:[{a:0,b:1},{a:1,b:3},{a:2,b:3,bridge:true}]}
  const game=new Chase(town,seeded(5),people?.includes(3)?4:3,'apocalypse')
  game.time=10
  game.nextHunt=Infinity
  if(people)game.team.people=people
  else game.team.solo=0
  for(const p of [...game.pieces,...game.availablePowers])p.rest=Infinity
  const place=(p,x,over=false)=>Object.assign(p,{a:over?2:0,b:over?3:1,x,y:over?5:0,rest:0,moving:false,path:[]})
  place(game.girls[0],0);place(game.girls[1],25);place(game.girls[2],-90)
  const bots=game.girls.map((_,i)=>i).filter(i=>!(people??[0]).includes(i))
    .map(seat=>new Bot(game,seat,()=>.5))
  const calls=[],input=game.input.bind(game)
  game.input=(seat,move)=>{calls.push({seat,...move});input(seat,move)}
  const run=ticks=>{
    for(let i=0;i<ticks;i++){
      for(const bot of bots)bot.update(dt)
      game.step(dt)
    }
  }
  return {game,place,run,calls}
}

test('only the reachable, Dash-ready volunteer rescues a jelly trap, regardless of bot order',()=>{
  for(const obstacle of ['bridge','cooldown','longer route']){
    const {game,place,run,calls}=teamStreet()
    const [human,a,b]=game.girls
    human.stun=4
    game.team.jelly={seat:0,until:game.time+4}
    place(a,10,obstacle==='bridge')
    if(obstacle==='cooldown')a.cooldown=4.5
    if(obstacle==='longer route')place(a,46)
    place(b,-32)
    const hearts=game.team.lives
    run(8)
    assert.deepEqual(calls.filter(m=>m.type==='dash').map(m=>m.seat),[2],obstacle)
    assert.equal(human.stun>0,true)
    run(32)
    assert.equal(game.team.jelly,undefined)
    assert.equal(game.team.cheer.kind,'Jelly Rescue')
    assert.equal(game.team.lives,hearts+1)
    assert.equal(human.stun,0)
    assert.ok(calls.every(m=>m.seat!==0))
  }
})

test('a CPU can complete a full heart with a moving human through a real High Five',()=>{
  const {game,run,calls}=teamStreet()
  Object.assign(game.team,{helpers:[1,2],snacks:game.team.goal})
  const hearts=game.team.lives
  game.input(0,{type:'go',x:100,y:0})
  run(42)
  assert.equal(game.team.lives,hearts+1)
  assert.equal(game.team.cheer.kind,'High Five')
  assert.ok(game.team.healed.helpers.includes(0))
  assert.equal(calls.filter(c=>c.type==='dash').length,0)
  assert.equal(calls.filter(c=>c.seat===0).length,1)
})

test('while waiting for the human, leave their nearest reachable snack and hold Royal Vacuum',()=>{
  const {game,place,run,calls}=teamStreet()
  Object.assign(game.team,{helpers:[1,2],snacks:game.team.goal})
  const food=game.pieces.filter(p=>!p.enemy)
  place(food[0],0,true)
  place(food[1],15)
  // A second fruit just beyond the first must not pull the CPU through it.
  place(food[2],-24)
  game.girls[1].queue.push('vacuum')
  run(33)
  assert.ok(game.girls[1].x>25)
  assert.equal(food[1].rest,0)
  assert.deepEqual(game.girls[1].queue,['vacuum'])
  assert.ok(!calls.some(c=>c.type==='power'||c.seat===0))
})

test('two-human co-op preserves food for the missing player, even with a CPU on the meter',()=>{
  for(const helpers of [[2],[0,2]]){
    const {game,place,run,calls}=teamStreet([0,1])
    Object.assign(game.team,{helpers,snacks:game.team.goal})
    place(game.girls[0],-95)
    place(game.girls[1],0)
    place(game.girls[2],25)
    const snacks=game.pieces.filter(p=>!p.enemy)
    place(snacks[0],-89)
    place(snacks[1],15)
    place(snacks[2],-24)
    game.girls[2].queue.push('vacuum')
    run(33)
    assert.ok(game.girls[2].x>25)
    assert.equal(snacks[1].rest,0)
    assert.deepEqual(game.girls[2].queue,['vacuum'])
    assert.ok(calls.every(c=>c.seat===2))
  }
})

test('a substitute seeks a High Five with the missing human instead of an already credited runner',()=>{
  const {game,place,run,calls}=teamStreet([1,3])
  const hearts=game.team.lives
  Object.assign(game.team,{helpers:[0,1,2],snacks:game.team.goal})
  place(game.girls[0],25)
  place(game.girls[1],45)
  place(game.girls[3],0)
  game.input(1,{type:'go',x:120,y:0})
  game.input(3,{type:'go',x:120,y:0})
  run(42)
  assert.ok(calls.some(c=>c.seat===0&&c.type==='go'&&c.x<25))
  assert.equal(game.team.cheer.kind,'High Five')
  assert.equal(game.team.lives,hearts+1)
  assert.ok(game.team.healed.helpers.includes(3))
})

test('the co-op bot follows an alerted boss beyond the usual attack range',()=>{
  const {game,place,run,calls}=teamStreet()
  game.time=270-dt
  game.step(dt)
  const [near,alerted]=game.bosses
  place(near,-17)
  place(alerted,48)
  place(game.girls[0],48)
  place(game.girls[1],0)
  game.input(0,{type:'dash'})
  run(8)
  assert.ok(calls.some(m=>m.seat===1&&m.type==='go'&&m.x===48))
  assert.ok(calls.some(m=>m.seat===1&&m.type==='dash'))
  run(38)
  assert.equal(game.team.cheer.kind,'Double Trouble')
  assert.equal(near.hp,near.max)
})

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
    const {game}=closePass(seat,'chaos',fork,count,(seat+2)%count)
    advance(game,new Bot(game,seat,()=>.05),28)
    assert.equal(game.holder,seat)
    assert.ok(game.events.some(e=>e.what==='steal'&&e.who===seat))
  }
})

for(const game of ['chaos','apocalypse'])test(game+' solo has two active independent bots and never takes over the human',async()=>{
  const town=await example()
  for(const human of [0,1]){
    // Exercise an extended survival run with the human idle so both bots
    // get opportunities to use their Dash before the shared hearts run out.
    const {match,step}=recordedRace(town,human,game==='apocalypse'?6:2,game)
    const actions=match.girls.map(()=>[])
    const input=match.input.bind(match)
    match.input=(seat,move)=>{actions[seat].push(move.type);input(seat,move)}
    match.setSpeed(1.5)
    for(let tick=0;tick<(COUNTDOWN+DURATION)*40&&!match.done;tick++)step()
    assert.equal(actions.length,3)
    assert.deepEqual(actions[human],[])
    assert.notDeepEqual(actions[1-human],actions[2])
    for(const seat of [1-human,2]){
      assert.ok(actions[seat].filter(type=>type==='go').length>20)
      assert.ok(actions[seat].includes('dash'))
      assert.ok(actions[seat].includes('power'))
      const runner=match.frame().players[seat]
      assert.ok(game==='chaos'?runner.score>0:runner.smashes>0)
    }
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

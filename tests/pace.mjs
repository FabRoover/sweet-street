import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { DEFAULT_PACE, pace, RaceClock } from '../build/shared/pace.js'
import { COUNTDOWN, DURATION, JUMP, dashDelay, dashDuration, shieldDuration } from '../build/shared/play.js'
import { replay, replayFinish, validRun } from '../build/shared/record.js'
import { distance } from '../build/shared/roads.js'
import { example } from '../build/server/maps.js'
import { Chase } from '../build/server/simulation.js'

// The browser-only module isn't emitted by the server build. Load the same
// solo game in memory so this test exercises the real bot and simulation.
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/solo.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node',
})
const { SoloRace } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('speed defaults to 0.8 and is bounded from 0.5 to 1.5 in tenths', () => {
  assert.equal(DEFAULT_PACE,.8)
  for (const value of [undefined, null, NaN, Infinity, -Infinity, '1.5', false, {}, [1.5]]) {
    assert.equal(pace(value), .8)
  }
  for (const [value, expected] of [[-1,.5],[.54,.5],[.55,.6],[1,1],[1.23,1.2],[9,1.5]]) {
    assert.equal(pace(value), expected)
  }
})

test('the clock keeps partial ticks at 40 Hz until a rematch', () => {
  const clock = new RaceClock()
  assert.equal(clock.ticks(90), 3)
  assert.equal(clock.ticks(60), 3)
  assert.equal(clock.ticks(25), 1)
  assert.equal(clock.ticks(15), 0)
  clock.reset()
  assert.equal(clock.ticks(24), 0)
  assert.equal(clock.ticks(1), 1)
  assert.equal(clock.ticks(5000), 12) // retain the 300 ms stall limit
})

test('a Chaos boss holds every solo actor at spawn without consuming play time or recorded inputs',async t=>{
  t.mock.method(crypto,'getRandomValues',values=>values.fill(10))
  const town=await example(),race=new SoloRace(town,0,1.5,'chaos')
  for(let i=0;i<(COUNTDOWN+71)*4;i++){
    assert.equal(race.frame().intro,undefined)
    race.advance(250)
  }
  const {intro,...frozen}=race.frame()
  assert.equal(frozen.players.length,3)
  assert.equal(frozen.time,71)
  assert.deepEqual(intro,{kinds:['ice'],elapsed:0})
  assert.equal(frozen.bosses[0].kind,'ice')
  race.input({type:'dash'})
  race.input({type:'go',...frozen.crown})
  for(let i=0;i<18;i++)race.advance(250)
  const {intro:last,...held}=race.advance(75)
  assert.deepEqual(held,frozen)
  assert.equal(last.elapsed,4.575)
  assert.equal(intro.elapsed,0)
  assert.equal(race.recording.ticks,(COUNTDOWN+71)*40)
  assert.deepEqual(race.recording.moves,[])
  assert.deepEqual(race.advance(25),frozen)
  race.input({type:'dash'})
  for(let i=71*4;i<DURATION*4;i++)race.advance(250)
  const end=race.frame()
  assert.equal(end.time,DURATION)
  assert.equal(race.recording.ticks,(COUNTDOWN+DURATION)*40)
  assert.ok(end.reel.frames.every(f=>!f.intro))
  const verified=await replayFinish(town,race.recording)
  assert.deepEqual(verified.players,end.players)
})

test('each survival encounter gets one pause including both bosses, with fresh timing on rematch',async()=>{
  const clock=new RaceClock(),town=await example()
  for(let round=0;round<2;round++){
    clock.reset()
    const g=new Chase(town,()=>.25,2,'apocalypse')
    g.setSpeed(.5)
    const step=()=>clock.step(g,()=>g.step(.025))
    for(const [time,kinds,delay] of [[120,['count'],184],[270,['donut','jelly'],344]]){
      g.time=time-.025
      assert.ok(step())
      assert.deepEqual(clock.present(g.frame()).intro,{kinds,elapsed:0})
      for(let i=1;i<=delay;i++){
        assert.ok(clock.intro)
        assert.equal(step(),false)
        assert.equal(g.time,time)
      }
      assert.equal(clock.intro,undefined)
      assert.ok(step())
      assert.equal(g.time,time+.025)
      assert.equal(clock.intro,undefined)
    }
  }
})

test('every moving actor scales by the same factor while shield, crown and scoring use real seconds', () => {
  const board = {nodes:[{x:-500,y:0},{x:500,y:0}],edges:[{a:0,b:1}],radius:225}
  const run = rate => {
    const game = new Chase(board,()=>.25)
    game.time=0
    game.setSpeed(rate)
    game.holder=0
    game.nextHunt=DURATION
    game.girls[0].shield=shieldDuration
    const actors = [...game.girls,...game.pieces]
    actors.forEach((p,i)=>Object.assign(p,{x:-450+50*i,y:0,a:0,b:1,moving:true,path:[]}))
    const start = actors.map(p=>p.x)
    for(let i=0;i<40;i++) game.step(.025)
    assert.equal(game.time,1)
    assert.equal(game.girls[0].score,1)
    assert.equal(game.girls[0].shield,shieldDuration-1)
    assert.equal(game.jump,JUMP-1)
    return actors.map((p,i)=>p.x-start[i])
  }
  const original=run(1)
  assert.ok(original.every(distance=>distance>0))
  for(const rate of [.5,.8,1.5]){
    run(rate).forEach((moved,i)=>assert.ok(Math.abs(moved-original[i]*rate)<1e-7))
  }
})

test('solo keeps the countdown, two minutes, dash duration and cooldown at every pace', async () => {
  const town = await example()
  for (const [value, rate] of [[undefined,.8],[NaN,.8],[.5,.5],[1.27,1.3],[1.5,1.5]]) {
    const race = new SoloRace(town, 0, value)
    assert.deepEqual(race.recording.paces,[[0,rate]])
    const start = race.frame()
    for (let i = 0; i < COUNTDOWN * 4; i++) race.advance(250)
    assert.equal(race.frame().time, 0)
    assert.deepEqual(race.frame().players, start.players)
    race.input({ type: 'dash' })
    for (let i = 0; i < 4; i++) race.advance(250)
    const frame = race.frame()
    assert.equal(frame.time, 1)
    assert.equal(frame.players[0].cooldown, dashDelay - 1)
    assert.equal(frame.players[0].burst,dashDuration - 1)
    for (let i = 0; i < 4; i++) race.advance(250)
    assert.equal(race.frame().time,2)
    for(const seat of [1,2])assert.ok(distance(race.frame().players[seat],start.players[seat])>0)
    // A boss intro, if drawn, adds wall time only. Stop one tick before
    // the two-minute finish irrespective of the seed.
    for(let i=2*4;i<(DURATION+6)*4&&race.recording.ticks<(COUNTDOWN+DURATION)*40-1;i++){
      race.advance(Math.min(250,25*((COUNTDOWN+DURATION)*40-1-race.recording.ticks)))
    }
    assert.equal(race.frame().time,119.975)
    assert.equal(race.advance(25).time,120)
  }
})

for(const seat of [0,1])test('Chaos seat '+seat+' replays the initial speed and mid-round changes', async t => {
  t.mock.method(crypto,'getRandomValues',values=>values.fill(10))
  const town=await example(),race=new SoloRace(town,seat,DEFAULT_PACE,'chaos')
  const {x,y}=race.frame().crown
  race.input({type:'go',x,y})
  for(let i=0;i<(COUNTDOWN+DURATION+6)*4&&!race.frame().done;i++){
    if(i===78){race.setSpeed(.5);race.setSpeed(1.5)}
    if(i===108)race.setSpeed(.6)
    if(i%27===0)race.input({type:'dash'})
    race.advance(250)
  }
  assert.deepEqual(race.recording.paces,[[0,.8],[780,1.5],[1080,.6]])
  const points=Math.round(race.frame().players[seat].score*100)
  assert.ok(points>0)
  assert.equal(await replay(town,JSON.parse(JSON.stringify(race.recording))),points)
})

test('replay rejects invalid rates, unsorted or out-of-bounds pace adjustments', () => {
  const rec={seat:0,seed:7,moves:[]}
  for(const paces of [null,1,[],[null],[[1,1]],[[0,.75]],[[0,1.6]],[[0,'1']],[[0,1],[0,1]],[[0,1],[4920,.8]]]){
    assert.equal(validRun({...rec,paces}),false)
  }
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {example} from '../build/server/maps.js'
import {COUNTDOWN,DURATION} from '../build/shared/play.js'
import {replay,replayFinish,validRun} from '../build/shared/record.js'

// Compare the browser's actual score with the server's replay of its JSON.
const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/solo.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
})
const {SoloRace}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('solo defaults to Chaos and rejects retired modes as recording types',async()=>{
  const old={seat:1,seed:1,moves:[]}
  assert.ok(validRun(old))
  for(const game of [null,'','Classic','classic','ducks','other',1,['chaos'],{}])assert.equal(validRun({...old,game}),false)
  const town=await example()
  for(const mode of [undefined,'ducks','classic']){
    const race=new SoloRace(town,0,.8,mode)
    assert.equal(race.frame().mode,'chaos')
    assert.equal(race.recording.game,'chaos')
    assert.equal(race.frame().players.length,3)
    assert.equal(race.frame().flock,undefined)
  }
  for(const seat of [-1,2,3])assert.throws(()=>new SoloRace(town,seat),/Invalid solo seat/)
})

for(const game of ['chaos','apocalypse']){
  test(game+' replays the same score, including changes made during a pause',async t=>{
    t.mock.method(crypto,'getRandomValues',values=>values.fill(1))
    const town=await example(),race=new SoloRace(town,1,.8,game)
    const {x,y}=race.frame().crown
    let fired=false
    race.input({type:'go',x,y})
    const cap=game==='apocalypse'?1800:DURATION
    for(let i=0;i<(COUNTDOWN+cap)*4;i++){
      if(i===75){race.setSpeed(1.1);race.setSpeed(1.3)}
      if(i===147)race.setSpeed(.7)
      if(i%23===0)race.input({type:'dash'})
      if(i%3===0)race.input({type:'power'})
      const frame=race.advance(250)
      if(frame&&!frame.done&&(game==='apocalypse'||frame.time<DURATION))assert.equal(frame.reel,undefined)
      if(frame?.events.some(e=>e.what==='power'&&e.who===1))fired=true
      if(frame?.done)break
    }
    const f=race.frame(),record=JSON.parse(JSON.stringify(race.recording))
    assert.equal(record.game,game)
    assert.ok(fired)
    assert.equal(f.players.length,3)
    assert.ok(validRun(record))
    assert.ok(record.moves.some(([,m])=>m.type==='power'))
    assert.deepEqual(record.paces,[[0,.8],[750,1.3],[1470,.7]])
    assert.equal(race.scoreLimit,'')
    if(game==='apocalypse'){
      assert.equal(f.done,true)
      assert.equal(f.team.lives,0)
      assert.ok(f.time>DURATION)
    }else assert.equal(f.time,DURATION)
    assert.notEqual(f.reel.moment,'start')
    assert.ok(f.reel.frames.length>1&&f.reel.frames.length<=33)
    assert.ok(f.reel.frames.some(frame=>frame.time===f.reel.at))
    assert.ok(f.reel.frames.every(frame=>!frame.reel&&!frame.ticket))
    assert.doesNotThrow(()=>JSON.stringify(f))
    assert.equal(record.reel,undefined)
    const verified=await replayFinish(town,record)
    assert.equal(verified.time,f.time)
    assert.deepEqual(verified.team,f.team)
    assert.deepEqual(verified.players,f.players)
    if(game==='apocalypse')assert.ok(f.players.every(p=>p.smashes>0))
    else{
      const points=Math.round(f.players[1].score*100)
      assert.ok(points>0)
      assert.equal(await replay(town,record),points)
    }
  })
}

test('early team defeat scores all three runners and rejects inputs after the last heart',async t=>{
  t.mock.method(crypto,'getRandomValues',values=>values.fill(2))
  const town=await example(),race=new SoloRace(town,0,1.5,'apocalypse')
  for(let i=0;i<7200;i++)if(race.advance(250)?.done)break
  const f=race.frame()
  assert.equal(f.team.lives,0)
  assert.ok(f.time>0&&f.time<DURATION)
  assert.ok(f.players[1].smashes>0&&f.players[2].smashes>0)
  race.input({type:'dash'})
  race.setSpeed(.8)
  const r=race.recording
  assert.deepEqual(r.moves,[])
  assert.deepEqual(r.paces,[[0,1.5]])
  assert.equal(await replay(town,r),f.players[0].smashes+f.players[1].smashes+f.players[2].smashes)
  const after=r.ticks
  await assert.rejects(replay(town,{...r,moves:[[after,{type:'dash'}]]}),/Invalid recording/)
  await assert.rejects(replay(town,{...r,paces:[...r.paces,[after,.6]]}),/Invalid recording/)
  await assert.rejects(replay(town,{...r,ticks:r.ticks+1}),/Invalid recording/)
  await assert.rejects(replay(town,{...r,ticks:r.ticks-1}),/Invalid recording/)
  r.ticks=(COUNTDOWN+3600)*40+1
  assert.match(race.scoreLimit,/Too long/)
})

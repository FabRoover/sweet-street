import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {stamp,restore} from '../build/server/rankings.js'
import {Chase} from '../build/server/simulation.js'
import {withShortcuts} from '../build/shared/shortcuts.js'
import {replayFinish,validRun} from '../build/shared/record.js'
import {COUNTDOWN,DURATION} from '../build/shared/play.js'

// An old favourite with a single connection at the west end of the block.
function saved(){
  const town={
    nodes:[{x:-40,y:0},{x:40,y:0},{x:-40,y:7},{x:40,y:7}],
    edges:[{a:0,b:1,kind:'road',width:5},{a:2,b:3,kind:'road',width:5},{a:0,b:2,kind:'path',width:2.4}],
    radius:75,parks:[],water:[],buildings:[],attribution:'Fixture'
  }
  return {town,stamp:stamp(town)}
}

test('both modes accept a tap onto the new path without altering the signed favourite',()=>{
  const board=saved(),raw=restore(board),graph=withShortcuts(raw)
  const road=graph.edges.findIndex(e=>e.shortcut)
  assert.ok(road>=raw.edges.length)
  for(const mode of ['chaos','apocalypse']){
    const match=new Chase(raw,()=>.77,4,mode)
    assert.equal(match.roads.town,graph)
    const runner=Object.assign(match.girls[0],match.roads.nearest({x:-3,y:0}))
    match.input(0,{type:'go',road,x:0,y:3.5})
    match.move(runner,6.5,null)
    assert.equal(match.roads.index(runner.a,runner.b),road)
    assert.equal(runner.y,3.5)
  }
  assert.equal(stamp(raw),board.stamp)
  assert.equal(restore(board),raw)
  assert.deepEqual(withShortcuts(JSON.parse(JSON.stringify(raw))),graph)
  assert.throws(()=>restore({...board,town:graph}),/refreshing/)
})

test('a solo round with a new edge ID verifies against the original saved streets',async t=>{
  const {outputFiles}=await build({
    entryPoints:[fileURLToPath(new URL('../src/solo.ts',import.meta.url))],
    bundle:true,write:false,format:'esm',platform:'node'
  })
  const {SoloRace}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
  t.mock.method(crypto,'getRandomValues',values=>values.fill(34))
  const board=saved(),graph=withShortcuts(board.town)
  const road=graph.edges.findIndex(e=>e.shortcut)
  const solo=new SoloRace(board.town,0,.8,'chaos')
  solo.input({type:'go',road,x:0,y:3.5})
  for(let i=0;i<(COUNTDOWN+DURATION+6)*4&&!solo.frame().done;i++)solo.advance(250)
  const end=solo.frame(),recording=JSON.parse(JSON.stringify(solo.recording))
  assert.equal(end.time,DURATION)
  assert.equal(validRun(recording,board.town.edges.length),false)
  assert.equal(validRun(recording,graph.edges.length),true)
  const snapshot=restore(JSON.parse(JSON.stringify(board)))
  const verified=await replayFinish(snapshot,recording)
  assert.deepEqual(verified.players,end.players)
  recording.moves[0][1].road=graph.edges.length
  await assert.rejects(replayFinish(snapshot,recording),/Invalid recording/)
})

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{contents:`export * from './src/sound-plan'
    export * from './src/arcade'
    export * from './src/booth'`,resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {arcade,booth,BossCues,countdownOffset,soundFor}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

test('only crown races count down, including late frames and resumes',()=>{
  for(const mode of ['classic','chaos']){
    assert.equal(countdownOffset({mode,time:109.98}),undefined)
    assert.equal(countdownOffset({mode,time:110}),0)
    assert.equal(countdownOffset({mode,time:117.25}),7.25)
    assert.equal(countdownOffset({mode,time:120}),undefined)
    assert.equal(countdownOffset({mode,time:118,done:true}),undefined)
  }
  assert.equal(countdownOffset({time:111,team:{wave:4}}),undefined)
  assert.equal(countdownOffset({time:111,mode:'apocalypse'}),undefined)
})

test('one boss entrance per encounter and one impact per defeat across repeated frames',()=>{
  const sounds=new BossCues(),bosses=[{},{}]
  assert.equal(sounds.update({bosses}),'boss')
  assert.equal(sounds.update({bosses}),undefined)
  assert.equal(sounds.update({bosses:[{}],team:{defeats:[{id:1}]}}),'bossDown')
  assert.equal(sounds.update({bosses:[{}],team:{defeats:[{id:1}]}}),undefined)
  assert.equal(sounds.update({bosses:[{mini:true}],team:{defeats:[{id:1},{id:2}]}}),'bossDown')
  assert.equal(sounds.update({bosses:[{mini:true}]}),undefined)
  assert.equal(sounds.update({bosses:[{}]}),'boss')
  const victory={chaosWin:{id:3}}
  assert.equal(sounds.update(victory),'bossDown')
  assert.equal(sounds.update(victory),undefined)
})

test('a dash is personal, a crown steal is shared, power pickup and activation differ',()=>{
  for(const what of ['dash','fruit','veg','smash','save','collect']){
    assert.ok(arcade[soundFor({what,who:1},1)])
    assert.equal(soundFor({what,who:1},0),undefined)
  }
  for(const what of ['steal','grab','block'])assert.equal(soundFor({what,who:3},0),what)
  assert.equal(soundFor({what:'collect',who:3},3),'power')
  assert.equal(soundFor({what:'power',who:1,target:3},3),'use')
  assert.equal(soundFor({what:'power',who:1,target:3},0),undefined)
})

test('sound markers are distinct and the podium call fits before replay',()=>{
  for(const clips of [Object.values(arcade),Object.values(booth).flat()]){
    let end=0
    for(const [start,duration] of clips.sort((a,b)=>a[0]-b[0])){
      assert.ok(start>=end&&duration>0)
      end=start+duration
    }
  }
  for(const cue of ['legs','go','team','steal','block','pudding','puddingRoad','ten','replay','wave','bossHeart','trophy'])
    assert.ok(booth[cue]?.length,cue)
  for(const cue of ['photo','bow','whistle','tie','lastGasp','pudding'])
    assert.ok(booth[cue].every(([,duration])=>duration+1.35<5.4))
  assert.ok(arcade.countdown[1]<=10&&arcade.victory[1]<=5.4)
})

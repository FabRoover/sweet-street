import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import {build} from 'esbuild'
import {Director} from '../build/shared/reel.js'

const {outputFiles}=await build({
  stdin:{contents:`export {Finale} from './src/finale'
    export {Replay} from './src/replay'
    export {loadVoice,describeReplay,verdict} from './src/commentary'`,resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,write:false,format:'iife',globalName:'endings',loader:{'.css':'empty'}
})

function stage(){
  const nodes=new Map(),played=[]
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{style:{},dataset:{},classList:{toggle(){}},
      append(){},replaceChildren(){},querySelector:s=>node(id+' '+s)})
    return nodes.get(id)
  }
  node('talk').checked=true
  const document={getElementById:node,querySelector:node,body:node('body'),createElement:node,addEventListener(){}}
  const media={matches:false}
  const api=runInNewContext(outputFiles[0].text+'\nendings',{document,matchMedia:()=>media,Image:class {dataset={}}})
  const mic={addMarker(){},on(){},stop(){},play(name){played.push(name);return true}}
  return {api,played,document,media,node,connect:()=>api.loadVoice({
    sound:{add:()=>mic},load:{once(_,fn){fn()},audio(){},start(){}}
  })}
}

test('all podiums wait out hidden tabs, absorb stalls and announce once before replay',()=>{
  for(const [mode,cue,badge] of [['ducks','duckWin','golden-berry'],['chaos','bow','crown'],['apocalypse','pudding','team-heart']]){
    const {api,document,node,played,connect}=stage()
    const ending=new api.Finale({cue,heading:'Finished',featured:[0],stat:'',line:''},['Clara'],['face'],mode,mode,true)
    document.hidden=true
    for(let i=0;i<100;i++)assert.equal(ending.draw(100),false)
    document.hidden=false
    assert.equal(ending.draw(8500),false)
    assert.equal(node('finishCall').hidden,false)
    assert.ok(node('finalCrown').src.includes(badge))
    for(let i=0;i<12;i++)assert.equal(ending.draw(100),false)
    assert.equal(node('finishCall').hidden,true)
    connect() // booth audio arrived a few frames late
    for(let i=0;i<44;i++)assert.equal(ending.draw(100),false)
    assert.equal(ending.draw(100),true)
    assert.equal(played.length,1)
    assert.equal(played[0].split('-')[0],mode==='ducks'?'whistle':cue)
    ending.stop()
    assert.ok(node('finale').hidden)
  }
})

test('duck points and splashes play through the last tick, without changing the recorded frames',()=>{
  const {api}=stage()
  const director=new Director()
  const f={mode:'ducks',pieces:[],players:[{x:0,y:0}],holder:-1,crown:{x:0,y:0},flock:{lines:[[]],loose:[]}}
  for(let i=1185;i<=1200;i++){
    const events=i===1200?[{id:2,who:0,what:'deliver',points:5}]:i===1190?[{id:1,who:0,what:'protect'}]:[]
    director.capture({...f,time:i/10,events})
  }
  const clip=director.clip,original=JSON.stringify(clip)
  const seen=[]
  const replay=new api.Replay(clip,{start(){},render(_,ms,frame){
    for(const event of frame.events)seen.push([event.what,frame.time])
  }},['Clara'])
  let done=false
  for(let i=0;i<80&&!done;i++)done=replay.draw(100)
  assert.ok(done)
  assert.ok(seen.some(([type])=>type==='protect'))
  assert.ok(seen.some(([type,time])=>type==='deliver'&&time>120.85))
  assert.equal(JSON.stringify(clip),original)
})

test('team replay calls describe the highlight and missing duck audio gets a replay call',()=>{
  const {api,connect,played}=stage()
  connect()
  for(const moment of ['bossDown','doubleTrouble','jellyRescue','highFive','heal','deliver'])
    api.describeReplay(0,moment)
  assert.deepEqual(played.map(name=>name.split('-')[0]),['bossDown','teamHit','rescue','highFive','heal','replay'])
})

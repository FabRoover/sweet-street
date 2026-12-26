import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import {build} from 'esbuild'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/music.ts',import.meta.url))],
  bundle:true,write:false,format:'iife',globalName:'audio'
})

const flush=()=>new Promise(resolve=>setImmediate(resolve))

// Keep ambience off to isolate the score. Exercise the actual loop with
// controlled fetch and decode timing, without network or audio hardware.
function player(){
  const requests=[],played=[],events={},timers=new Map()
  const music={id:'music',checked:true}
  const listen=(name,cb)=>{events[name]=cb}
  const document={hidden:false,addEventListener:listen,getElementById:id=>id==='music'?music:{id}}
  const window={
    setTimeout(fn,delay){timers.set(fn,delay);return fn},
    clearTimeout(fn){timers.delete(fn)}
  }
  const fetch=(url,{signal})=>new Promise((resolve,reject)=>{
    requests.push({url,signal,reject,reply:(value,ok=true)=>resolve({ok,arrayBuffer:()=>({value})})})
    signal.addEventListener('abort',()=>reject(signal.reason))
  })
  const api=runInNewContext(outputFiles[0].text+'\naudio',{
    AbortController,fetch,document,window,addEventListener:listen,
    localStorage:{getItem:k=>k==='street.ambience'?'off':null}
  })
  api.routeMusic({
    currentTime:0,decodeAudioData:({value})=>value instanceof Error?Promise.reject(value):Promise.resolve(value),
    createGain:()=>({connect(){},gain:{cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}}}),
    createBufferSource:()=>({connect(){},stop(){},start(){played.push(this.buffer)}})
  })
  async function next(){
    await flush()
    assert.equal(timers.size,1)
    const [fn]=timers.keys()
    timers.delete(fn)
    fn()
    await flush()
  }
  function start(mode='ducks'){api.beginSound(mode);api.music(true,false)}
  return {api,music,start,requests,played,timers,events,document,next}
}

test('each mode loads its own packaged score and recovers after a connection error',async()=>{
  const tracks={ducks:'strawberry-strut',chaos:'chaos',apocalypse:'disco-defenders',classic:'classic'}
  for(const [mode,theme] of Object.entries(tracks)){
    const {start,requests,played,next,timers}=player()
    start(mode)
    requests[0].reject(new Error('offline'))
    await next()
    assert.deepEqual(requests.map(r=>r.url),Array(2).fill('./sound/'+theme+'.mp3'))
    assert.ok(statSync(new URL('../public/'+requests[1].url,import.meta.url)).size>0)
    requests[1].reply(theme)
    await flush()
    assert.deepEqual(played,[theme])
    assert.equal(timers.size,0)
  }
})

test('a stuck request, HTTP failure and bad audio exhaust the budget until back online',async()=>{
  const {api,start,requests,played,next,timers,events}=player()
  start()
  await next()
  assert.equal(requests[0].signal.aborted,true)
  await next()
  requests[1].reply('error page',false)
  await next()
  requests[2].reply(new Error('decode failed'))
  await flush()
  api.music(true,false)
  assert.equal(requests.length,3)
  assert.equal(timers.size,0)
  events.online()
  requests[3].reply('restored')
  await flush()
  assert.deepEqual(played,['restored'])
})

test('leaving play, hiding, muting or switching off music cancels a pending retry',async()=>{
  for(const action of ['leave','hide','mute','disable']){
    const {start,api,music,document,events,requests,played,timers}=player()
    start()
    requests[0].reject(new Error('offline'))
    await flush()
    if(action==='leave')api.music(false,false)
    if(action==='hide'){document.hidden=true;events.visibilitychange()}
    if(action==='mute')api.music(true,true)
    if(action==='disable'){music.checked=false;music.onchange()}
    events.online()
    assert.equal(timers.size,0)
    assert.equal(requests.length,1)
    assert.deepEqual(played,[])
  }
})

test('late decoding cannot replace a fresh loop even after switching back to the same mode',async()=>{
  const {start,played,requests,timers}=player()
  start('chaos')
  const stale=Promise.withResolvers()
  requests[0].reply(stale.promise)
  await flush()
  start('ducks')
  start('chaos')
  assert.equal(requests[1].signal.aborted,true)
  requests[2].reply('new')
  await flush()
  stale.resolve('old')
  await flush()
  assert.deepEqual(played,['new'])
  assert.equal(timers.size,0)
})

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{contents:`export * from './src/commentary'
    export {booth,originalEnd} from './src/booth'`,resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,write:false,format:'iife',globalName:'calls'
})

// Run the real scheduler against a marker player, with no wall clock or audio device.
function studio(localStorage){
  const talk={checked:true},played=[]
  const document={getElementById:id=>id==='talk'?talk:{},addEventListener(){}}
  const calls=runInNewContext(outputFiles[0].text+'\ncalls',{document,localStorage})
  const mic={addMarker(){},on(){},stop(){},play(name){played.push(name);return true}}
  calls.loadVoice({sound:{add:()=>mic},load:{once(_,fn){fn()},audio(){},start(){}}})
  const f={mode:'classic',players:[{burst:1},{burst:1}],holder:-1,jump:15}
  function frame(time){
    f.time=time
    calls.comment(f)
  }
  function dash(time,n=2,who=0){
    frame(time)
    for(let i=0;i<=n;i++){
      const event={what:i?'smash':'dash',who}
      assert.equal(calls.dashCount(event,f),i)
      calls.comment(f,event)
    }
  }
  return {calls,played,talk,frame,dash,f}
}

test('22 seconds between double calls, shared across runners, while bigger chains still get a shout',()=>{
  const {dash,frame,played}=studio()
  dash(6);frame(7.6)
  dash(12,2,1);frame(13.6)
  dash(18,3);dash(18.2,2,1);frame(19.8)
  dash(28,2,1);frame(29.6)
  assert.deepEqual(played.map(name=>name.split('-')[0]),['double','triple','double'])
})

test('rematches reset the timer and keep rotating every take before a refill',()=>{
  const {calls,dash,frame,played}=studio()
  const size=calls.booth.double.length
  assert.ok(size>=20)
  assert.equal(new Set(calls.booth.double.map(([start])=>start)).size,size)
  for(let i=0;i<2*size;i++){
    calls.resetVoice()
    dash(8);frame(9.6)
  }
  assert.equal(played.length,2*size)
  for(let i=0;i<played.length;i+=size)assert.equal(new Set(played.slice(i,i+size)).size,size)
  assert.notEqual(played[size],played[size-1])
  const familiar=played.flatMap((name,i)=>{
    const index=Number(name.split('-')[1])
    return calls.booth.double[index][0]>=calls.originalEnd?[i]:[]
  })
  assert.equal(familiar.length,4)
  for(let i=1;i<familiar.length;i++)assert.equal(familiar[i]-familiar[i-1],size/2)
})

test('muted hits still count without queuing speech or spending the cooldown',()=>{
  const {calls,dash,frame,played,talk}=studio()
  calls.silence(true);dash(6);calls.silence(false);frame(7.6)
  talk.checked=false;dash(12);talk.checked=true;frame(13.6)
  assert.deepEqual(played,[])
  dash(18);frame(19.6)
  assert.match(played[0],/^double-/)
})

test('a stale double never interrupts the countdown or a boss introduction',()=>{
  const {calls,dash,frame,played,f}=studio()
  dash(108.5);frame(110.1);frame(112);frame(116)
  calls.resetVoice()
  f.mode='apocalypse';f.team={wave:4}
  dash(116.1);frame(117.7);frame(119)
  f.team.wave=5;f.intro={kinds:['count'],elapsed:0}
  calls.quiet();frame(120)
  assert.deepEqual(played.map(name=>name.split('-')[0]),['ten','meetcount'])
})

test('a reload retains the remaining doubles and a new device starts on the original voice',()=>{
  const data=new Map()
  const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}
  const first=studio(storage),n=first.calls.booth.double.length
  const observed=[]
  for(let i=0;i<=n;i++){
    const {dash,frame,played}=studio(storage)
    dash(8);frame(9.6)
    observed.push(played[0])
  }
  assert.equal(new Set(observed.slice(0,n)).size,n)
  assert.notEqual(observed[n-1],observed[n])
  for(const key of ['go','team','steal','replay','bow','double']){
    const {calls,played}=studio()
    calls.verdict(key)
    const i=Number(played[0].split('-')[1])
    assert.ok(calls.booth[key][i][0]<calls.originalEnd,key)
  }
})

test('broken or unavailable storage never prevents a double call',()=>{
  for(const storage of [
    {getItem:()=>'{"left":[999],"last":0}'},
    {getItem:()=>'not json'},
    {getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}
  ]){
    const {dash,frame,played}=studio(storage)
    dash(8);frame(9.6)
    assert.match(played[0],/^double-/)
  }
})

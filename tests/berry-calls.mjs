import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{contents:"export * from './src/commentary';export {booth,freshEnd} from './src/booth'",
    resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,write:false,format:'iife',globalName:'commentary'
})

// Use a clocked microphone. A new marker must never cut in on a line that
// is already playing, even if several updates arrive in one room snapshot.
function studio(storage=new Map()){
  const toggle={checked:true},played=[],markers={},urls={}
  let time=0,until=0
  const document={getElementById:()=>toggle,addEventListener(){}}
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  const audio=runInNewContext(outputFiles[0].text+'\ncommentary',{document,localStorage})
  const sound={add(key){
    const map=markers[key]=new Map()
    return {
      get isPlaying(){return time<until},
      addMarker(m){map.set(m.name,m)},on(){},stop(){until=0},
      play(name){
        assert.ok(time>=until,'overlapping speech')
        assert.ok(map.has(name),name)
        played.push(name);until=time+map.get(name).duration
        return true
      }
    }
  }}
  audio.loadVoice({sound,load:{once(_,fn){fn()},audio(key,url){urls[key]=url},start(){}}})
  const f={time:0,mode:'ducks',players:[{x:0,y:0},{x:0,y:1}],holder:-1,pieces:[],
    flock:{lines:[[],[]],loose:[]}}
  function tick(t,event,wall=t){
    f.time=t;time=wall
    // The client receives a fresh immutable snapshot, followed by its notices.
    const frame=structuredClone(f)
    audio.comment(frame)
    if(event)audio.comment(frame,{who:0,...event})
    return played.at(-1)
  }
  return {audio,f,tick,played,markers,urls}
}
const line=(...ids)=>ids.map(id=>({id}))

test('all speech markers fit their slots, including the short Nigel interview',()=>{
  const {tick,markers,urls,audio}=studio()
  assert.equal(tick(0),'berries28')
  assert.equal(markers['berry-booth'].size,40)
  for(const [i,m] of [...markers['berry-booth'].values()].entries()){
    assert.equal(m.start,i*4+(i===36?2.145:0))
    assert.ok(m.duration>0&&m.start+m.duration<=(i+1)*4)
    if(i===32)assert.ok(m.duration<=1.47)
  }
  assert.match(urls['berry-booth'],/berry-booth\.mp3\?v=2$/)
  assert.match(urls.booth,/booth\.mp3\?v=3$/)
  const fresh=Object.values(audio.booth).flat().filter(([at])=>at<audio.freshEnd)
  assert.equal(fresh.length,24)
  assert.ok(fresh.every(([at,len])=>len<3.95&&at+len<=audio.freshEnd))
})

test('Nigel needs an actual strawberry on the local line, even with a rival present',()=>{
  const {audio,f,tick,played}=studio()
  f.flock.lines=[line(1),line(0)]
  assert.equal(tick(10,{what:'follow'}),'berries30')
  tick(17,{what:'follow',who:1})
  assert.equal(played.length,1)
  f.flock.lines[0]=[{id:8,gold:true}]
  assert.equal(tick(20,{what:'follow',gold:true}),'berries32')
  f.flock.lines[0]=line(4,1)
  assert.equal(tick(27,{what:'follow'}),'berries29')
  tick(50,{what:'follow'})
  assert.equal(played.length,3)
  tick(120)
  audio.verdict('duckWin')
  assert.equal(played.at(-1),'berries39')
  audio.resetVoice()
  assert.match(tick(10,{what:'follow'}),/^berries[89]$/,'Nigel takes a rematch off')
  tick(120);audio.verdict('duckWin')
  assert.equal(played.at(-1),'berries37')
  audio.resetVoice();audio.verdict('duckTie')
  assert.equal(played.at(-1),'berries26')
})

test('the whole punnet and half-family lines wait for the corresponding line size and cut',()=>{
  const {f,tick}=studio()
  f.flock.lines[0]=line(1,2,3,4,5,6,7)
  assert.equal(tick(5,{what:'follow'}),'berries31')
  f.flock.lines[1]=line(8,9,10)
  assert.equal(tick(15,{what:'snatch',target:1,count:3}),'berries33')
  assert.notEqual(tick(26,{what:'snatch',target:1,count:1}),'berries33')
})

test('Sir Floret follows a broccoli shield, never a carrot or an unknown pickup',()=>{
  for(const kind of ['broccoli','carrot',null]){
    const {f,tick}=studio()
    if(kind)f.pieces=[{x:2,y:0,kind,hidden:false}]
    tick(5)
    if(kind)f.pieces[0].hidden=true
    tick(5.05,{what:'veg'})
    assert.equal(tick(8,{what:'protect'})==='berries34',kind==='broccoli')
  }
})

test('a green tick can follow a busy mic only while the scattered berry is loose',()=>{
  for(const state of ['loose','caught','muted']){
    const {audio,f,tick,played}=studio()
    f.flock.lines[0]=line(4,2)
    tick(5,{what:'follow'})
    f.flock.lines[0]=line(4);f.flock.loose=line(2)
    tick(8,{what:'scatter'})
    tick(9.49);assert.equal(played.length,1)
    if(state==='caught'){f.flock.loose=[];f.flock.lines[1]=line(2)}
    if(state==='muted'){audio.silence(true);audio.silence(false)}
    tick(9.51)
    assert.equal(played.includes('berries38'),state==='loose')
  }
  assert.equal(studio().tick(10,{what:'scatter'}),'berries35')
})

test('the ten-second smoothie reminder requires berries and a timely announcement',()=>{
  const {f,tick}=studio()
  f.flock.lines[0]=line(4)
  assert.equal(tick(110),'berries36')
  assert.equal(studio().tick(110),'berries24')
  assert.equal(studio().tick(113),undefined)
})

test('commentary rotates across reloads and changes jump advice after the first warning',()=>{
  const saved=new Map()
  const chaos=()=>{
    const s=studio(saved)
    delete s.f.flock
    Object.assign(s.f,{mode:'chaos',jump:30})
    return s
  }
  const {tick,f}=chaos()
  assert.equal(tick(0),'go-0')
  assert.notEqual(chaos().tick(0),'go-0')
  Object.assign(f,{landing:{x:0,y:0},jump:5})
  assert.match(tick(25),/^trip[67]$/)
  assert.match(tick(55),/^closeRun-/)
  assert.match(tick(85),/^lastJump-/)
})

test('a boss introduction beats travel advice and a rescue cancels an obsolete jelly warning',()=>{
  const {audio,tick,played,f}=studio()
  delete f.flock
  Object.assign(f,{mode:'apocalypse',team:{wave:4},trip:{kind:'picnic',starts:115,ends:125}})
  assert.equal(tick(116.1),undefined)
  f.team.wave=5
  f.intro={kinds:['count'],elapsed:0}
  audio.quiet()
  assert.equal(tick(120),'meetcount-0')
  delete f.intro;delete f.trip
  f.team.jelly={seat:1,until:120}
  tick(120,undefined,124.6)
  delete f.team.jelly
  f.team.cheer={kind:'Jelly Rescue',until:124}
  tick(121,undefined,125.6);tick(124,undefined,128.6)
  assert.ok(!played.some(m=>m.startsWith('jellyHelp-')))
})

test('one voice line per boss slide, even across duplicate frames and on the first tick back',()=>{
  const {audio,tick,played,f}=studio()
  delete f.flock
  Object.assign(f,{mode:'apocalypse',team:{wave:9}})
  for(const time of [262,265,266,269.95])tick(time)
  assert.deepEqual(played,[])
  f.team.wave=10
  audio.quiet()
  for(let i=0;i<172;i++){
    f.intro={kinds:['donut','jelly'],elapsed:i/20}
    tick(270,{what:'wave'},270+i/20)
    tick(270,undefined,270+i/20)
    assert.equal(played.length,i<80?1:2)
  }
  delete f.intro
  tick(270,undefined,278.6);tick(274,undefined,282.6)
  assert.deepEqual(played,['meetdonut-0','meetjelly-0'])
})

test('Chaos waits for the boss entrance, then leaves the victory line available',()=>{
  const {audio,tick,played,f}=studio()
  delete f.flock
  Object.assign(f,{mode:'chaos',event:{kind:'boss',bossKind:'ice',starts:71,ends:83}})
  tick(67);tick(70.9)
  assert.deepEqual(played,[])
  audio.quiet()
  f.intro={kinds:['ice'],elapsed:0}
  tick(71);tick(71)
  delete f.intro
  tick(71,undefined,75.6)
  assert.deepEqual(played,['meetice-0'])
  f.chaosWin={who:0,kind:'ice'}
  tick(73,undefined,77.6)
  assert.match(played[1],/^moustache-/)
})

test('a late or muted arrival cannot talk over the second boss, and a rematch resets both slides',()=>{
  const {audio,tick,played,f}=studio()
  delete f.flock
  Object.assign(f,{mode:'apocalypse',team:{wave:10},intro:{kinds:['donut','jelly'],elapsed:2.5}})
  tick(270)
  audio.silence(true)
  f.intro.elapsed=4
  tick(270,undefined,271.5)
  audio.silence(false)
  f.intro.elapsed=6
  tick(270,undefined,273.5)
  assert.deepEqual(played,[])
  for(let round=0;round<2;round++){
    audio.resetVoice()
    f.intro.elapsed=0;tick(270)
    f.intro.elapsed=4;tick(270,undefined,274)
  }
  assert.deepEqual(played.map(n=>n.split('-')[0]),['meetdonut','meetjelly','meetdonut','meetjelly'])
})

test('busy crown races rotate replay introductions instead of announcing a fourth steal',()=>{
  const {audio,played,tick,f}=studio()
  delete f.flock
  Object.assign(f,{mode:'chaos',jump:16})
  for(const time of [4,10,16])tick(time,{what:'steal'})
  assert.equal(played.length,3)
  audio.describeReplay('steal')
  assert.equal(played.at(-1),'replay-0')
  audio.describeReplay('steal')
  assert.equal(played.at(-1),'rewind-0')
  audio.resetVoice()
  audio.describeReplay('steal')
  assert.match(played.at(-1),/^steal-/)
})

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
  const f={time:0,mode:'chaos',players:[{x:0,y:0},{x:0,y:1},{x:1,y:0}],holder:-1,pieces:[]}
  function tick(t,event,wall=t,seat=0){
    f.time=t;time=wall
    // The client receives a fresh immutable snapshot, followed by its notices.
    const frame=structuredClone(f)
    audio.comment(frame,undefined,seat)
    if(event)audio.comment(frame,{who:0,...event},seat)
    return played.at(-1)
  }
  return {audio,f,tick,played,markers,urls}
}

function teammates(){
  const s=studio()
  assert.equal(s.urls['team-radio'],undefined)
  s.audio.loadTeamVoice()
  assert.equal(s.urls['team-radio'],'./sound/team-radio.mp3')
  Object.assign(s.f,{mode:'apocalypse',team:{people:[0,1],lives:5,max:9,wave:1,goal:8,snacks:3,helpers:[0]}})
  return s
}

test('the two players get different spoken advice for the same full heart',()=>{
  for(const seat of [0,1]){
    const {tick,f,played,markers}=teammates()
    f.team.snacks=8
    f.pieces=[{kind:'apple',x:0,y:2}]
    assert.equal(tick(9,undefined,9,seat),seat?'apple-0':'cross-0')
    tick(9,undefined,9,seat);tick(12.9,undefined,12.9,seat)
    assert.equal(played.length,1)
    let end=0
    const slots=[...markers['team-radio'].values()].sort((a,b)=>a.start-b.start)
    assert.equal(slots.length,17)
    for(const {start,duration} of slots){
      assert.ok(start>=end&&duration>1&&duration<3.8)
      end=start+duration
    }
    assert.ok(end<=52.04)
  }
})

test('Dash coaching only reaches the rescuer in time, then the actual rescue gets a cheer',()=>{
  for(const seat of [0,1]){
    const {tick,f,played}=teammates()
    f.team.wave=2;f.team.jelly={seat:1,until:42}
    tick(38,undefined,38,seat);tick(39,undefined,39,seat)
    assert.deepEqual(played,seat?[]:['jellyDash-0'])
    delete f.team.jelly
    f.team.cheer={who:0,other:1,kind:'Jelly Rescue',healed:true,until:43.7}
    tick(42.3,undefined,42.3,seat)
    assert.match(played.at(-1),/^rescue-/)
  }
  const {tick,f,played}=teammates()
  f.team.jelly={seat:1,until:14}
  tick(12);tick(13)
  assert.equal(played.length,0)
})

test('one microphone covers boss strategy, follow-up and earned rewards without late repeats',()=>{
  const {tick,f,played}=teammates()
  f.team.wave=10;f.bosses=[{},{}]
  assert.equal(tick(276),'pairUp-0')
  tick(281)
  assert.equal(played.length,1)
  f.team.cheer={kind:'Double Trouble',until:283}
  assert.match(tick(282),/^teamHit-/)
  delete f.bosses
  f.team.cheer={kind:'Heroic Rescue',points:2,until:290}
  assert.equal(tick(289),'twoPoints-0')
  delete f.team.cheer
  f.team.healed={helpers:[0,1],until:296}
  assert.equal(tick(295,{what:'heal'}),'teamwork-0')
})

test('radio respects mute and waits for the opening line, even with repeated snapshots',()=>{
  const {tick,f,played,audio}=teammates()
  assert.match(tick(0),/^team-/)
  tick(2);tick(3.9)
  audio.silence(true);tick(7)
  assert.equal(played.length,1)
  audio.silence(false)
  assert.equal(tick(8),'cross-0')
  audio.resetVoice()
  f.team.wave=4
  tick(116.1)
  assert.equal(played.length,2)
})

test('active commentary loads the general booth and no retired mode audio',()=>{
  const {tick,markers,urls,audio}=studio()
  assert.match(tick(0),/^go-/)
  assert.equal(urls['berry-booth'],undefined)
  assert.equal(urls.berries,undefined)
  assert.ok([...markers.explore.values()].every(m=>m.start>=24&&m.duration>0&&m.duration<=4))
  assert.match(urls.booth,/booth\.mp3\?v=3$/)
  const fresh=Object.values(audio.booth).flat().filter(([at])=>at<audio.freshEnd)
  assert.equal(fresh.length,24)
  assert.ok(fresh.every(([at,len])=>len<3.95&&at+len<=audio.freshEnd))
})

test('the ten-second call plays once in Chaos and never interrupts an endless game',()=>{
  for(const mode of ['chaos','apocalypse']){
    const {tick,f,played}=studio()
    if(mode==='apocalypse')Object.assign(f,{mode,team:{wave:4}})
    for(const t of [109.5,110,110,110.5])tick(t)
    assert.equal(played.filter(x=>x.startsWith('ten-')).length,mode==='chaos'?1:0)
  }
})

test('commentary rotates across reloads and changes jump advice after the first warning',()=>{
  const saved=new Map()
  const chaos=()=>{
    const s=studio(saved)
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

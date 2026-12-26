import type Phaser from 'phaser'
import type {Frame,Notice} from '../shared/play'
import {accent,duckMusic,effect,routeEffect,setArcade,stopEffects} from './music'
import {booth,freshEnd,originalEnd} from './booth'
import {BerryCues} from './berry-cues'
import {nextBoss} from './team-timing'
import {bossIntroSeconds,bossIntroSettle,waveSeconds} from '../shared/survival'
import {DURATION,JUMP_WARNING} from '../shared/play'
import {directions,travelCall} from './explore-cues'
import type {Seat} from '../shared/play'

const toggle=document.getElementById('talk') as HTMLInputElement
const smashCalls=['double','triple','four','five']
const aliases:Record<string,string>={pair:'duo',bananas:'dentists',carrots:'dentists'}
// Keep alternate takes in rotation across rematches and replays.
const takes=new Map<string,number[]>()
const previous=new Map<string,number>()
// Keep track of the last take of each new joke across visits. Only save
// marker numbers, and ignore old slots if the recording changes.
const lastKey='street.booth.v3'
const recent:Record<string,number>={}
try{
  for(const [key,n] of Object.entries(JSON.parse(localStorage.getItem(lastKey)??'{}'))){
    if(typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<100&&key.length<32)recent[key]=n
  }
}catch{}
function remember(key:string,take:number){
  if(recent[key]===take)return
  recent[key]=take
  try{localStorage.setItem(lastKey,JSON.stringify(recent))}catch{}
}
// For double splats remember the entire remaining rotation as well.
const doubleKey='street.doubleCalls.v2'
try{
  const saved=JSON.parse(localStorage.getItem(doubleKey)??'null')
  const valid=(i:number)=>Number.isInteger(i)&&i>=0&&i<booth.double.length
  if(saved&&valid(saved.last)&&Array.isArray(saved.left)&&saved.left.every(valid)&&
    !saved.left.includes(saved.last)&&new Set(saved.left).size===saved.left.length){
    takes.set('double',saved.left)
    previous.set('double',saved.last)
  }
}catch{}
let engine:Phaser.Scene|undefined
let announcer:Phaser.Sound.BaseSound|undefined
let streetVoice:Phaser.Sound.BaseSound|undefined
export const loadingLineCount=8
let exploreVoice:Phaser.Sound.BaseSound|undefined
let lastDirection=''
let berries:AudioBuffer|undefined,berryVoice:Phaser.Sound.BaseSound|undefined
let loadingBerries=false,lastPop=-1,pickups=0
// Shorter takes release the music as soon as the last word has finished.
// Each four-second slot is trimmed to the lines that fit the current game.
const berryLengths=[
  .78,3.85,3.85,1.57,2.82,3.85,3.34,2,.99,1.38,2.23,1.81,1.74,1.19,
  3.85,3.85,1.73,3.85,3.85,1.65,3.85,3.85,2.17,3.85,3.33,3.34,2.02,3.85,
  1.87,3.85,3.56,2.21,1.47,3.85,3.30,2.57,1.65,3.15,3.82,3.82
]
const tripLengths:Record<number,number>={0:2.82,1:1.38,2:1.83,3:3.34,4:2.32,5:1.65,22:1.54}
const calls:Record<string,number[]>={
  start:[28,6,7],follow:[30,8,9],nigel:[29],golden:[32,10,11],parade:[31,27],
  deliver:[12,13,14,15],snatch:[16,17,18,19],family:[33,17],protect:[20,21],broccoli:[34,20,21],
  scatter:[35,22,23],green:[38],last:[24],sprint:[36,24],duckWin:[37,25],duckTie:[26],interview:[39]
}
export function loadBerries(){
  const scene=engine
  if(!scene||loadingBerries)return
  loadingBerries=true
  scene.load.once('filecomplete-audio-berry-booth',()=>{
    const mic=berryVoice=scene.sound.add('berry-booth')
    berryLengths.forEach((duration,i)=>mic.addMarker({name:'berries'+i,start:i*4+(i===36?2.145:0),duration}))
    mic.on('complete',restoreMusic)
    if(coachStep>=22&&coachStep<=27)coach(coachStep)
  })
  scene.load.audio('berry-booth','./sound/berry-booth.mp3?v=2')
  if(audio){
    scene.load.once('filecomplete-audio-berries',()=>{berries=scene.cache.audio.get('berries')})
    scene.load.audio('berries','./sound/berries.mp3')
  }
  scene.load.start()
}
function berryCall(cue:string){
  if(!canTalk()||!berryVoice||speaking())return false
  const tag='berries-'+cue
  let bag=takes.get(tag)
  if(!bag?.length){
    bag=calls[cue].slice()
    takes.set(tag,bag)
  }
  const options=bag.length>1?bag.filter(i=>i!==recent[tag]):bag
  const take=recent[tag]===undefined&&bag[0]>=28?bag[0]:options[Math.floor(Math.random()*options.length)]
  if(!berryVoice.play('berries'+take,{volume:1}))return false
  bag.splice(bag.indexOf(take),1);remember(tag,take);duckMusic(true)
  return true
}
let lesson:Phaser.Sound.BaseSound|undefined
let front=-1
let introduction='',defeat=0,announcedWave=0
let prizeCall='',prizeAt=0,cheerAt=-1,jellyAt=-1,bossWave=-1
let smashRun:number[]=[],dashTime:number[]=[],nextQuip='',playQuipAt=Infinity
let nextDouble=0
let coachStep=-1
type Duel='steal'|'block'
let pending:{kind:Duel;time:number}|undefined
let duels=0
let effects:AudioBuffer|undefined
const noises=['panic','chicken','toot','slip','bubble','duck','jump','vacuum']
let audio:AudioContext|undefined
// Fluttering lips for the impostor crown. Share Phaser's unlocked audio context.
function raspberry(){
  if(!audio||audio.state!=='running')return
  const ctx=audio,t=ctx.currentTime,g=ctx.createGain(),o=ctx.createOscillator()
  o.type='sawtooth'
  o.frequency.setValueAtTime(173,t)
  for(let n=0;n<11;n++){
    const at=t+n*.042
    o.frequency.linearRampToValueAtTime(149-n*5,at+.017)
    o.frequency.linearRampToValueAtTime(86-n*3,at+.04)
    g.gain.setValueAtTime(0,at)
    g.gain.linearRampToValueAtTime(.105,at+.012)
    g.gain.linearRampToValueAtTime(0,at+.041)
  }
  o.connect(g);routeEffect(o,g);o.start();o.stop(t+.47)
}
let soundAt=-5
let duckAt=-1
let off=false,started=false,last=-10
const canTalk=()=>!off&&toggle.checked&&!document.hidden
const heard=new Set<string>()
try{toggle.checked=localStorage.getItem('street.talk')!=='off'}catch{}
toggle.onchange=()=>{
  if(!toggle.checked)stopSpeaking()
  try{localStorage.setItem('street.talk',toggle.checked?'on':'off')}catch{}
}
export function loadVoice(scene?:Phaser.Scene){
  if(engine||!scene)return
  engine=scene
  if('context' in scene.sound)audio=scene.sound.context as AudioContext
  scene.load.once('filecomplete-audio-booth',()=>{
    const mic=announcer=scene.sound.add('booth')
    for(const [cue,clips] of Object.entries(booth)){
      clips.forEach(([start,duration],i)=>mic.addMarker({name:cue+'-'+i,start,duration}))
    }
    mic.on('complete',restoreMusic)
  })
  scene.load.audio('booth','./sound/booth.mp3?v=3')
  scene.load.once('filecomplete-audio-streets',()=>{
    const voice=streetVoice=scene.sound.add('streets')
    for(let i=0;i<loadingLineCount;i++)voice.addMarker({name:'street'+i,start:i*4,duration:3.93})
    voice.on('complete',restoreMusic)
  })
  scene.load.audio('streets','./sound/streets.mp3')
  scene.load.once('filecomplete-audio-explore',()=>{
    const mic=exploreVoice=scene.sound.add('explore')
    for(const id of Object.values(directions).flat())mic.addMarker({name:'trip'+id,start:id*4,duration:tripLengths[id]??3.92})
    mic.on('complete',restoreMusic)
  })
  scene.load.audio('explore','./sound/explore.mp3?v=2')
  if(audio){
    scene.load.once('filecomplete-audio-arcade',()=>setArcade(scene.cache.audio.get('arcade')))
    scene.load.audio('arcade','./sound/arcade.mp3')
    scene.load.once('filecomplete-audio-mischief',()=>{effects=scene.cache.audio.get('mischief')})
    scene.load.audio('mischief','./mischief.mp3')
  }
  scene.load.start()
  if(coachStep>=0)coach(coachStep)
}
const speaking=()=>announcer?.isPlaying||lesson?.isPlaying||streetVoice?.isPlaying||berryVoice?.isPlaying||exploreVoice?.isPlaying
export function loadingLine(index:number){
  if(canTalk()&&!speaking()&&streetVoice?.play('street'+index,{volume:1}))duckMusic(true)
}
export function stopLoadingLine(){
  if(streetVoice?.isPlaying){streetVoice.stop();restoreMusic()}
}
function restoreMusic(){
  if(!speaking())duckMusic(false)
}
function stopSpeaking(){
  pending=undefined;prizeCall=nextQuip=''
  berryRace.clear()
  announcer?.stop();lesson?.stop();streetVoice?.stop();berryVoice?.stop();exploreVoice?.stop();restoreMusic()
}
export function quiet(){stopEffects();stopSpeaking()}
export function celebrate(){if(!off)accent('victory')}
export function verdict(cue:string){
  if(cue==='duckWin'||cue==='duckTie'){
    if(cue==='duckWin'&&heard.has('nigel')&&berryCall('interview'))return true
    if(berryCall(cue))return true
    // The separate Berry Bonkers commentary may still be downloading.
    return speak(cue==='duckTie'?'tie':'whistle')
  }
  return speak(cue)
}
export function silence(mute:boolean){
  off=mute
  if(mute)quiet()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet()})
export function resetVoice(){
  introduction='';lastDirection='';defeat=announcedWave=0;front=-1
  smashRun=[];dashTime=[];prizeCall=nextQuip='';cheerAt=jellyAt=bossWave=-1;playQuipAt=Infinity;nextDouble=0
  // Rest the strawberry gag (and its podium callback) on the next rematch.
  berryRace=new BerryCues(!heard.has('nigel'),!heard.has('green'));previousBerry='';duels=0
  coachStep=-1;lastPop=-1;pickups=0
  quiet();last=-10;heard.clear();started=false;soundAt=-5;duckAt=-1
}
function speak(name:string){
  const key=aliases[name]??name,clips=booth[key]
  if(!clips||!announcer||!canTalk()||speaking())return false
  let bag=takes.get(key)
  if(!bag?.length){
    bag=clips.map((_,i)=>i)
    takes.set(key,bag)
  }
  const lastTake=key==='double'?previous.get(key):recent[key]
  const options=bag.length>1?bag.filter(i=>i!==lastTake):bag
  // Lead each event with the original commentator where available.
  let pool=options
  if(key==='double'){
    // Space the two familiar "two in one" lines half a rotation apart.
    const familiar=bag.length===Math.floor(clips.length*.75)||bag.length===Math.floor(clips.length*.25)
    pool=options.filter(i=>(clips[i][0]>=originalEnd)===familiar)
  }else if(lastTake===undefined){
    pool=options.filter(i=>clips[i][0]<freshEnd)
    if(!pool.length)pool=options.filter(i=>clips[i][0]<originalEnd)
  }
  if(!pool.length)pool=options
  const take=pool[Math.floor(Math.random()*pool.length)]
  if(!announcer.play(key+'-'+take,{volume:1}))return false
  bag.splice(bag.indexOf(take),1)
  if(key==='double'){
    previous.set(key,take)
    try{localStorage.setItem(doubleKey,JSON.stringify({last:take,left:bag}))}catch{}
  }else if(clips.length>1)remember(key,take)
  duckMusic(true)
  return true
}
// Keep the instructional recordings without decoding three more long
// voice reels on every phone that starts a race.
const lessons=[['stadium',0,6],['teammates',6,11],['royal-mic',11,22]] as const
const loadingLessons=new Set<string>()
export function coach(step:number){
  coachStep=step
  stopSpeaking()
  if(step>=22&&step<28){
    loadBerries()
    if(canTalk()&&berryVoice?.play('berries'+(step-22),{volume:1}))duckMusic(true)
    return
  }
  const scene=engine,pack=lessons.find(([,a,b])=>step>=a&&step<b)
  if(!pack||!scene||!canTalk())return
  const [key,first]=pack
  if(!scene.cache.audio.exists(key)){
    if(loadingLessons.has(key))return
    loadingLessons.add(key)
    scene.load.once('filecomplete-audio-'+key,()=>{
      loadingLessons.delete(key)
      if(coachStep>=first&&coachStep<pack[2])coach(coachStep)
    })
    scene.load.audio(key,'./'+key+'.mp3')
    scene.load.start()
    return
  }
  lesson?.destroy()
  lesson=scene.sound.add(key)
  lesson.addMarker({name:'coach',start:(step-first)*4,duration:3.78})
  lesson.on('complete',restoreMusic)
  if(lesson.play('coach',{volume:1}))duckMusic(true)
}
export function trophyCall(){speak('trophy')}
// Give the biggest smash in a single dash one call. A larger chain
// supersedes its previous call while the commentator is still waiting.
export function dashCount(e:Notice,f:Frame){
  const i=e.who
  if(e.what==='dash'){
    dashTime[i]=f.time;smashRun[i]=0
  }
  if(e.what!=='smash'||f.time-(dashTime[i]??-10)>1.6)return 0
  const run=++smashRun[i],cue=smashCalls[run-2]
  // Overlapping dashes share one microphone. Keep the biggest chain.
  if(cue&&canTalk()&&run-2>smashCalls.indexOf(nextQuip)){
    nextQuip=cue
    playQuipAt=run>=5?f.time:dashTime[i]+1.56
  }
  return run
}
function stadiumCue(f:Frame,e?:Notice){
  const team=f.team,c=team?.cheer,trap=team?.jelly
  if(e){
    if((e.what==='hit'||e.what==='drop')&&f.players[e.who].revenge)return 'revenge'
    return ''
  }
  if(team){
    const win=team.defeats?.at(-1)
    if(win&&win.id!==defeat){
      defeat=win.id;nextQuip=''
      if(c)cheerAt=c.until
      if((team.defeats?.length??0)>1)return 'bothDown'
      if(!win.healed)return 'fullHearts'
      return (team.bossesBeaten??0)%2?'bossHeart':'moreHearts'
    }
    if(team.wave!==announcedWave){
      announcedWave=team.wave
      if(team.wave===5)return 'boss'
      if(team.wave>=10&&team.wave%5===0)return 'duo'
      if(team.wave===6)return 'disasters'
      if(team.wave===2)return 'crowded'
      if(team.wave===4||team.wave%10===7)return 'faster'
    }
  }
  if(c&&c.until!==cheerAt){
    cheerAt=c.until
    if(c.kind==='Double Trouble')return 'teamHit'
    if(c.kind==='Boss Down')return 'bossDown'
    if(c.kind==='Heroic Rescue'||c.kind==='Jelly Rescue')return 'rescue'
    if(c.kind==='High Five'&&team!.wave===1)return 'highFive'
  }
  if(trap&&trap.until!==jellyAt){jellyAt=trap.until;return 'jellyHelp'}
  if(!team&&f.bosses?.length&&bossWave!==0&&f.mode!=='chaos'){
    bossWave=0
    return f.bosses.length>1?'pair':'boss'
  }
  if(team?.wave===11&&f.time%30<.35&&!heard.has('tenWaves'))return 'tenWaves'
  if(nextQuip&&f.time>=playQuipAt){
    const quip=nextQuip;nextQuip=''
    if(quip==='double'&&(f.time<nextDouble||prizeCall))return ''
    if(f.time-playQuipAt<1)return quip
  }
  return ''
}
const teamReplay:Record<string,string>={
  bossDown:'bossDown',doubleTrouble:'teamHit',jellyRescue:'rescue',rescue:'rescue',highFive:'highFive',heal:'heal'
}
function introduceReplay(){
  const options=['replay','rewind','replay2']
  const index=((recent.replayIntro??-1)+1)%options.length
  if(!speak(options[index]))return false
  remember('replayIntro',index)
  return true
}
export function describeReplay(moment:string){
  quiet()
  // After a busy crown race introduce the slow motion instead of
  // announcing another steal the players have just heard live.
  if(duels>=3&&['steal','block','pop'].includes(moment))return introduceReplay()
  if(['deliver','snatch','scatter','protect','golden','follow'].includes(moment)&&berryCall(moment))return true
  if(teamReplay[moment]&&speak(teamReplay[moment]))return true
  if(moment==='chaosBoss')return speak('moustache')
  if(moment==='pop'&&speak('steal'))return true
  if((moment==='steal'||moment==='block')&&speak(moment))return true
  return introduceReplay()
}
export function antics(f:Frame,seat:number,e?:Notice){
  if(!f.mode||f.mode==='classic'||!effects||off||document.hidden||f.time<0||f.done)return
  let sound=''
  if(e){
    if(e.what==='fake'){raspberry();return}
    if(e.what==='power'&&(e.who===seat||e.target===seat||e.power==='chicken'))sound=e.power||''
    if(e.what==='jump'||(e.who===seat&&e.what==='slip'))sound=e.what
  }else{
    const p=f.players[seat]
    if(f.duck&&f.event&&duckAt!==f.event.starts){duckAt=f.event.starts;sound='duck'}
    else if(p.burst>1.1&&f.time-soundAt>3&&f.pieces.some(o=>o.panic&&!o.hidden&&Math.hypot(o.x-p.x,o.y-p.y)<36))sound='panic'
  }
  if(noises.includes(sound)&&f.time-soundAt>1.25){
    effect(effects,sound==='panic'?.46:.85,1,noises.indexOf(sound)*3,1.4)
    soundAt=f.time
  }
}
// A quick run of pickups gets short pops. Leave gaps in the commentary
// for blender deliveries, golden berries and steals.
let berryRace=new BerryCues()
let previousBerry=''
function berryComment(f:Frame,e:Notice|undefined,seat:Seat){
  if(!canTalk()||f.time<0||f.done||f.time>=DURATION-4)return
  if(f.time>=DURATION-14){
    if(!e&&f.time>=DURATION-10&&f.time<DURATION-9&&!heard.has('last')){
      if(berryCall(f.flock!.lines[seat].length?'sprint':'last'))heard.add('last')
    }
    return
  }
  if(!started&&!e&&f.time<3){
    if(berryCall('start')){started=true;last=f.time}
    return
  }
  if(e)berryRace.event(f,e,seat,heard,last,previousBerry)
  const cue=berryRace.ready(f,last)
  if(cue&&berryCall(cue)){
    previousBerry=cue
    heard.add(cue);last=f.time;berryRace.clear()
  }
}
export function berryEffect(e:Notice,seat:number,time:number){
  if(!berries||off||document.hidden||e.who!==seat&&e.target!==seat)return false
  const index=e.what==='follow'?(e.gold?1:0):e.what==='snatch'?2:e.what==='deliver'?3:
    e.what==='scatter'?4:e.what==='protect'?5:-1
  if(index<0)return false
  // Never swallow a rare golden berry's sparkle during a chain of pickups.
  if(index===0&&time-lastPop<.28)return true
  if(index<2)lastPop=time
  const slot=index===0&&pickups++%4===0?6:index
  return effect(berries,index===0?.58:.84,index===0?1+(e.id%5)*.045:1,slot*2,1.65)
}
// A marker only speaks while it is useful. If another line is finishing,
// try again on the next frame without adding stale directions to a queue.
function explainTrip(f:Frame,seat:Seat,e?:Notice){
  if(!exploreVoice||!canTalk())return false
  const call=travelCall(f,seat,e)
  if(!call||lastDirection===call.key||heard.has('trip-'+call.cue))return false
  if(call.cue==='pool'&&!f.flock?.lines[seat].length)return false
  if(speaking()||f.time-last<4)return false
  const bag=directions[call.cue],tag='directions-'+call.cue
  const i=((previous.get(tag)??-1)+1)%bag.length
  if(!exploreVoice.play('trip'+bag[i],{volume:1}))return false
  previous.set(tag,i);lastDirection=call.key;last=f.time
  if(call.cue==='bank'||call.cue==='pool'||call.cue==='chestWon'||call.cue==='jump')heard.add('trip-'+call.cue)
  berryRace.clear();prizeCall=nextQuip=''
  duckMusic(true)
  return true
}
export function comment(f:Frame,e?:Notice,seat:Seat=0){
  if(f.flock){
    loadBerries()
    berryRace.observe(f)
    if(!explainTrip(f,seat,e))berryComment(f,e,seat)
    return
  }
  if(f.time<0||f.done||!f.team&&f.time>=DURATION-3.5)return
  if(f.intro){
    // Game time is frozen. Use the room's slide clock so a late reconnect
    // never starts a line that would drown out the next boss or the restart.
    const {kinds,elapsed}=f.intro
    const index=Math.floor(elapsed/bossIntroSeconds),kind=kinds[index]
    const key=(f.team?.wave??0)+'-'+index
    if(f.team)announcedWave=f.team.wave
    if(!e&&kind&&key!==introduction){
      const cue='meet'+kind
      const left=(index+1)*bossIntroSeconds-elapsed+(index===kinds.length-1?bossIntroSettle:0)
      if(booth[cue]?.every(([,length])=>length<=left)&&speak(cue)){
        introduction=key;last=f.time
      }
    }
    return
  }
  // Leave the end of each sentence clear of the whistle. Reserve the
  // ten-second call even if a steal and a smash happen together.
  if(!f.team&&f.time>=DURATION-13.5&&f.time<DURATION-9){
    if(f.time>=DURATION-10&&!e&&!heard.has('ten')&&speak('ten')){
      heard.add('ten');last=f.time
    }
    return
  }
  // Leave room for the entrance without saying the boss's name early.
  if(f.team&&nextBoss(f.team.wave,f.time)||
    f.event?.kind==='boss'&&f.time<f.event.starts){
    prizeCall=nextQuip=''
    return
  }
  if(f.team){
    if(prizeCall==='jellyHelp'&&!f.team.jelly)prizeCall=''
    if(e?.what==='wave'&&[2,4,6].includes(f.team.wave))return
  }
  if(!pending&&!prizeCall&&!f.team?.jelly&&!f.team?.defeats?.length&&explainTrip(f,seat,e))return
  // A steal can coincide with a smash or a snack. Give the latest duel
  // the next gap in the commentary, without cutting a sentence in half.
  if(canTalk()&&(e?.what==='steal'||e?.what==='block'))
    pending={kind:e.what,time:f.time}
  if(f.mode==='chaos'&&!e){
    const event=f.event
    const warning=event&&event.kind!=='boss'&&f.time<=event.starts+.6
    const key=f.chaosWin?'victory':warning?'surprise'+event.starts:''
    if(key&&!heard.has(key)){
      const kind=event?.kind
      const cue=f.chaosWin?'moustache':kind==='pudding'?'puddingRoad':kind==='shrink'?'tiny':kind==='tiny'?'tinyTown':kind
      if(cue&&speak(cue)){heard.add(key);last=f.time;prizeCall=nextQuip=''}
      return
    }
  }
  if(pending){
    if(f.time-pending.time>4)pending=undefined
    else{
      if(speak(pending.kind)){pending=undefined;duels++;last=f.time;started=true}
      return
    }
  }
  const stadiumCueNow=stadiumCue(f,e)
  // Keep an invitation to use the free dash from repeating on every hit.
  // Rescue and boss warnings still take priority whenever they happen.
  const repeated=heard.has(stadiumCueNow)&&['revenge','highFive','smash','triple','four','five'].includes(stadiumCueNow)
  const celebrating=['bossHeart','moreHearts','fullHearts','bothDown'].includes(prizeCall)
  if(stadiumCueNow&&!repeated&&(!celebrating||stadiumCueNow==='bothDown')&&canTalk()){
    prizeAt=f.time;prizeCall=stadiumCueNow
  }
  if(prizeCall){
    if(f.time-prizeAt>(celebrating?3.9:2.1))prizeCall=''
    else if(f.time-last>=3.8&&speak(prizeCall)){
      // All players share this cooldown. Only a take that actually played counts.
      if(prizeCall==='double')nextDouble=f.time+22
      last=f.time;heard.add(prizeCall);prizeCall='';return
    }else return
  }
  let cue=''
  if(!e){
    if(!started&&f.time<3)cue=f.team?'team':f.mode==='chaos'?'go':'legs'
    else if(f.landing&&lastDirection!=='jump'+Math.round(f.time+f.jump)&&
      f.jump<=(f.jumpWarning??JUMP_WARNING)&&f.jump>(f.jumpWarning??JUMP_WARNING)-.7){
      const contenders=f.players.filter(p=>Math.hypot(p.x-f.landing!.x,p.y-f.landing!.y)<72)
      cue=f.time>DURATION-40?'lastJump':contenders.length>=2&&!heard.has('closeRun')?'closeRun':heard.has('parachute')?'target':'parachute'
    }
    else if(f.mode!=='chaos'&&f.event&&f.time>=f.event.starts&&f.time<f.event.starts+1&&f.event.kind!=='boss')
      cue=f.event.kind==='pudding'?'puddingRoad':f.event.kind
    else if((f.royal??0)>=15&&(f.royal??0)<16)cue='royal'
  }else if(e.what==='power')cue=e.power||''
  else if(e.what==='save'&&e.who===f.holder)cue='bacon'
  else if(e.what==='drop'&&f.holder<0)cue=e.at?(heard.has('looseBounce')?'legsBounce':'looseBounce'):'loose'
  else if(e.what==='grab'&&e.who===f.holder)cue='glove'
  else if(e.what==='smash'&&!f.players[e.who].burst)cue=heard.has('smash')?'tuesday':'smash'
  else if(e.what==='smash'&&!nextQuip&&smashRun[e.who]===1&&!heard.has('smash')&&canTalk()){
    nextQuip='smash';playQuipAt=dashTime[e.who]+1.56
  }
  else if(e.what==='jump')cue=heard.has('jump')?'springs':'jump'
  else if(e.what==='wave'&&f.team&&(f.team.wave%5===0||f.team.wave===11))return
  else if(['slip','heal','wave'].includes(e.what))cue=e.what
  if(!e&&!f.team&&f.holder>=0&&f.players.every((p,i)=>i===f.holder||p.score<f.players[f.holder].score)){
    if(!cue&&front!==-1&&front!==f.holder&&f.time>7)cue='newLeader'
    front=f.holder
  }
  if(f.team&&e?.what==='wave'&&f.team.wave%3===1)heard.clear()
  // More recordings should not make ordinary events speak more often.
  if(!cue||heard.has(cue)&&cue!=='wave'&&cue!=='glove')return
  // Leave space for a world event or the next wave. Avoid talking over every
  // pickup or repeating a line when two players trigger the same joke.
  const priority=cue==='wave'||cue===f.event?.kind||['target','lastJump','closeRun','parachute','newLeader','looseBounce','legsBounce'].includes(cue)
  if(!priority&&!f.team&&f.jump>(f.jumpWarning??JUMP_WARNING)&&f.jump<(f.jumpWarning??JUMP_WARNING)+4)return
  const untilNext=f.team?waveSeconds-f.time%waveSeconds:(f.event?.starts??Infinity)-f.time
  if(f.time-last<(priority?4:8)||(!priority&&untilNext>0&&untilNext<4)||
    !f.team&&f.time>DURATION-4)return
  if(speak(cue)){last=f.time;heard.add(cue);started=true}
}

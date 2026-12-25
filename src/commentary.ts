import type Phaser from 'phaser'
import type {Frame,Notice} from '../shared/play'
import {duckMusic} from './music'
import {nextBoss} from './team-timing'
import {waveSeconds} from '../shared/survival'
import {DURATION,JUMP_WARNING} from '../shared/play'

// Each four-second slot contains one call and its own breath of silence.
const calls=['go','','','chicken','toot','giant','slip','bubble','clones','vacuum',
  'smash','jump','duck','rain','frenzy','disco','jelly','tiny','team','heal','wave','replay','replay2','royal']
const toggle=document.getElementById('talk') as HTMLInputElement
const music=document.getElementById('music') as HTMLInputElement
const extras=['photo','tie','bow','whistle','lastGasp','oneHeart','bananas','pudding','carrots','dentists',
  'legs','target','springs','tuesday','bacon','loose','ten','glove','banana','rewind']
const stadiumCalls=['coach0','coach1','coach2','coach3','coach4','coach5','double','triple','four','five','revenge','boss','pair','bossDown','jellyHelp','rescue','highFive','trophy','tenWaves','swap']
let stadium:Phaser.Sound.BaseSound|undefined
const teamCalls=['coach6','coach7','coach8','coach9','coach10','meetcount','meetdonut','meetjelly','meetice',
  'duo','bossHeart','moreHearts','fullHearts','teamHit','faster','disasters','crowded','bothDown']
let teammates:Phaser.Sound.BaseSound|undefined
const royalCalls=['coach11','coach12','coach13','coach14','coach15','coach16','looseBounce','legsBounce','closeRun','parachute','lastJump','newLeader',
  'coach17','coach18','coach19','coach20','coach21','custard','peas','mirage','rush','rebellion','tinyTown','moustache']
let royalMic:Phaser.Sound.BaseSound|undefined
let front=-1
let introduction='',defeat=0,announcedWave=0
let prizeCall='',prizeAt=0,cheerAt=-1,jellyAt=-1,bossWave=-1
let smashRun:number[]=[],dashTime:number[]=[],nextQuip='',playQuipAt=Infinity
let coachStep=-1
let pressbox:Phaser.Sound.BaseSound|undefined
let heist:Phaser.Sound.BaseSound|undefined
type Duel='steal'|'block'
const takes:Record<Duel,number[]>={steal:[],block:[]}
let pending:{kind:Duel;time:number}|undefined
let fanfare:Phaser.Sound.WebAudioSound|Phaser.Sound.HTML5AudioSound|undefined
let voice:Phaser.Sound.BaseSound|undefined
let effects:Phaser.Sound.BaseSound|undefined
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
    g.gain.linearRampToValueAtTime(effectVolume(.055),at+.012)
    g.gain.linearRampToValueAtTime(0,at+.041)
  }
  o.connect(g);g.connect(ctx.destination);o.start();o.stop(t+.47)
}
let soundAt=-5
let duckAt=-1
let off=false,loading=false,started=false,last=-10
const heard=new Set<string>()
try{toggle.checked=localStorage.getItem('street.talk')!=='off'}catch{}
toggle.onchange=()=>{
  if(!toggle.checked)stopSpeaking()
  try{localStorage.setItem('street.talk',toggle.checked?'on':'off')}catch{}
}
export function loadVoice(scene?:Phaser.Scene){
  if(voice||loading||!scene)return
  loading=true
  if('context' in scene.sound)audio=scene.sound.context as AudioContext
  scene.load.once('filecomplete-audio-stadium',()=>{
    stadium=scene.sound.add('stadium')
    stadiumCalls.forEach((name,i)=>stadium!.addMarker({name,start:4*i,duration:3.78}))
    stadium.on('complete',restoreMusic)
    if(coachStep>=0&&coachStep<6)coach(coachStep)
  })
  scene.load.audio('stadium','./stadium.mp3')
  scene.load.once('filecomplete-audio-teammates',()=>{
    teammates=scene.sound.add('teammates')
    teamCalls.forEach((name,i)=>teammates!.addMarker({name,start:4*i,duration:3.78}))
    teammates.on('complete',restoreMusic)
    if(coachStep>=6&&coachStep<11)coach(coachStep)
  })
  scene.load.audio('teammates','./teammates.mp3')
  scene.load.once('filecomplete-audio-royalMic',()=>{
    royalMic=scene.sound.add('royalMic')
    royalCalls.forEach((name,i)=>royalMic!.addMarker({name,start:4*i,duration:3.78}))
    royalMic.on('complete',restoreMusic)
    if(coachStep>=11)coach(coachStep)
  })
  scene.load.audio('royalMic','./royal-mic.mp3')
  scene.load.once('filecomplete-audio-heist',()=>{
    heist=scene.sound.add('heist')
    for(let i=0;i<12;i++)heist.addMarker({name:'duel'+i,start:4*i,duration:3.52})
    heist.on('complete',restoreMusic)
  })
  scene.load.audio('heist','./heist.mp3')
  scene.load.once('filecomplete-audio-announcer',()=>{
    voice=scene.sound.add('announcer')
    calls.forEach((name,i)=>{if(name)voice!.addMarker({name,start:4*i,duration:3.8})})
    voice.on('complete',restoreMusic)
  })
  scene.load.once('filecomplete-audio-pressbox',()=>{
    pressbox=scene.sound.add('pressbox')
    extras.forEach((name,i)=>pressbox!.addMarker({name,start:4*i,duration:3.86}))
    pressbox.on('complete',restoreMusic)
  })
  scene.load.once('filecomplete-audio-fanfare',()=>{
    fanfare=scene.sound.add('fanfare') as typeof fanfare
  })
  scene.load.audio('pressbox','./pressbox.mp3')
  scene.load.audio('fanfare','./fanfare.mp3')
  scene.load.audio('announcer','./commentator.mp3?v=2')
  scene.load.once('filecomplete-audio-mischief',()=>{
    effects=scene.sound.add('mischief')
    noises.forEach((name,i)=>effects!.addMarker({name,start:3*i,duration:1.4}))
  })
  scene.load.audio('mischief','./mischief.mp3')
  scene.load.start()
}
const speaking=()=>royalMic?.isPlaying||teammates?.isPlaying||stadium?.isPlaying||voice?.isPlaying||pressbox?.isPlaying||heist?.isPlaying
function restoreMusic(){
  if(speaking())return
  duckMusic(false)
  if(fanfare?.isPlaying)fanfare.volume=.52
}
function stopSpeaking(){
  pending=undefined
  royalMic?.stop();teammates?.stop();stadium?.stop();voice?.stop();pressbox?.stop();heist?.stop();restoreMusic()
}
export function quiet(){fanfare?.stop();effects?.stop();stopSpeaking()}
export function celebrate(){
  if(!off&&!document.hidden&&music.checked)fanfare?.play({volume:.52})
}
export function verdict(cue:string){
  if(speak(cue)&&fanfare?.isPlaying)fanfare.volume=.105
}
export function silence(mute:boolean){
  off=mute
  if(mute)quiet()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet()})
export function resetVoice(){
  introduction='';defeat=announcedWave=0;front=-1
  smashRun=[];dashTime=[];prizeCall=nextQuip='';cheerAt=jellyAt=bossWave=-1;playQuipAt=Infinity
  quiet();last=-10;heard.clear();started=false;soundAt=-5;duckAt=-1
}
function speak(name:string){
  const mic=royalCalls.includes(name)?royalMic:name.startsWith('duel')?heist:teamCalls.includes(name)?teammates:stadiumCalls.includes(name)?stadium:
    extras.includes(name)?pressbox:calls.includes(name)?voice:undefined
  if(!mic||off||!toggle.checked||document.hidden||speaking())return false
  if(!mic.play(name,{volume:1}))return false
  duckMusic(true)
  return true
}
export function coach(step:number){
  coachStep=step
  stopSpeaking()
  if(step>=0)speak('coach'+step)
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
  const run=++smashRun[i]
  if(run>=2&&run<=5){
    nextQuip=stadiumCalls[4+run]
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
    if(f.time-playQuipAt<1)return quip
  }
  return ''
}
export function effectVolume(normal:number){
  return speaking()?normal*.25:normal
}
function callDuel(kind:Duel){
  const bag=takes[kind]
  if(!bag.length)for(let i=0;i<6;i++)bag.push((kind==='steal'?0:6)+i)
  const index=Math.floor(Math.random()*bag.length)
  if(!speak('duel'+bag[index]))return false
  bag.splice(index,1)
  return true
}
export function describeReplay(which:number,moment:string){
  quiet()
  if(moment==='chaosBoss')return speak('moustache')
  if(moment==='pop'&&callDuel('steal'))return true
  if((moment==='steal'||moment==='block')&&callDuel(moment))return true
  return speak(['replay','rewind','replay2'][which%3])
}
export function antics(f:Frame,seat:number,e?:Notice){
  if(!f.mode||f.mode==='classic'||!effects||off||document.hidden||f.time<0)return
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
    effects.play(sound,{volume:effectVolume(sound==='panic'?.24:.48)})
    soundAt=f.time
  }
}
export function comment(f:Frame,e?:Notice){
  if(f.time<0||f.done||!f.team&&f.time>=DURATION)return
  if(f.team){
    const wave=f.team.wave,lead=wave*waveSeconds-f.time
    const preview=nextBoss(wave,f.time)
    if(preview){
      const key=wave+'-'+preview.index
      if(!e&&key!==introduction&&preview.age<.9&&speak('meet'+preview.kind)){
        introduction=key;last=f.time
      }
      prizeCall=nextQuip=''
      return
    }
    // Don't let a routine smash joke run over a boss introduction.
    if(wave%5===4&&lead<(wave===4?5:8)+3.85)return
    if(e?.what==='wave'&&[2,4,6].includes(wave))return
  }
  // A steal can coincide with a smash or a snack. Give the latest duel
  // the next gap in the commentary, without cutting a sentence in half.
  if(!off&&toggle.checked&&!document.hidden&&(e?.what==='steal'||e?.what==='block'))
    pending={kind:e.what,time:f.time}
  if(f.mode==='chaos'&&!e){
    const event=f.event
    const warning=event&&f.time<=event.starts+.6
    const key=f.chaosWin?'victory':warning?'surprise'+event.starts:''
    if(key&&!heard.has(key)){
      const kind=event?.kind
      const cue=f.chaosWin?'moustache':kind==='shrink'?'tiny':kind==='tiny'?'tinyTown':
        kind==='boss'&&event?.bossKind?'meet'+event.bossKind:kind
      if(cue&&speak(cue)){heard.add(key);last=f.time;prizeCall=nextQuip=''}
      return
    }
  }
  if(pending){
    if(f.time-pending.time>4)pending=undefined
    else{
      if(callDuel(pending.kind)){pending=undefined;last=f.time;started=true}
      return
    }
  }
  const stadiumCueNow=stadiumCue(f,e)
  const celebrating=['bossHeart','moreHearts','fullHearts','bothDown'].includes(prizeCall)
  if(stadiumCueNow&&(!celebrating||stadiumCueNow==='bothDown')&&!off&&toggle.checked&&!document.hidden){
    prizeAt=f.time;prizeCall=stadiumCueNow
  }
  if(prizeCall){
    if(f.time-prizeAt>(celebrating?3.9:2.1))prizeCall=''
    else if(f.time-last>=3.8&&speak(prizeCall)){
      last=f.time;heard.add(prizeCall);prizeCall='';return
    }else return
  }
  let cue=''
  if(!e){
    if(!started&&f.time<3)cue=f.team?'team':f.mode==='chaos'?'go':'legs'
    else if(!f.team&&f.time>=DURATION-10&&f.time<DURATION-9)cue='ten'
    else if(f.landing&&f.jump<=JUMP_WARNING&&f.jump>JUMP_WARNING-.7){
      const contenders=f.players.filter(p=>Math.hypot(p.x-f.landing!.x,p.y-f.landing!.y)<72)
      cue=f.time>DURATION-40?'lastJump':contenders.length>=2&&!heard.has('closeRun')?'closeRun':heard.has('parachute')?'target':'parachute'
    }
    else if(f.mode!=='chaos'&&f.event&&f.time>=f.event.starts&&f.time<f.event.starts+1&&f.event.kind!=='pudding'&&f.event.kind!=='boss')cue=f.event.kind
    else if((f.royal??0)>=15&&(f.royal??0)<16)cue='royal'
  }else if(e.what==='power')cue=e.power||''
  else if(e.what==='save'&&e.who===f.holder)cue='bacon'
  else if(e.what==='drop'&&f.holder<0)cue=e.at?(heard.has('looseBounce')?'legsBounce':'looseBounce'):'loose'
  else if(e.what==='grab'&&e.who===f.holder)cue='glove'
  else if(e.what==='smash'&&!f.players[e.who].burst)cue=heard.has('smash')?'tuesday':'smash'
  else if(e.what==='smash'&&!nextQuip&&smashRun[e.who]===1&&!heard.has('smash')){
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
  if(!cue||heard.has(cue))return
  // Leave space for a world event or the next wave. Avoid talking over every
  // pickup or repeating a line when two players trigger the same joke.
  const priority=cue==='wave'||cue===f.event?.kind||['target','ten','lastJump','closeRun','parachute','newLeader','looseBounce','legsBounce'].includes(cue)
  if(!priority&&!f.team&&f.jump>JUMP_WARNING&&f.jump<JUMP_WARNING+4)return
  const untilNext=f.team?30-f.time%30:(f.event?.starts??Infinity)-f.time
  if(f.time-last<(priority?4:8)||(!priority&&untilNext>0&&untilNext<4)||
    !f.team&&((!priority&&f.time>DURATION-14&&f.time<DURATION-10)||f.time>DURATION-4))return
  if(speak(cue)){last=f.time;heard.add(cue);started=true}
}

import type Phaser from 'phaser'
import type {Frame,Notice} from '../shared/play'
import {duckMusic} from './music'

// Each four-second slot contains one call and its own breath of silence.
const calls=['go','steal','block','chicken','toot','giant','slip','bubble','clones','vacuum',
  'smash','jump','duck','rain','frenzy','disco','jelly','tiny','team','heal','wave','replay','replay2','royal']
const toggle=document.getElementById('talk') as HTMLInputElement
let voice:Phaser.Sound.BaseSound|undefined
let effects:Phaser.Sound.BaseSound|undefined
const noises=['panic','chicken','toot','slip','bubble','duck','jump','vacuum']
let soundAt=-5
let duckAt=-1
let off=false,loading=false,started=false,last=-10
const heard=new Set<string>()
try{toggle.checked=localStorage.getItem('street.talk')!=='off'}catch{}
toggle.onchange=()=>{
  if(!toggle.checked)quiet()
  try{localStorage.setItem('street.talk',toggle.checked?'on':'off')}catch{}
}
export function loadVoice(scene?:Phaser.Scene){
  if(voice||loading||!scene)return
  loading=true
  scene.load.once('filecomplete-audio-announcer',()=>{
    voice=scene.sound.add('announcer')
    calls.forEach((name,i)=>voice!.addMarker({name,start:4*i,duration:3.8}))
    voice.on('complete',()=>duckMusic(false))
  })
  scene.load.audio('announcer','./commentator.mp3?v=2')
  scene.load.once('filecomplete-audio-mischief',()=>{
    effects=scene.sound.add('mischief')
    noises.forEach((name,i)=>effects!.addMarker({name,start:3*i,duration:1.4}))
  })
  scene.load.audio('mischief','./mischief.mp3')
  scene.load.start()
}
export function quiet(){voice?.stop();effects?.stop();duckMusic(false)}
export function silence(mute:boolean){
  off=mute
  if(mute)quiet()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quiet()})
export function resetVoice(){
  quiet();last=-10;heard.clear();started=false;soundAt=-5;duckAt=-1
}
function speak(name:string){
  if(!voice||off||!toggle.checked||document.hidden)return false
  if(!voice.play(name,{volume:1}))return false
  duckMusic(true)
  return true
}
export function effectVolume(normal:number){
  return voice?.isPlaying?normal*.25:normal
}
export function describeReplay(which:number){
  quiet()
  return speak(which%2?'replay':'replay2')
}
export function antics(f:Frame,seat:number,e?:Notice){
  if(!f.mode||f.mode==='classic'||!effects||off||document.hidden||f.time<0)return
  let sound=''
  if(e){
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
  if(!f.mode||f.mode==='classic'||f.time<0||f.done)return
  let cue=''
  if(!e){
    if(!started&&f.time<3)cue=f.team?'team':'go'
    else if(f.event&&f.time>=f.event.starts&&f.time<f.event.starts+1)cue=f.event.kind
    else if((f.royal??0)>=15&&(f.royal??0)<16)cue='royal'
  }else if(e.what==='power'&&e.power!=='banana')cue=e.power||''
  else if(['steal','block','slip','smash','jump','heal','wave'].includes(e.what))cue=e.what
  if(!cue||heard.has(cue))return
  // Leave space for a world event or the next wave. Avoid talking over every
  // pickup or repeating a line when two players trigger the same joke.
  const priority=cue==='wave'||cue===f.event?.kind
  const untilNext=f.team?30-f.time%30:(f.event?.starts??Infinity)-f.time
  if(f.time-last<(priority?4:8)||(!priority&&untilNext>0&&untilNext<4)||f.time>116)return
  if(speak(cue)){last=f.time;heard.add(cue);started=true}
}

import type {Frame,GameMode,Notice} from '../shared/play'
import type {Town} from '../shared/types'
import {arcade} from './arcade'
import {BossCues,countdownOffset,soundFor} from './sound-plan'
import {soundscape} from './soundscape'

const song=document.getElementById('music') as HTMLInputElement
const air=document.getElementById('ambience') as HTMLInputElement
let permitted=false,muted=false,ducked=false
let ctx:AudioContext|undefined
let bank:AudioBuffer|undefined
let bosses=new BossCues()
let transition:AudioBufferSourceNode|undefined
let counting=false
const effects=new Set<AudioScheduledSourceNode>()
const recent=new Map<string,number>()
type Channel='score'|'scenery'|'effects'|'accent'
const buses:Partial<Record<Channel,GainNode>>={}

function level(channel:Channel){
  switch(channel){
    case 'effects':return ducked?.105:.52
    case 'accent':return ducked?.085:.48
    case 'score':return counting?0:transition ? .055 : ducked ? .056 : .34
    case 'scenery':return ducked?.036:.21
  }
}
// All sounds other than speech go through these gains. A dash already in
// flight gets quieter too, including on phones with fixed media volume.
function mix(seconds=.02){
  if(!ctx)return
  const now=ctx.currentTime
  for(const channel of Object.keys(buses) as Channel[]){
    const g=buses[channel]!.gain,from=g.value
    g.cancelScheduledValues(now)
    g.setValueAtTime(from,now)
    g.linearRampToValueAtTime(muted||document.hidden?0:level(channel),now+seconds)
  }
}
export function routeMusic(context:AudioContext){
  if(ctx)return
  ctx=context
  for(const key of ['score','scenery','effects','accent'] as const){
    const node=ctx.createGain()
    node.gain.value=0
    node.connect(ctx.destination)
    buses[key]=node
  }
  mix()
}
export function setArcade(buffer:AudioBuffer){
  if(ctx)bank=buffer
}

// Retry brief connection drops, then wait for reconnection or an explicit
// resume. A failed request must not silence a whole race or retry forever.
const retryDelays=[1200,4000]
class Loop{
  private name=''
  private loading?:AbortController
  private retry?:number
  private failures=0
  private buffer?:AudioBuffer
  private playing?:AudioBufferSourceNode
  private html?:HTMLAudioElement
  private offset=0
  private since=0
  constructor(private channel:'score'|'scenery',private toggle:HTMLInputElement){
    const key='street.'+toggle.id
    try{toggle.checked=localStorage.getItem(key)!=='off'}catch{}
    toggle.onchange=()=>{
      try{localStorage.setItem(key,toggle.checked?'on':'off')}catch{}
      if(toggle===song&&!toggle.checked)stopTransition()
      this.sync()
    }
  }
  select(name:string){
    this.pause()
    this.offset=0
    if(this.name===name)return
    this.name=name
    this.buffer=this.html=undefined
  }
  private resetRetry(){
    if(this.retry!==undefined)window.clearTimeout(this.retry)
    this.retry=undefined
    this.failures=0
  }
  online(){
    if(!this.failures||this.loading)return
    this.resetRetry()
    this.sync()
  }
  private pause(){
    this.resetRetry()
    this.loading?.abort()
    this.loading=undefined
    if(this.playing){
      this.offset=(ctx!.currentTime-this.since+this.offset)%this.buffer!.duration
      this.playing.stop()
      this.playing=undefined
    }
    this.html?.pause()
  }
  private async load(url:string,context:AudioContext){
    const request=this.loading=new AbortController()
    const deadline=window.setTimeout(()=>request.abort(),30000)
    try{
      const res=await fetch(url,{signal:request.signal})
      if(!res.ok)throw new Error('Audio unavailable')
      const data=await res.arrayBuffer()
      if(this.loading!==request)return
      const buffer=await context.decodeAudioData(data)
      // Decoding can't be cancelled. A rematch can even select the same
      // track twice, so check the request itself rather than the filename.
      if(this.loading!==request)return
      this.buffer=buffer
    }catch{
      if(this.loading!==request)return
      this.loading=undefined
      const delay=retryDelays[this.failures++]
      if(delay!==undefined)this.retry=window.setTimeout(()=>{
        this.retry=undefined
        this.sync()
      },delay)
      return
    }finally{window.clearTimeout(deadline)}
    this.loading=undefined
    this.failures=0
    this.sync()
  }
  sync(){
    if(!permitted||!this.toggle.checked||muted||document.hidden||!this.name){this.pause();return}
    if(this.playing||this.loading||this.retry!==undefined||this.failures>retryDelays.length)return
    const url='./sound/'+this.name+'.mp3'
    if(!ctx){
      const el=this.html??=new Audio(url)
      el.loop=true
      el.volume=level(this.channel)
      el.muted=el.volume>level(this.channel)+.01
      if(el.paused)void el.play().catch(()=>{})
    }else if(this.buffer){
      const player=ctx.createBufferSource()
      player.buffer=this.buffer
      player.loop=true
      player.connect(buses[this.channel]!)
      this.since=ctx.currentTime
      player.start(0,this.offset)
      this.playing=player
    }else void this.load(url,ctx)
  }
}
const score=new Loop('score',song),scenery=new Loop('scenery',air)
function sync(){score.sync();scenery.sync();mix()}
export function duckMusic(value:boolean){
  if(ducked===value)return
  ducked=value
  if(ctx)mix(value?.012:.4)
  else sync()
}
// Distinct asset URLs keep older cached scores out of new races.
const themes:Record<GameMode,string>={
  ducks:'strawberry-strut',chaos:'chaos',apocalypse:'disco-defenders',classic:'classic'
}
export function beginSound(mode:GameMode,town?:Town){
  bosses=new BossCues()
  recent.clear()
  score.select(themes[mode])
  scenery.select(soundscape(town))
}
export function music(racing:boolean,silent:boolean){
  permitted=racing;muted=silent
  if(!racing||muted)stopEffects()
  sync()
}
document.addEventListener('visibilitychange',sync)
globalThis.addEventListener?.('online',()=>{score.online();scenery.online()})
document.addEventListener('click',()=>{
  if(ctx&&ctx.state==='suspended'&&!muted)void ctx.resume().catch(()=>{})
  if(!ctx&&permitted)sync()
})

function stopTransition(){
  transition?.stop()
  transition=undefined
  counting=false
  mix()
}
export function stopEffects(){
  stopTransition()
  for(const source of effects)source.stop()
  effects.clear()
}
export function routeEffect(source:AudioScheduledSourceNode,output:AudioNode){
  if(!ctx)return
  output.connect(buses.effects!)
  effects.add(source)
  source.onended=()=>effects.delete(source)
}
export function effect(buffer:AudioBuffer,volume=1,rate=1,start=0,duration?:number){
  if(!ctx||muted||document.hidden||!buffer)return false
  const player=ctx.createBufferSource(),gain=ctx.createGain()
  player.buffer=buffer
  player.playbackRate.value=rate
  gain.gain.value=volume
  player.connect(gain)
  routeEffect(player,gain)
  player.start(0,start,duration)
  return true
}
function cue(name:string){
  if(!bank||!ctx||muted||document.hidden||!permitted)return false
  const now=ctx.currentTime
  // The final hit already has a bigger impact. Avoid playing both.
  if(name==='smash'&&now-(recent.get('bossDown')??-1)<.12)return true
  // One vacuum can eat an entire street in a frame.
  if(now-(recent.get(name)??-1)<(name==='smash'?.09:.19))return true
  recent.set(name,now)
  const [start,length]=arcade[name]
  return effect(bank,1,1,start,length)
}
// Play the same short pickup and bounce effects outside the race. The
// master mute and visibility checks still apply through effect().
export function mathsSound(streak:number){
  if(!bank)return
  const [start,length]=arcade[streak?'fruit':'block']
  effect(bank,.72,streak?.91+streak*.09:.83,start,length)
}
export function playNotice(e:Notice,seat:number){
  const name=soundFor(e,seat)
  return !!name&&cue(name)
}
export function accent(name:'boss'|'countdown'|'victory',offset=0){
  if(!ctx||!bank||muted||!song.checked||document.hidden)return
  const [start,length]=arcade[name]
  if(offset>=length)return
  stopTransition()
  counting=name==='countdown'
  const player=transition=ctx.createBufferSource()
  player.buffer=bank
  player.connect(buses.accent!)
  player.onended=()=>{
    if(transition!==player)return
    transition=undefined
    // Keep the main track down through the last fraction before the podium.
    mix(.32)
  }
  mix(.06)
  player.start(0,start+offset,length-offset)
}
export function raceSound(f:Frame){
  const boss=bosses.update(f)
  if(!permitted||muted||document.hidden||f.done)return
  if(boss==='bossDown')cue(boss)
  const offset=countdownOffset(f)
  if(offset!==undefined){
    if(!counting)accent('countdown',offset)
  }else if(boss==='boss')accent('boss')
}

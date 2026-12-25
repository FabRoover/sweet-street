import {crownCue} from '../shared/cues'
import {survivalHint} from './survival'
import {powerHint,queueButton} from './modes'
import {dashBuffer,dashDelay,dashDuration,shieldDuration,names,type Frame,type Seat} from '../shared/play'

const element=(id:string)=>document.getElementById(id)!
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&!matchMedia('(any-pointer:fine)').matches
const write=(node:Element,s:string)=>{if(node.textContent!==s)node.textContent=s}
const countdown=(value:number)=>(Math.ceil(value*10)/10).toFixed(1)+'s'
const dash=element('dash') as HTMLButtonElement
const dashKey=dash.querySelector('small')!
const shield=element('shieldMeter'),shieldTime=element('shieldTime'),energy=shield.querySelector('i')!
const chip=element('transfer'),clock=element('jumpTime'),bar=element('jumpTrack')
const jumper=element('jumpLabel'),fill=bar.querySelector('i')!

function power(button:HTMLButtonElement,disabled:boolean,fraction:number){
  if(button.disabled!==disabled)button.disabled=disabled
  const ring=Math.round(100*fraction)+'%'
  if(button.style.getPropertyValue('--fill')!==ring)button.style.setProperty('--fill',ring)
}
export function guide(f:Frame,seat:Seat,landing:boolean,labels:readonly string[]=names){
  const me=f.players[seat]
  const team=f.team
  const lives=element('lives')
  lives.hidden=!team
  chip.querySelector('img')!.hidden=!!team
  if(team)write(lives,'♥ '+team.lives+'/'+team.max)
  const cue=team?
    {label:'Wave '+team.wave,seconds:0,progress:0,warning:team.lives<=2}:landing&&f.holder<0?
    {label:'Crown landed!',seconds:0,progress:0,warning:true}:
    crownCue(f,seat,labels)
  write(jumper,f.holder<0&&!f.landing&&cue.seconds?'Grab it! · Jumps in':cue.label)
  clock.hidden=!cue.seconds
  bar.hidden=!team&&!cue.seconds
  if(team)fill.style.transform='scaleX('+(team.lives===team.max?1:team.snacks/team.goal)+')'
  if(cue.seconds){
    write(clock,cue.seconds+'s')
    fill.style.transform='scaleX('+cue.progress.toFixed(3)+')'
  }
  chip.classList.toggle('warning',cue.warning)
  chip.classList.toggle('ticking',!!cue.seconds||!!team)

  const wait=Math.max(-f.time,me.cooldown,me.stun)
  const running=me.burst>0
  const ready=wait<=dashBuffer
  if(ready&&dash.disabled&&f.time>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    dash.animate([{filter:'brightness(1.85)',scale:'1.14'},{filter:'brightness(1)',scale:'1'}],{duration:440,easing:'ease-out'})
  }
  power(dash,!ready,running?me.burst/dashDuration:ready?1:1-wait/dashDelay)
  dash.classList.toggle('cooling',!ready&&!running)
  dash.classList.toggle('sprinting',running)
  const status=running?countdown(me.burst):ready?(me.revenge?'Revenge!':touch?'Tap':'Space'):me.stun>me.cooldown?'Stunned':countdown(wait)
  dash.classList.toggle('revenge',!!me.revenge)
  write(dashKey,status)

  queueButton(f,seat,touch)
  const remaining=me.shield||0
  shield.hidden=remaining<=0
  if(remaining>0){
    shield.classList.toggle('low',remaining<=3)
    write(shieldTime,Math.ceil(remaining)+'s')
    energy.style.transform='scaleX('+(remaining/shieldDuration).toFixed(3)+')'
  }
}

export function hint(f:Frame,seat:Seat,dashed:boolean,labels:readonly string[]=names){
  const me=f.players[seat],own=f.holder===seat
  const warning=survivalHint(f,seat,labels)
  if(warning)return warning
  if(f.time-(me.blocked??-5)<1)return 'Crown locked! Wait for the lock to open'
  if(me.revenge&&!me.stun)return 'Free Revenge Dash! Smash through the sweets'
  if(f.landing)return 'Tap the gold target to race there!'
  if(!own&&f.crownLock)return 'Catch up! Steal when the lock opens'
  if(f.mode&&f.mode!=='classic'){
    const extra=powerHint(f,seat)
    if(extra)return extra
  }
  if(me.stun>0)return 'A sweet got you! Wait for the stun to wear off.'
  if(me.burst>0)return f.holder>=0&&!own?'Dash into the crown wearer!':'Smash through sweets!'
  if(me.shield>0&&me.shield<=2)return 'Shield fading! Grab more veg'
  if(f.time<1.5)return touch?'Swipe to steer · Tap a street to run':'Click a street or steer with arrows'
  if(me.shield>shieldDuration-3)return f.team?'Shield blocks one sweet':'Shield blocks one steal or sweet'
  if(f.holder>=0&&!own&&me.cooldown<=dashBuffer){
    if(f.players[f.holder].guard)return 'Dash to break their shield!'
    if(f.players[f.holder].effects?.bubble)return 'Dash into the bubble to steal the crown!'
    return 'Dash into the wearer to steal the crown!'
  }
  if(!dashed&&f.time<12)return touch?'Tap Dash to smash sweets!':'Press Space to smash sweets!'
  if(f.team){
    if(f.team.lives<f.team.max)return 'Heal together · '+f.team.snacks+'/'+f.team.goal+' points · Snacks +1, smashes +2'
    return f.time%15<6?'Dash to smash sweets · Veg shields you':'Shared hearts · Survive as long as you can!'
  }
  if(f.holder<0)return 'Run over the crown to grab it'
  if(own&&!me.guard&&f.time%12<3)return 'Grab veg to block a Dash Steal!'
  if(own&&f.mode==='chaos'&&f.royal){
    const stage=Math.floor(f.royal/5)
    if(stage>0&&stage<6&&f.royal%5<2)return ['','Crown sparkle!','Royal cape unlocked!','Glorious royal moustache!','Your royal guards have arrived!','Make way for the parade!'][stage]
  }
  if(f.time>=12&&f.time<16&&f.mode==='chaos')return 'Collect powers and tap above Dash to use one'
  if(f.time>=20&&f.time<24)return 'Fruit speeds you up · Veg blocks one hit'
  if(f.time>=28&&f.time<32)return 'Dash through sweets or dodge them!'
  return ''
}

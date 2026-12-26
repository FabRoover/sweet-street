import {crownCue} from '../shared/cues'
import {waveSeconds} from '../shared/survival'
import './race-hud.css'
import {survivalHint} from './survival'
import {powerHint,queueButton} from './modes'
import {hearts} from './hearts'
import {dashBuffer,dashDelay,dashDuration,shieldDuration,names,type Frame,type Seat} from '../shared/play'

const element=(id:string)=>document.getElementById(id)!
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&!matchMedia('(any-pointer:fine)').matches
const write=(node:Element,s:string)=>{if(node.textContent!==s)node.textContent=s}
const countdown=(value:number)=>(Math.ceil(value*10)/10).toFixed(1)+'s'
const dash=element('dash') as HTMLButtonElement
const dashTitle=dash.querySelector('span')!,dashKey=dash.querySelector('small')!
const advice=document.createElement('em')
advice.className='dashAdvice';advice.hidden=true
dash.append(advice)
const shield=element('shieldMeter'),shieldTime=element('shieldTime'),energy=shield.querySelector('i')!
const chip=element('transfer'),clock=element('jumpTime'),bar=element('jumpTrack')
const jumper=element('jumpLabel'),fill=bar.querySelector('i')!

// The tutorial, lock timer and other messages never disable Dash. Only offer
// an action on this button when a tap will actually work.
export function dashAction(action:string,tip='team'){
  if(dash.disabled||dash.classList.contains('sprinting'))action=''
  if(advice.textContent!==action){
    advice.textContent=action
    advice.hidden=!action
  }
  const label=action?'Dash · '+action:[dashTitle.textContent,dashKey.textContent].filter(Boolean).join(' ')
  if(dash.ariaLabel!==label)dash.ariaLabel=label
  if(dash.dataset.tip!==(action?tip:''))dash.dataset.tip=action?tip:''
}

function power(button:HTMLButtonElement,disabled:boolean,fraction:number){
  if(button.disabled!==disabled)button.disabled=disabled
  const ring=Math.round(100*fraction)+'%'
  if(button.style.getPropertyValue('--fill')!==ring)button.style.setProperty('--fill',ring)
}
export function guide(f:Frame,seat:Seat,landing:boolean,labels:readonly string[]=names){
  const me=f.players[seat]
  const team=f.team
  const badge=chip.querySelector('img')!
  badge.hidden=!!team
  const icon=f.flock?'./icons/berry-buddy.svg':'./icons/crown.png'
  if(badge.getAttribute('src')!==icon)badge.src=icon
  hearts(f)
  const left=team?Math.max(0,team.wave*waveSeconds-Math.max(0,f.time)):0
  const line=f.flock?.lines[seat],value=line?.reduce((sum,d)=>sum+(d.gold?5:1),0)??0
  const cue=line?
    {label:!line.length?'Collect berries':line.length+' following · '+value+(value===1?' pt':' pts'),seconds:0,progress:0,warning:!!line.length&&f.time>=110}:
    team?
    {label:'Wave '+team.wave,seconds:Math.ceil(left),progress:Math.min(1,left/waveSeconds),warning:team.lives<=2}:
    f.time>=0&&landing&&f.holder<0?
    {label:'Crown landed!',seconds:0,progress:0,warning:true}:
    crownCue(f,seat,labels)
  write(jumper,!team&&f.holder<0&&!f.landing&&cue.seconds?'Grab it! Jumps in':cue.label)
  clock.hidden=!cue.seconds
  bar.hidden=!cue.seconds
  if(cue.seconds){
    write(clock,cue.seconds+'s')
    fill.style.transform='scaleX('+cue.progress.toFixed(3)+')'
  }
  chip.classList.toggle('warning',cue.warning)
  chip.classList.toggle('ticking',!!cue.seconds)

  const wait=Math.max(-f.time,me.cooldown,me.stun)
  const running=me.burst>0
  const ready=wait<=dashBuffer
  if(ready&&dash.disabled&&f.time>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    dash.animate([{filter:'brightness(1.85)',scale:'1.14'},{filter:'brightness(1)',scale:'1'}],{duration:440,easing:'ease-out'})
  }
  const start=f.time<0
  const level=running?me.burst/dashDuration:ready?1:Math.max(0,1-wait/(dashDelay-dashDuration))
  power(dash,!ready,start?0:level)
  dash.classList.toggle('cooling',!ready&&!running&&!start)
  dash.classList.toggle('sprinting',running)
  dash.classList.toggle('revenge',!!me.revenge&&ready)
  const label=start?'Dash':running?'Dashing!':!ready?me.stun>me.cooldown?'Stunned':'Ready in':me.revenge?'Free Dash!':'Dash!'
  const status=start||running?'':!ready?countdown(wait):touch?'':'Space'
  write(dashTitle,label)
  write(dashKey,status)
  const tip=!team&&!start&&ready&&!running&&!me.stun&&!me.revenge?me.dashTip:''
  if(!team)dashAction(tip==='snatch'?'Steal berries!':tip==='steal'?'Steal!':tip==='shield'?'Break shield':tip==='smash'?'Smash!':'',tip)

  queueButton(f,seat,touch,labels)
  const remaining=me.shield||0
  shield.hidden=remaining<=0
  if(remaining>0){
    shield.classList.toggle('low',remaining<=3)
    write(shieldTime,Math.ceil(remaining)+'s')
    energy.style.transform='scaleX('+(remaining/shieldDuration).toFixed(3)+')'
  }
}

export function hint(f:Frame,seat:Seat,dashed:boolean){
  // Give the goal and the start signal room. Later, use one short cue at
  // a time and let the buttons, first-use demos and route do the teaching.
  if(f.time<0)return ''
  const me=f.players[seat]
  const warning=survivalHint(f)
  if(warning)return warning
  if(me.stun>0)return 'Stunned!'
  if(f.time-(me.blocked??-5)<1)return 'Steals locked! You can still Dash'
  if(f.crownLock&&f.holder!==seat)return ''
  if(me.revenge)return 'Free Dash! Go again straight away'
  if(f.time<1.5)return touch?'Swipe to steer · Tap a street':'Steer with arrows · Click a street'
  if(me.burst>0)return ''
  if(me.shield>0&&me.shield<=2)return 'Shield fading! Grab veg'
  if(f.flock){
    const ducks=f.flock.lines[seat]
    if(me.shield>shieldDuration-2)return 'Veg blocks one hit or theft'
    if(me.dashTip==='snatch')return 'Dash to steal this berry and all behind it!'
    if(ducks.length&&f.time>109)return 'Quick! Get to a stand!'
    if(ducks.length&&f.time<10&&f.flock.poolBonus?.[seat]?.some(Boolean))
      return (touch?'Tap':'Click')+' a new stand for +2!'
    if(f.time<6||ducks.length&&me.score===0&&f.time%12<4)
      return ducks.length?(touch?'Tap':'Click')+' Stand to score!':'Lead berries to a smoothie stand'
    if(f.time>=10&&f.time<14)return 'Dash through their first berry to take the lot!'
    if(f.time>=14&&f.time<18)return 'A sweet hit scares off the back half of your line'
    if(f.time>=18&&f.time<21)return 'Veg shields your whole line'
    return ''
  }
  if(me.shield>shieldDuration-2)return f.team?'Shield blocks a sweet':'Shield blocks a hit or steal'
  if(f.mode&&f.mode!=='classic'){
    const extra=powerHint(f,seat)
    if(extra)return extra
    if(f.event||document.getElementById('powerIntro'))return ''
  }
  if(!dashed&&f.time<7)return touch?'Dash through sweets!':'Space to smash sweets!'
  if(f.team){
    if(f.time>=7&&f.time<11)return 'Heal together · Snacks +1 · Smashes +2'
    return ''
  }
  if(f.time>=7&&f.time<10&&f.holder>=0&&f.holder!==seat)return 'Dash into the wearer to steal!'
  if(f.time>=18&&f.time<21)return 'Fruit speeds you up · Veg shields you'
  return ''
}

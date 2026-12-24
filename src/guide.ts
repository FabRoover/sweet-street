import {crownCue} from '../shared/cues'
import {dashBuffer,dashDelay,names,type Frame,type Seat} from '../shared/play'

const element=(id:string)=>document.getElementById(id)!
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0&&!matchMedia('(any-pointer:fine)').matches
const write=(node:Element,s:string)=>{if(node.textContent!==s)node.textContent=s}
const countdown=(value:number)=>(Math.ceil(value*10)/10).toFixed(1)+'s'
const dash=element('dash') as HTMLButtonElement
const chase=element('objective') as HTMLButtonElement
const dashKey=dash.querySelector('small')!,chaseKey=chase.querySelector('small')!
const chaseText=chase.querySelector('span')!
const chip=element('transfer'),clock=element('jumpTime'),bar=element('jumpTrack')
const jumper=element('jumpLabel'),fill=bar.querySelector('i')!

function power(button:HTMLButtonElement,disabled:boolean,fraction:number){
  if(button.disabled!==disabled)button.disabled=disabled
  const ring=Math.round(100*fraction)+'%'
  if(button.style.getPropertyValue('--fill')!==ring)button.style.setProperty('--fill',ring)
}
export function guide(f:Frame,seat:Seat,tracking:number,landing:boolean){
  const me=f.players[seat],own=f.holder===seat
  const cue=landing&&f.holder>=0?
    {label:'Crown jumping to '+(own?'YOU':names[f.holder])+'!',seconds:0,progress:0,warning:true}:
    crownCue(f,seat)
  write(jumper,cue.label)
  if(clock.hidden!==!cue.seconds)clock.hidden=bar.hidden=!cue.seconds
  if(cue.seconds){
    write(clock,cue.seconds+'s')
    fill.style.transform='scaleX('+cue.progress.toFixed(3)+')'
  }
  chip.classList.toggle('warning',cue.warning)
  chip.classList.toggle('ticking',!!cue.seconds)

  const wait=Math.max(-f.time,me.cooldown,me.stun)
  const running=me.burst>0
  const ready=wait<=dashBuffer
  power(dash,!ready,ready?1:1-wait/dashDelay)
  dash.classList.toggle('cooling',!ready&&!running)
  dash.classList.toggle('sprinting',running)
  const status=running?'Go!':ready?(touch?'Tap':'Space'):me.stun>me.cooldown?'Stunned':countdown(wait)
  write(dashKey,status)

  const left=tracking-Math.max(0,f.time)
  const follow=!own&&left>0
  power(chase,own,follow?Math.min(1,left/4):1)
  chase.classList.toggle('following',follow)
  chase.classList.toggle('escape',own)
  write(chaseText,own?'Run!':follow?'Chasing':'Chase')
  write(chaseKey,own?(f.grace>0?'Safe '+Math.ceil(f.grace)+'s':'Dodge '+names[1-seat]):follow?countdown(left):touch?'Tap · 4s':'C · 4s')
  const target=f.holder<0?'the crown':names[f.holder]
  const description=own?'Keep away from '+names[1-seat]:'Chase '+target+' for four seconds (C)'
  if(chase.title!==description)chase.title=description
}

export function hint(f:Frame,seat:Seat,dashed:boolean,chased:boolean){
  const me=f.players[seat],own=f.holder===seat
  if(f.time<1.5)return touch?'Swipe to steer · Tap a street to run':'Click a street or steer with arrows'
  if(me.stun>0)return 'A sweet got you! Wait for the stun to wear off.'
  if(me.burst>0)return ''
  if(!dashed&&f.time<10)return touch?'Tap Dash for a quick sprint!':'Press Space for a quick dash!'
  if(!chased&&!own&&f.time<19)return touch?'Tap Chase to follow the crown for 4s':'Press C to follow the crown for 4s'
  if(own&&f.grace>0)return 'Your gold ring blocks tags'
  if(!own&&f.holder>=0&&f.grace>0)return 'Tag '+names[f.holder]+' when the gold ring fades'
  if(f.holder<0)return 'Run over the crown to grab it'
  if(f.time>=20&&f.time<24)return 'Fruit speeds you up · Veg blocks a hit'
  if(f.time>=28&&f.time<32)return 'Dodge sweets or drop the crown!'
  return ''
}

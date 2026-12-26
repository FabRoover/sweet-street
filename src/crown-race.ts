import type {Frame,Seat} from '../shared/play'
import {dashBuffer,DURATION,JUMP_WARNING} from '../shared/play'
import './crown-race.css'

const jump=document.getElementById('transfer')!,clock=document.getElementById('timer')!
const carrier=document.createElement('span')
carrier.id='otherHolder'
carrier.hidden=true
jump.querySelector('img')!.after(carrier)
const compact=matchMedia('(max-width:940px), (max-height:610px)')
const awards=Array.from(document.querySelectorAll<HTMLElement>('#scores .score'),node=>{
  const medallion=document.createElement('i')
  medallion.className='leaderPin';medallion.hidden=true;medallion.textContent='1'
  medallion.setAttribute('role','img');medallion.ariaLabel='Most crown time'
  node.append(medallion)
  return {node,medallion,seat:Number(node.id.slice(1))}
})
// Prefer the two words of a generated nickname to a mid-word line break.
// A soft break keeps the original nickname intact for copying and speech.
export function fitScoreName(tag:HTMLElement,name:string){
  const words=name.split(/(?<=\p{Ll})(?=\p{Lu})/u)
  if(words.length>1)tag.replaceChildren(...words.flatMap((word,i)=>i?[document.createElement('wbr'),word]:[word]))
}
export function standings(f:Frame){
  if(f.team)return {best:0,leader:-1,gap:0}
  const scores=f.players.map(p=>Math.round(p.score*100))
  const best=Math.max(...scores),leader=scores.indexOf(best)
  const gap=best-Math.max(...scores.filter((_,i)=>i!==leader))
  return {best:best/100,leader:gap>0?leader:-1,gap:gap/100}
}

let last=Infinity,previous=-1,announceUntil=0,photoUntil=0
export function crownRace(f:Frame,seat:Seat,labels:readonly string[]){
  const me=f.players[seat],{leader,best,gap}=standings(f)
  // Compare the local runner to their fastest rival. Keep this pair in
  // consistent positions on narrow screens, even during a lead change.
  let rival=seat===0?1:0
  for(let i=0;i<f.players.length;i++){
    if(i!==seat&&f.players[i].score>f.players[rival].score)rival=i
  }
  const other=compact.matches&&!f.team&&f.holder>=0&&f.holder!==seat&&f.holder!==rival&&!f.landing
  if(carrier.hidden===other)carrier.hidden=!other
  if(other&&carrier.textContent!==labels[f.holder])carrier.textContent=labels[f.holder]
  const delta=Math.round(me.score*100)-Math.round(f.players[rival].score*100)
  const gapText=f.team||f.time<0?'':delta===0?'Tied':
    f.flock?Math.abs(delta/100)+(delta>0?' ahead':' behind'):
    (Math.abs(delta)<10?'<0.1':(Math.abs(delta)/100).toFixed(1))+(delta>0?'s ahead':'s behind')
  if(clock.dataset.gap!==gapText){
    clock.dataset.gap=gapText
    clock.ariaDescription=gapText
  }
  for(const prize of awards){
    prize.node.classList.toggle('rival',!f.team&&rival===prize.seat)
    const desc=f.flock?'Most berry points':'Most crown time'
    if(prize.medallion.ariaLabel!==desc)prize.medallion.ariaLabel=desc
    const active=leader===prize.seat
    if(prize.medallion.hidden===active)prize.medallion.hidden=!active
  }
  const lock=f.crownLock||0,act=f.team||f.time<0||f.done||me.burst||me.stun||me.cooldown>dashBuffer?'':me.dashTip??''
  const t=f.time
  const urgent=!f.team&&!!f.landing&&f.jump<=3
  jump.classList.toggle('lastTicks',urgent)
  if(t<last||f.team||t<0){
    previous=-1;announceUntil=photoUntil=0
  }
  last=t
  if(f.team||f.flock||t<0||f.done)return ''
  if(leader>=0&&leader!==previous){
    if(previous>=0&&t>6)announceUntil=t+1.6
    previous=leader
  }
  if(t>=DURATION-6&&gap<1&&best>0)photoUntil=t+.5
  if(f.landing){
    if(me.ready)return 'Ready! Stay here for the crown!'
    return (DURATION-t<=30+(f.jumpWarning??JUMP_WARNING)?'Last jump! ':'')+'Tap the gold target!'
  }
  if(f.bounce&&f.bounce.ends>=t)return 'Boing! Catch the crown!'
  if(act==='shield')return 'Break the shield first!'
  if(act==='steal')return 'Dash now to steal!'
  if(lock||me.stun||me.revenge||f.holder<0||me.effects?.bubble)return ''
  if(t<photoUntil&&gap<1)return 'Photo finish! Less than a second in it!'
  if(t<announceUntil&&leader>=0)return leader===seat?'You’ve taken the lead!':labels[leader]+' takes the lead!'
  if(f.holder===seat&&leader!==seat&&best>0){
    const need=Math.floor((best-me.score)*100+.5)/100
    const seconds=Math.floor(need)+1
    if(seconds>=1&&seconds<=5&&t+seconds<=DURATION)return 'Hold on for '+seconds+'s to take the lead!'
  }
  return ''
}

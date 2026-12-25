import type {Frame,Seat} from '../shared/play'
import {dashBuffer,DURATION,JUMP_WARNING} from '../shared/play'
import './crown-race.css'

const dash=document.getElementById('dash')!,jump=document.getElementById('transfer')!
const cue=document.createElement('em')
cue.className='dashAdvice'
cue.hidden=true
dash.append(cue)
const awards=Array.from(document.querySelectorAll<HTMLElement>('#scores .score'),node=>{
  const medallion=document.createElement('i')
  medallion.className='leaderPin';medallion.hidden=true;medallion.textContent='1'
  medallion.setAttribute('role','img');medallion.ariaLabel='Most crown time'
  node.append(medallion)
  return {node,medallion,seat:Number(node.id.slice(1))}
})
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
  for(const prize of awards){
    const active=leader===prize.seat
    if(prize.medallion.hidden===active)prize.medallion.hidden=!active
  }
  const lock=f.crownLock||0,act=f.team||f.time<0||f.done||me.burst||me.stun||me.cooldown>dashBuffer?'':me.dashTip??''
  const msg=act==='steal'?'Steal!':act==='shield'?'Break shield!':act==='smash'?'Smash!':
    act==='lock'&&lock?'Wait '+(Math.ceil(lock*10)/10).toFixed(1)+'s':''
  if(dash.dataset.tip!==act)dash.dataset.tip=act
  if(cue.textContent!==msg){
    cue.textContent=msg;cue.hidden=!msg
    dash.ariaLabel=msg?'Dash · '+msg:'Dash'
  }
  const t=f.time
  const urgent=!f.team&&!!f.landing&&f.jump<=3
  jump.classList.toggle('lastTicks',urgent)
  if(t<last||f.team||t<0){
    previous=-1;announceUntil=photoUntil=0
  }
  last=t
  if(f.team||t<0||f.done)return ''
  if(leader>=0&&leader!==previous){
    if(previous>=0&&t>6)announceUntil=t+1.6
    previous=leader
  }
  if(t>=DURATION-6&&gap<1&&best>0)photoUntil=t+.5
  if(f.landing){
    if(me.ready)return 'Ready! Stay here for the crown!'
    return (DURATION-t<=30+JUMP_WARNING?'Last jump! ':'')+'Tap the gold target!'
  }
  if(f.bounce&&f.bounce.ends>=t)return 'Boing! Catch the crown!'
  if(act==='steal')return 'Dash now to steal!'
  if(act==='shield')return 'One Dash breaks the shield!'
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

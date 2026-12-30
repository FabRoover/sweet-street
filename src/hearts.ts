import type {Frame,Seat} from '../shared/play'
import {creditSeats} from '../shared/survival'
import './hearts.css'

const el=(id:string)=>document.getElementById(id)!
const lives=el('lives'),count=lives.querySelector('span')!,bonus=el('heartBonus')
const meter=el('healMeter'),points=el('heartPoints'),next=el('heartNext'),fill=el('heartFill')
const helpers=el('heartHelpers').querySelector('b')!
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let lastTime=Infinity,lastLives=0,lastGain=-1,bonusUntil=-1,stamp=''

// Keep the individual counts available in either game menu. During a
// wave the clock, shared lives and next heal take precedence.
const smashes=document.createElement('section')
smashes.id='teamSmashes'
const title=document.createElement('h3')
title.textContent='Sweets smashed'
smashes.append(title)
el('message').after(smashes)
const names=Array.from({length:4},(_,i)=>el('p'+i).querySelector('small')!)
const badges=names.map((_,i)=>{
  const mark=document.createElement('i')
  mark.className='heartHelper';mark.hidden=true
  mark.setAttribute('role','img')
  el('p'+i).append(mark)
  return mark
})
const rows=names.map(()=>{
  const row=document.createElement('div')
  const name=document.createElement('span'),count=document.createElement('b')
  row.append(name,count);smashes.append(row)
  return {row,name,count}
})
const recap=document.createElement('p')
smashes.append(recap)
function teamStats(f:Frame){
  for(const [i,{row,name,count}] of rows.entries()){
    const runner=f.players[i]
    if(row.hidden===!!runner)row.hidden=!runner
    if(!runner)continue
    const label=names[i].ariaLabel||names[i].textContent||''
    if(name.textContent!==label)name.textContent=label
    const value=String(runner.smashes??0)
    if(count.textContent!==value)count.textContent=value
  }
}

function pop(node:Element){
  if(reduced.matches)return
  node.getAnimations().forEach(a=>a.cancel())
  node.animate([{transform:'scale(.8)'},{transform:'scale(1.2)',offset:.36},{transform:'scale(1)'}],
    {duration:420,easing:'ease-out'})
}

export function hearts(f:Frame,seat:Seat){
  const t=f.team
  if(!t){
    if(!lives.hidden){lives.hidden=meter.hidden=true;lastTime=Infinity}
    return
  }
  teamStats(f)
  if(lives.hidden)lives.hidden=false
  if(f.time<lastTime){
    lastLives=t.lives;bonusUntil=-Infinity;lastGain=-1;stamp=''
  }
  lastTime=f.time

  // Points from every runner fill one heart. Once the team is full,
  // the server stops banking energy until another heart is lost.
  const full=t.lives===t.max
  const value=full?t.goal:t.snacks
  const credited=creditSeats(t),help=credited.length,mine=credited.includes(seat)
  const waiting=!full&&help<2&&value>=t.goal
  const state=[seat,t.lives,t.max,value,t.goal,t.helpers,t.solo,t.heartsEarned,'people',t.people].join()
  if(stamp!==state){
    stamp=state
    count.textContent=t.lives+'/'+t.max
    lives.setAttribute('aria-label',t.lives+' of '+t.max+' team hearts')
    points.textContent=value+'/'+t.goal
    helpers.textContent=help+'/2'
    meter.classList.toggle('needsHelp',waiting)
    const goal=t.solo!==undefined?'You and a CPU':t.people?.length===2?'Both of you':'Two players'
    recap.textContent=goal+' fill each heart. Food +1, smash +2, High Five +2. Dash through jelly to win back a heart.'
    for(const [i,mark] of badges.entries()){
      const active=credited.includes(i as Seat)
      const ask=waiting&&i===seat&&!mine
      mark.hidden=full||(!active&&!ask)
      if(mark.hidden)continue
      mark.classList.toggle('wanted',ask)
      mark.textContent=ask?'!':'✓'
      mark.ariaLabel=ask?'Your turn to help':'Helped fill this heart'
    }
    meter.hidden=full
    meter.setAttribute('aria-valuemax',String(t.goal))
    meter.setAttribute('aria-valuenow',String(value))
    meter.setAttribute('aria-valuetext',full?'All team hearts full':value+' of '+t.goal+' points, '+help+' of 2 helpers'+
      (waiting?(mine?'. A teammate must help.':'. Your turn to help.'):''))
    // The reusable heart symbol occupies y=3 to y=21 of its 24-unit viewBox.
    fill.style.setProperty('--empty',value===0?'100%':full?'0%':(87.5-75*value/t.goal)+'%')
  }
  if(t.lives>lastLives){
    bonus.textContent='+'+(t.lives-lastLives)
    bonusUntil=f.time+1
    bonus.hidden=false
    pop(lives.querySelector('svg')!)
    if(!reduced.matches)lives.parentElement!.animate([
      {boxShadow:'0 0 0 0 #79ffe3'},{boxShadow:'0 0 0 5px #79ffe3',offset:.25},
      {boxShadow:'0 0 0 15px #79ffe300'}
    ],{duration:720,easing:'ease-out'})
  }
  lastLives=t.lives
  if(!bonus.hidden&&f.time>=bonusUntil)bonus.hidden=true

  // Repeated network frames contain the same recent awards. A vacuum
  // or two simultaneous hits can also earn several awards in a frame.
  const gains=t.energy,newest=gains?.at(-1)
  if(gains&&newest&&newest.until>f.time){
    if(lastGain!==newest.id){
      const amount=gains.reduce((sum,g)=>sum+(g.id>lastGain&&g.until>f.time?g.amount:0),0)
      next.textContent='+'+amount
      lastGain=newest.id
      next.classList.add('gained')
      next.hidden=false
      pop(next)
    }
  }else if(!next.hidden){
    next.hidden=true
    lastGain=-1
  }
}

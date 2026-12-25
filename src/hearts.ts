import type {Frame} from '../shared/play'
import './hearts.css'

const el=(id:string)=>document.getElementById(id)!
const lives=el('lives'),count=lives.querySelector('span')!,bonus=el('heartBonus')
const meter=el('healMeter'),points=el('heartPoints'),next=el('heartNext'),fill=el('heartFill')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let lastTime=Infinity,lastLives=0,lastGain=-1,bonusUntil=-1,stamp=''

function pop(node:Element){
  if(reduced.matches)return
  node.getAnimations().forEach(a=>a.cancel())
  node.animate([{transform:'scale(.8)'},{transform:'scale(1.2)',offset:.36},{transform:'scale(1)'}],
    {duration:420,easing:'ease-out'})
}

export function hearts(f:Frame){
  const t=f.team
  if(!t){
    if(!lives.hidden){lives.hidden=meter.hidden=true;lastTime=Infinity}
    return
  }
  if(lives.hidden)lives.hidden=meter.hidden=false
  if(f.time<lastTime){
    lastLives=t.lives;bonusUntil=-Infinity;lastGain=-1;stamp=''
  }
  lastTime=f.time

  // Points from every runner fill one heart. Once the team is full,
  // the server stops banking energy until another heart is lost.
  const full=t.lives===t.max
  const value=full?t.goal:t.snacks
  const state=[t.lives,t.max,value,t.goal].join()
  if(stamp!==state){
    stamp=state
    count.textContent=t.lives+'/'+t.max
    lives.setAttribute('aria-label',t.lives+' of '+t.max+' team hearts')
    points.textContent=full?'Full':value+'/'+t.goal
    meter.setAttribute('aria-valuemax',String(t.goal))
    meter.setAttribute('aria-valuenow',String(value))
    meter.setAttribute('aria-valuetext',full?'All team hearts full':value+' of '+t.goal+' points')
    // The reusable heart symbol occupies y=3 to y=21 of its 24-unit viewBox.
    fill.style.setProperty('--empty',value===0?'100%':full?'0%':(87.5-75*value/t.goal)+'%')
  }
  if(t.lives>lastLives){
    bonus.textContent='+'+(t.lives-lastLives)
    bonusUntil=f.time+1
    bonus.hidden=false
    pop(lives.querySelector('svg')!)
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
  }else if(lastGain!==-1||next.textContent!=='Next'){
    next.classList.remove('gained')
    next.textContent='Next';lastGain=-1
  }
  const hide=full&&lastGain===-1
  if(next.hidden!==hide)next.hidden=hide
}

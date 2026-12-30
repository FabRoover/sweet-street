import type {ActiveMode} from '../shared/play'
import type {Look} from '../shared/look'
import {games} from './modes'
import {face} from './characters'

const el=(id:string)=>document.getElementById(id)!
const headers={mode:'chooseMode',players:'choosePlayers',runner:'chooseRunner'}
type Section=keyof typeof headers
const keys=Object.keys(headers) as Section[]

// Open one choice at a time. Leave the other headings in place if they fit,
// and keep the whole selection visible on short screens.
export function openSetup(active?:Section){
  for(const key of keys){
    const header=el(headers[key])
    header.setAttribute('aria-expanded',String(key===active))
    el(header.getAttribute('aria-controls')!).hidden=key!==active
  }
  fitChoices()
}

// Size the scrolling area to whole rows. Otherwise the fixed Play bar can
// cut a row in half, or a previous heading can peek out above the open one.
function fitChoices(){
  const panel=el('setupOptions')
  panel.style.maxHeight=''
  panel.scrollTop=0
  const active=panel.querySelector('.setupToggle[aria-expanded=true]')?.parentElement
  if(!active||!panel.clientHeight||panel.scrollHeight<=panel.clientHeight)return
  const rows=Array.from(panel.querySelectorAll('.setupChoice'))
  const area=panel.getBoundingClientRect()
  const boxes=rows.map(row=>row.getBoundingClientRect())
  let start=rows.indexOf(active),end=start
  const pad=6
  while(end+1<boxes.length&&boxes[end+1].bottom-boxes[start].top+2*pad<=area.height)end++
  while(start>0&&boxes[end].bottom-boxes[start-1].top+2*pad<=area.height)start--
  panel.style.maxHeight=Math.ceil(boxes[end].bottom-boxes[start].top+2*pad)+'px'
  panel.scrollTop=boxes[start].top-area.top-pad
}

export function collapseChoice(){
  const open=el('setupOptions').querySelector<HTMLButtonElement>('.setupToggle[aria-expanded=true]')
  if(!open)return false
  openSetup()
  open.focus({preventScroll:true})
  return true
}

function nameHint(){
  const name=(el('playerName') as HTMLInputElement).value.trim()
  el('nicknameSummary').textContent=name?'Playing as '+name:'Add a nickname if you like'
}

export function installSetup(){
  for(const key of keys){
    const header=el(headers[key])
    header.onclick=()=>openSetup(header.getAttribute('aria-expanded')==='true'?undefined:key)
  }
  window.addEventListener('resize',()=>{
    if(el('setupOptions').querySelector('[aria-expanded=true]')&&document.activeElement!==el('playerName'))fitChoices()
  })
  el('playerName').addEventListener('input',nameHint)
  el('playerName').addEventListener('focus',()=>{
    const error=el('playerNameError')
    if(!error.hidden)error.scrollIntoView({block:'nearest'})
  })
  el('suggestName').addEventListener('click',nameHint)
}

export function updateSetup(mode:ActiveMode,count:number,look:Look){
  const selected=el('games').querySelector<HTMLButtonElement>('[aria-pressed=true]')!
  const players=count===1?'Solo':count+' people'
  const place=el('placeName').textContent!.split(',')[0].trim()
  el('selectedMode').textContent=games[mode]
  el('modeHint').textContent=selected.dataset.hint!
  ;(el('modeIcon') as HTMLImageElement).src=selected.querySelector('img')!.src
  el('selectedPlayers').textContent=players
  el('selectedRunner').textContent=look.name
  ;(el('runnerIcon') as HTMLImageElement).src=face(look)
  nameHint()
  el('summaryRunner').textContent=look.name
  el('summaryMode').textContent=games[mode]
  el('summaryPlayers').textContent=players
  el('summaryPlace').textContent=place
  el('setupSummary').title=[look.name,games[mode],players,place].join(' · ')
  if(count>1)el('inviteCount').textContent=count===2?'Invite 1 friend':'Invite '+(count-1)+' friends'
  if(el('setupOptions').querySelector('.setupToggle[aria-expanded=true]'))fitChoices()
}

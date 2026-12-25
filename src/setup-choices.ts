import type {GameMode} from '../shared/play'
import type {Look} from '../shared/look'
import {games} from './modes'
import {face} from './characters'

const el=(id:string)=>document.getElementById(id)!
const headers={mode:'chooseMode',players:'choosePlayers',runner:'chooseRunner'}
type Section=keyof typeof headers
const keys=Object.keys(headers) as Section[]

// Keep the title and the options that belong to it together. Short landscape
// screens have enough room for only one section at a time.
export function openSetup(active?:Section){
  for(const key of keys){
    const header=el(headers[key])
    header.setAttribute('aria-expanded',String(key===active))
    el(header.getAttribute('aria-controls')!).hidden=key!==active
  }
  const panel=el('setupOptions')
  const top=active?el(headers[active]).parentElement!.getBoundingClientRect().top-panel.getBoundingClientRect().top:0
  panel.scrollTop=active?panel.scrollTop+top-10:0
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
  el('playerName').addEventListener('input',nameHint)
  el('playerName').addEventListener('focus',()=>{
    const error=el('playerNameError')
    if(!error.hidden)error.scrollIntoView({block:'nearest'})
  })
  el('suggestName').addEventListener('click',nameHint)
}

export function updateSetup(mode:GameMode,count:number,look:Look){
  const selected=el('games').querySelector<HTMLButtonElement>('[aria-pressed=true]')!
  const players=count===1?'Solo':count+' players'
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
}

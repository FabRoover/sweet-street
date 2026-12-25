import {games,chooseMode} from './modes'
import type {GameMode,Lobby,Seat} from '../shared/play'
import './lounge.css'

const get=(id:string)=>document.getElementById(id)!
const button=(id:string)=>get(id) as HTMLButtonElement
const box=(id:string)=>get(id) as HTMLDialogElement
const write=(id:string,text:string)=>{if(get(id).textContent!==text)get(id).textContent=text}
export const people=(m:Lobby)=>m.seats.filter(Boolean).length
const sizeBox=box('fewerPlayers')
const modeBox=box('gameChoice')
export function closeChoices(){
  modeBox.close();sizeBox.close()
}

export function chooseGame(active:GameMode,pick:(mode:GameMode)=>void){
  // Guests can join directly without opening the solo mode picker first.
  chooseMode(active)
  const choices=Array.from(document.querySelectorAll<HTMLButtonElement>('#games [data-game]'))
  get('roomGames').replaceChildren(...choices.map(b=>{
    const mode=b.dataset.game as GameMode
    const row=document.createElement('button')
    const text=document.createElement('span'),hint=document.createElement('small')
    row.dataset.choice=mode
    hint.textContent=b.dataset.hint!
    text.append(games[mode],hint)
    row.append(b.querySelector('img')!.cloneNode(),text)
    row.disabled=active===mode
    row.onclick=()=>{modeBox.close();pick(mode)}
    return row
  }))
  button('keepGame').onclick=()=>modeBox.close()
  if(!modeBox.open)modeBox.showModal()
}
export function smallerRoom(m:Lobby,agree:()=>void){
  write('shrinkTitle','Play with '+people(m)+' players?')
  button('keepSize').onclick=()=>sizeBox.close()
  button('useSize').onclick=()=>{sizeBox.close();agree()}
  sizeBox.showModal()
}
export function waiting(m:Lobby,seat:Seat,labels:string[]){
  const count=m.seats.length,total=people(m),full=total===count,ready=m.ready[seat]
  const missing=count-total
  const names=labels.filter((_,i)=>m.seats[i]&&!m.ready[i]&&i!==seat)
  const remaining=names.length>1?names.slice(0,-1).join(', ')+' and '+names.at(-1):names[0]
  write('waitingTitle',full?'Ready to play?':total+' of '+count+' players')
  write('roomStatus',m.paused?'Reconnecting…':missing?'Waiting for '+missing+(missing===1?' friend':' friends'):
    !names.length?'Everyone else is ready!':(ready?'Waiting for ':'Getting ready · ')+remaining)
  for(let i=0;i<count;i++){
    const card=get('statusCard'+i)
    card.classList.toggle('checkedIn',!!m.ready[i])
    card.classList.toggle('empty',!m.seats[i])
    if(!m.seats[i])card.querySelector('span')!.textContent='Open'
    write('status'+i,!m.seats[i]?'Invite':(i===seat?'You · ':'')+(m.ready[i]?'✓ Ready':'Joined'))
  }
  get('invite').hidden=full
  get('paired').hidden=!full
  get('shrinkRoom').hidden=total<2||full
  write('shrinkRoom','Play with just '+total+' players')
  button('ready').disabled=m.paused
  button('ready').classList.toggle('undo',ready)
  write('ready',ready?'✓ Ready  ·  Undo':'I’m ready!')
}
export function rematch(m:Lobby,seat:Seat,labels:string[]){
  const count=people(m)
  const ready=m.ready.filter((r,i)=>r&&m.seats[i]).length
  const missing=labels.filter((_,i)=>m.seats[i]&&!m.ready[i])
  const left=m.seats.length-count
  button('again').disabled=m.paused
  write('again',m.ready[seat]?'Undo ready':ready?'Join rematch':'Play again')
  get('partyResult').hidden=!(ready||left)
  write('partyResult',ready?'Waiting for '+missing.join(', '):left?(m.bots?.some(Boolean)?'CPU helped · unranked. ':'')+'Next game · '+count+' players':'')
}

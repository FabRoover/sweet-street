import {games,chooseMode} from './modes'
import {activeMode,type ActiveMode,type GameMode,type Lobby,type Seat} from '../shared/play'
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

export function chooseGame(active:GameMode,pick:(mode:ActiveMode)=>void){
  // Guests can join directly without opening the solo mode picker first.
  chooseMode(active)
  const choices=Array.from(document.querySelectorAll<HTMLButtonElement>('#games [data-game]'))
  get('roomGames').replaceChildren(...choices.map(b=>{
    const mode=activeMode(b.dataset.game)
    const row=document.createElement('button')
    const text=document.createElement('span'),hint=document.createElement('small')
    row.dataset.choice=mode
    hint.textContent=b.dataset.hint!
    text.append(games[mode],hint)
    row.append(b.querySelector('img')!.cloneNode(),text)
    row.disabled=activeMode(active)===mode
    row.onclick=()=>{modeBox.close();pick(mode)}
    return row
  }))
  button('keepGame').onclick=()=>modeBox.close()
  if(!modeBox.open)modeBox.showModal()
}
export function confirmSolo(agree:()=>void){
  button('keepSize').onclick=()=>sizeBox.close()
  button('useSize').onclick=()=>{sizeBox.close();agree()}
  sizeBox.showModal()
}
export function waiting(m:Lobby,seat:Seat,labels:string[]){
  const count=m.seats.length,total=people(m),full=total===count,ready=m.ready[seat]
  const missing=count-total,host=m.host===seat
  const early=host&&!full&&total>1
  get('roomCapacity').hidden=!host
  for(const b of get('roomCapacity').querySelectorAll<HTMLButtonElement>('[data-size]')){
    const size=Number(b.dataset.size)
    b.setAttribute('aria-pressed',String(size===count))
    b.disabled=m.paused||size<total
  }
  const names=labels.filter((_,i)=>m.seats[i]&&!m.ready[i]&&i!==seat)
  const remaining=names.length>1?names.slice(0,-1).join(', ')+' and '+names.at(-1):names[0]
  write('waitingTitle',full?(count===2?'2 people + 1 CPU':'Ready to play?'):total+' of '+count+' people')
  const start=total===2?'2 people + 1 CPU':total+' people'
  write('roomStatus',m.paused?'Reconnecting… Everyone keeps their spot.':
    early?'Start with '+start+' or invite more. '+(names.length?'Friends still tap Ready.':'Friends ready!'):
    missing&&total>1&&m.host!==undefined?labels[m.host]+' can start with '+start+' or invite more.':
    missing&&count===2?'Invite 1 friend. A CPU joins you both.':
    missing?'Waiting for '+missing+(missing===1?' friend':' friends'):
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
  get('shrinkRoom').hidden=!host||full
  button('shrinkRoom').disabled=m.paused
  write('shrinkRoom',total===1?'Play solo':'Start with '+total)
  for(const [id,primary] of [['shrinkRoom',early],['ready',!early]] as const){
    get(id).classList.toggle('gold',primary)
    get(id).classList.toggle('ice',!primary)
  }
  button('ready').disabled=m.paused
  button('ready').classList.toggle('undo',ready)
  write('ready',ready?'Undo ready':early?'Ready for '+count:host&&full&&!names.length?'Start game!':'I’m ready!')
}
export function rematch(m:Lobby,seat:Seat,labels:string[]){
  const count=people(m)
  const ready=m.ready.filter((r,i)=>r&&m.seats[i]).length
  const missing=labels.filter((_,i)=>m.seats[i]&&!m.ready[i])
  const left=m.seats.length-count
  button('again').disabled=m.paused
  write('again',m.ready[seat]?'Undo ready':ready?'Join rematch':'Play again')
  get('partyResult').hidden=!(ready||left)
  const next=count===2?'2 people + 1 CPU':count+' people'
  write('partyResult',ready?'Waiting for '+missing.join(', '):left?(m.bots?.some(Boolean)?'CPU took over · unranked. ':'')+'Next game · '+next:'')
}

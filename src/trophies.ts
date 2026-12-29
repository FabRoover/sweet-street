import {position} from '../shared/mercator'
import type {Frame,Seat} from '../shared/play'
import type {Town} from '../shared/types'
import {countryAt} from './country'
import {powerIcon} from './mayhem-art'
import {trophyCall} from './commentary'
import {enrolment} from './maths-profile'
import './trophies.css'

const list=[
  ['Certified Chocolate Destroyer','Smash 50 chocolate bars',50,'choco','Cocoa confetti'],
  ['Root Vegetable Royalty','Collect 100 vegetables',100,'carrot','Leafy trail'],
  ['Grand Theft Tiara','Steal 5 crowns in one game',5,'crown','Pink diamond trail'],
  ['Banana Lawyer','Clear 10 rival peels with Dash',10,'banana','Banana-gold sparks'],
  ['Sister Act','Rescue a teammate',1,'curl','Heart trail'],
  ['Professional Survivor','Reach wave 10',10,'candy','Violet lightning'],
  ['Geographical Menace','Finish games in 10 countries',10,'map','Skywriter trail'],
  ['Dentist’s Delight','Smash 3 sweets in one Dash',3,'bob','Rainbow Dash']
] as const
export const ribbons=['#ffb775','#69fb7c','#fc5ccd','#ffe02f','#ff4565','#b77bff','#67f4ff','#ff8d2b']
const symbols=['◆','♣','♛','☂','♥','♜','✈','ϟ']
const legacy='street.trophyCase.1'
// Keep the original installation's trophies with its existing pupil (or
// with guest play if maths was off). Never give a second profile a copy.
function trophyKey(){
  const owner=enrolment()?.pupil??'guest'
  try{
    const first=localStorage.getItem(legacy+'.owner')
    if(!first&&localStorage.getItem(legacy)){
      localStorage.setItem(legacy+'.owner',owner)
      return legacy
    }
    if(first===owner)return legacy
  }catch{}
  return owner==='guest'?legacy+'.guest':legacy+'.'+owner
}
let key=trophyKey()
const e=(id:string)=>document.getElementById(id)!
type Tally={total:number[];countries:string[];worn:number}
function read(from=key):Tally{
  let data:Partial<Tally>={}
  try{data=JSON.parse(localStorage.getItem(from)||'{}')||{}}catch{}
  const total=list.map(([, ,goal],i)=>Math.min(goal,Math.max(0,Math.floor(Number(data.total?.[i])||0))))
  const countries=Array.isArray(data.countries)?data.countries.filter(x=>typeof x==='string'&&/^[A-Z]{2}$/.test(x)).slice(0,10):[]
  const n=Number(data.worn)
  return {total,countries,worn:list[n]?.[2]===total[n]&&Number.isInteger(n)&&n>=0&&n<list.length?n:-1}
}
let saved=read()
let newPrizes:number[]=[],said=false
let storage=true
const unlocked=(i:number)=>saved.total[i]>=list[i][2]
export const outfit=()=>saved.worn
export function refreshTrophyProfile(){
  const current=trophyKey()
  if(current===key)return
  key=current;saved=read();storage=true;newPrizes=[];said=false
  document.querySelector<HTMLDialogElement>('dialog.cabinet')?.close()
  update()
}
function update(){
  const amount=list.filter((_,i)=>unlocked(i)).length
  e('cupCount').textContent=amount+'/8'
  e('trophyResult').textContent=newPrizes.length?'New! '+list[newPrizes[0]][0]+(newPrizes.length>1?' +'+(newPrizes.length-1):''):'My trophies · '+amount+'/8'
  e('trophyResult').classList.toggle('unlocked',newPrizes.length>0)
  document.body.dataset.ribbon=String(saved.worn)
}
function write(){
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{storage=false}
  update()
}
export function announcePrize(){
  if(!said&&newPrizes.length){trophyCall();said=true}
}

// All counts come from the local runner's game events, never the replay.
// A team gets credit for its wave, only the rescuer earns Sister Act.
export class TrophyRun{
  private owner=key
  private last=0
  private counts=list.map(()=>0)
  private location?:Promise<string>
  private finished=false
  constructor(town?:Town){
    newPrizes=[];said=false
    if(town?.grid&&!unlocked(6))this.location=countryAt(...position(town.grid,{x:0,y:0})).catch(()=>'')
  }
  track(f:Frame,seat:Seat,chain=0){
    if(this.finished)return
    const a=this.counts
    for(const event of f.events){
      if(event.id<=this.last)continue
      this.last=event.id
      if(event.who!==seat)continue
      if(event.what==='smash'&&event.sweet==='choco')a[0]++
      if(event.what==='veg')a[1]++
      if(event.what==='steal')a[2]++
    }
    a[3]=f.players[seat].peelsCleared??0
    a[4]=f.team?.rescues?.[seat]??0
    a[5]=f.team?.wave??0
    a[7]=Math.max(a[7],chain)
  }
  async complete(f:Frame,seat:Seat){
    if(this.finished)return
    this.track(f,seat)
    this.finished=true
    const country=await this.location
    const tally=storage||this.owner!==key?read(this.owner):saved
    const prizes:number[]=[]
    if(country&&!tally.countries.includes(country)&&tally.countries.length<10)tally.countries.push(country)
    this.counts[6]=tally.countries.length
    list.forEach(([, ,goal],i)=>{
      const old=tally.total[i]
      const next=i===2||i>=5?Math.max(old,this.counts[i]):old+this.counts[i]
      tally.total[i]=Math.min(next,goal)
      if(old<goal&&next>=goal)prizes.push(i)
    })
    if(prizes.length&&tally.worn<0)tally.worn=prizes[0]
    if(this.owner!==key){
      try{localStorage.setItem(this.owner,JSON.stringify(tally))}catch{}
      return
    }
    saved=tally;newPrizes=prizes
    write()
  }
}

export function trophyCabinet(){
  const box=document.createElement('dialog')
  box.className='cabinet'
  box.setAttribute('aria-label','My trophies')
  box.innerHTML='<header><div><h2>My trophies</h2><p></p></div><button class="round" aria-label="Close trophies">×</button></header><div class="medals"></div><small></small>'
  const cards=box.querySelector('.medals')!
  const buttons=list.map(([title,goal,n,picture,prize],i)=>{
    const item=document.createElement('button')
    const src=picture==='map'?'./places/london.svg':picture==='banana'?powerIcon('banana'):'./icons/'+picture+'.png'
    item.innerHTML='<div class="seal"><img alt=""><i></i></div><h3></h3><span></span><progress></progress><b></b><em></em>'
    item.style.setProperty('--tint',ribbons[i])
    item.querySelector('img')!.src=src
    item.querySelector('i')!.textContent=symbols[i]
    item.querySelector('h3')!.textContent=title
    item.querySelector('span')!.textContent=goal
    item.querySelector('progress')!.max=n
    item.querySelector('progress')!.value=saved.total[i]
    item.querySelector('progress')!.setAttribute('aria-label',goal)
    item.querySelector('b')!.textContent=prize
    item.disabled=!unlocked(i)
    item.onclick=()=>{
      saved.worn=saved.worn===i?-1:i
      write();refresh()
    }
    cards.append(item)
    return item
  })
  function refresh(){
    box.querySelector('p')!.textContent='Choose a pin and Dash trail · '+list.filter((_,i)=>unlocked(i)).length+' of 8'
    box.querySelector('small')!.textContent=(storage?'Saved on this device':'Available for this visit')+' · Just for looks. Only you see these rewards.'
    buttons.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(saved.worn===i))
      b.querySelector('em')!.textContent=b.disabled?saved.total[i]+' / '+list[i][2]:saved.worn===i?'✓ Wearing':newPrizes.includes(i)?'New! Wear it':'Wear it'
    })
  }
  refresh()
  box.querySelector('header button')!.addEventListener('click',()=>box.close())
  box.onclose=()=>box.remove()
  document.body.append(box)
  box.showModal()
}
export function showTrophies(){
  e('cups').onclick=e('trophyResult').onclick=trophyCabinet
  update()
}

import {gameMode,type GameMode,type Frame,type Power,type Seat,type Enemy,type Happening,type Notice} from '../shared/play'
import {guestImage} from './portrait'
import {powerIcon} from './mayhem-world'
import './modes.css'

const el=(id:string)=>document.getElementById(id)!
const write=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text}
export const games={classic:'Classic',chaos:'Chaos',apocalypse:'Sweet Apocalypse'}
const brief={
  classic:'2 minutes · Most crown time wins',
  chaos:'2 minutes · Crown tag with wild powers and surprises!',
  apocalypse:'Co-op · Share hearts and survive 4 waves together!'
}
export const roomRules={
  classic:'Tag the crown holder. After 30 seconds the crown jumps to the next runner.',
  chaos:'Hold the crown longest. Run over powers to use them and watch for two big surprises!',
  apocalypse:'One team, shared hearts. Dash through sweets and collect snacks to heal. Survive 2 minutes together!'
}
const powers:Record<Power,[string,string]>={
  banana:['Banana Bottom','Leave slippery peels behind for 6s.'],
  chicken:['Chickenification','Slow rivals down as chickens for 5s.'],
  toot:['Turbo Toot','Blast off and blow away nearby sweets!'],
  giant:['Gigantosaurus','Grow huge and squash sweets for 6s.'],
  bubble:['Bubble Trouble','Float the nearest rival in a bubble for 3s.'],
  vacuum:['Royal Vacuum','Pull in snacks and the loose crown for 7s.'],
  clones:['Doppelgänger','Send three copies to distract sweets for 7s.']
}
const villains:[Enemy,string,string][]=[
  ['baron','Baron von Bonbon','Gets faster as the clock ticks down.'],
  ['gary','Gary the Gummy Bear','Gets muddled at junctions.'],
  ['mallow','Madame Marshmallow','Smash her and watch for the little ones!'],
  ['lol','Sir Licks-a-Lot','Charges down straight streets. Turn a corner!'],
  ['donut','The Donut of Doom','Rolls faster and faster. Dodge or dash!']
]
const events:Record<Happening,[string,string]>={
  rain:['Chocolate rain','Dodge the landing spots!'],duck:['Giant duck crossing','Out of the way!'],
  tiny:['Tiny town','Stomp the sweets!'],disco:['Disco disaster','Everybody dance!'],
  jelly:['The great jellyquake','Hold on tight!'],frenzy:['Fruit frenzy','Snack time!']
}
const guest=(kind:Enemy|'chicken')=>guestImage(kind).toDataURL()
export function chooseMode(m:GameMode){
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-game]')){
    b.setAttribute('aria-pressed',String(b.dataset.game===m))
    const icon=b.querySelector('img')!
    if(!icon.hasAttribute('src'))icon.src=guest(b.dataset.game==='chaos'?'chicken':'donut')
  }
  write(el('objective'),brief[m])
}
export function explain(m:GameMode){
  const team=m==='apocalypse'
  const goal=document.querySelector('.winRule')!
  goal.querySelector('img')!.src=team?guest('donut'):'./icons/crown.png'
  write(goal.querySelector('span')!,m==='classic'?'Wear the crown for the most time in 2 minutes to win.':roomRules[m])
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-rule]')){
    b.setAttribute('aria-pressed',String(b.dataset.rule===m))
    b.onclick=()=>explain(gameMode(b.dataset.rule))
  }
  for(const item of document.querySelectorAll<HTMLElement>('.crownRule'))item.hidden=team
  const panel=el('newRules')
  panel.hidden=m==='classic'
  panel.replaceChildren()
  if(panel.hidden)return
  function line(tag:string,text:string){
    const item=document.createElement(tag)
    item.textContent=text;panel.append(item)
  }
  function row(url:string,title:string,description:string){
    const p=document.createElement('p'),image=document.createElement('img')
    image.src=url;image.alt=''
    const span=document.createElement('span'),name=document.createElement('strong')
    name.textContent=title
    span.append(name,' '+description)
    p.append(image,span);panel.append(p)
  }
  line('p',team?'Each unshielded hit costs a team heart. Fill the heart meter with 8 snack points. Each fruit or veg adds 1 and each sweet smashed adds 2. Stay alive through four 30-second waves.':
    'Keep the crown to earn sparkles, a cape, a moustache and an entire royal parade! Two surprise events shake up each game. Look for the countdown.')
  line('h3','Run over a power to use it')
  for(const k of Object.keys(powers) as Power[]){
    if(team&&['bubble','banana','chicken'].includes(k))continue
    const [name,desc]=powers[k]
    row(powerIcon(k),name,team&&k==='vacuum'?'Pull in nearby snacks for 7s.':desc)
  }
  line('h3','Meet the troublemakers')
  for(const [kind,name,desc] of villains)row(guest(kind),name,desc)
}

export function extraMessage(e:Notice,f:Frame,seat:Seat,labels:string[]){
  if(e.what==='heal')return 'Team heart restored!'
  if(e.what==='wave')return 'Wave '+f.team?.wave+' of 4!'
  if(e.what==='splat')return f.event?.kind==='duck'?'Flattened by a duck!':'Chocolate splat!'
  if(e.what==='slip')return 'Banana spin!'
  if(e.what==='power'&&e.power){
    if(e.who===seat)return powers[e.power][0]+'!'
    if(e.power==='chicken')return 'You’re a chicken!'
    if(e.target===seat)return 'You’ve been bubbled!'
    return labels[e.who]+' · '+powers[e.power][0]
  }
  return ''
}
export function specials(f:Frame,i:Seat){
  const flag=el('eventFlag'),e=f.event
  flag.hidden=!e||e.ends<=f.time
  if(e&&!flag.hidden){
    const warning=f.time<e.starts,[name,tip]=events[e.kind]
    flag.classList.toggle('warning',warning)
    write(flag.querySelector('b')!,name+(warning?' in ':' · ')+Math.ceil((warning?e.starts:e.ends)-f.time)+'s')
    write(flag.querySelector('span')!,tip)
  }
  const holder=el('specials')
  const effects=f.players[i].effects
  const active=Object.entries(effects??{}).filter(([,t])=>t>0).sort((a,b)=>a[1]-b[1])
  const stamp=active.map(([key,t])=>key+Math.ceil(t)).join()
  if(holder.dataset.stamp===stamp)return
  holder.dataset.stamp=stamp;holder.replaceChildren()
  for(const [key,t] of active){
    const chip=document.createElement('div'),icon=document.createElement('img')
    const kind=key==='spin'?'banana':key as Power
    icon.src=powerIcon(kind);icon.alt=powers[kind][0]
    chip.append(icon,Math.ceil(t)+'s');holder.append(chip)
  }
}
export function powerHint(f:Frame,seat:Seat){
  const me=f.players[seat]
  if(me.effects?.spin)return 'Wheee! Spinning…'
  if(me.effects?.bubble)return 'Bubble ride! Wait for the pop'
  if(me.effects?.chicken)return 'Tiny chicken legs! Dash still works'
  if(me.effects?.giant)return 'Run over sweets to squash them!'
  const near=f.powers?.find(q=>!q.hidden&&Math.hypot(q.x-me.x,q.y-me.y)<19)
  if(near)return f.team&&near.kind==='vacuum'?'Vacuum pulls in snacks':powers[near.kind][1]
  return ''
}

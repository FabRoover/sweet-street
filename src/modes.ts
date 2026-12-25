import {gameMode,type GameMode,type Frame,type Power,type Seat,type Enemy,type Happening,type Notice} from '../shared/play'
import {guestImage} from './portrait'
import {powerIcon,powerName} from './mayhem-art'
import {demoButton,introducePower} from './power-demo'
import {drawStrip} from './surprise-strip'
import {bossNames} from '../shared/survival'
import './modes.css'

const el=(id:string)=>document.getElementById(id)!
const write=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text}
export const games={classic:'Classic',chaos:'Chaos',apocalypse:'Sweet Apocalypse'}
const brief={
  classic:'Wear the crown the longest!',
  chaos:'Race for the crown with powers and surprises!',
  apocalypse:'Share hearts. Survive together as long as you can!'
}
export const roomRules={
  classic:'Most crown time wins. Dash into the crown holder to steal it!',
  chaos:'Most crown time wins. Dash to steal and tap saved powers above Dash.',
  apocalypse:'Survive endless waves together. Smash sweets and collect snacks to refill shared hearts!'
}
const powers:Record<Power,string>={
  banana:'Drop peels for 6s. Dash through a rival’s peel to clear their whole trail.',
  chicken:'Turn rivals into slow chickens for 5s.',
  toot:'Speed up for 2.5s and blow away nearby sweets!',
  giant:'Grow huge and squash sweets for 6s.',
  bubble:'Float your nearest rival for 3s. Dash into the bubble to steal their crown!',
  vacuum:'Pull in snacks and the loose crown for 7s.',
  clones:'Send three copies to distract sweets for 7s.'
}
function powerDescription(kind:Power,team:boolean){
  return team&&kind==='vacuum'?'Pull in nearby snacks for 7s.':powers[kind]
}
function action(kind:Power,target:string,crown:boolean){
  return {banana:'Drop peels',chicken:'Cluck all!',bubble:target||'Float rival',vacuum:crown?'Pull crown!':'Pull food',
    clones:'Send copies',toot:'Blast away!',giant:'Stomp!'}[kind]
}
export function queueButton(f:Frame,seat:Seat,touch:boolean,labels:readonly string[]){
  const button=el('usePower') as HTMLButtonElement
  const enabled=f.mode==='chaos'||f.mode==='apocalypse'
  button.hidden=!enabled
  introducePower(f,seat,button)
  if(!enabled)return
  const me=f.players[seat],queue=me.queue??[]
  const [kind,next]=queue
  const waiting=f.time<0||me.stun>0
  const target=me.bubbleTarget===undefined?'':labels[me.bubbleTarget]
  const prompt=!kind?'Find one':waiting?'Wait…':f.mode==='chaos'?action(kind,target,!!me.vacuumCrown):touch?'Tap to use':'Press E'
  const stamp=[kind,next,queue.length,waiting,f.mode,touch,prompt].join()
  if(button.dataset.stamp===stamp)return
  button.dataset.stamp=stamp
  button.disabled=!kind||waiting
  const image=el('powerPicture') as HTMLImageElement
  const second=el('powerNext') as HTMLImageElement
  const total=el('powerCount')
  button.classList.toggle('loaded',!!kind)
  image.hidden=!kind
  if(kind)image.src=powerIcon(kind)
  second.hidden=!next
  if(next)second.src=powerIcon(next)
  total.hidden=queue.length<2
  write(total,String(queue.length))
  const description=kind?('Use '+powerName(kind)+'. '+powerDescription(kind,!!f.team)):'Collect a power to use it here'
  button.title=(kind&&!waiting?prompt+'. ':'')+description+(next?' Next up, '+powerName(next)+'.':'')
  button.setAttribute('aria-label',button.title+' '+queue.length+' saved.')
  write(el('powerName'),kind?powerName(kind):'Power')
  write(el('powerPrompt'),prompt)
  button.classList.toggle('hotkey',!!kind&&!waiting&&f.mode==='chaos'&&!touch)
}
const villains:[Enemy,string,string][]=[
  ['baron','Baron von Bonbon','Gets faster as time passes.'],
  ['mallow','Madame Marshmallow','Smash her and watch for the little ones!'],
  ['lol','Sir Licks-a-Lot','Charges down straight streets. Turn a corner!'],
  ['donut','Roller Glaze','Rolls faster and faster. Dodge or dash!']
]
export const events:Record<Happening,[string,string]>={
  rain:['Chocolate rain','Dodge the red targets!'],duck:['Giant duck','Dash past its beak!'],
  tiny:['Tiny town','You’re giant! Stomp sweets!'],disco:['Disco disaster','Sweets pause on the beat!'],
  jelly:['Jellyquake','Your speed wobbles!'],frenzy:['Fruit frenzy','Grab fruit for speed!'],
  custard:['Custard streets','Dash across sticky custard!'],peas:['Giant peas','Follow the peas. They squash sweets!'],
  mirage:['Crown clones','Find the real one. Fakes wink!'],rush:['Sugar rush','Super speed! Turn early!'],
  pudding:['Pudding avalanche','Dash through the pudding!'],rebellion:['Veg rebellion','Veg hunt sweets. Follow them!'],
  shrink:['Tiny runners','The giant crown is easier to grab!'],swap:['Sweet swap','Sweets flee! Run over them!'],
  boss:['Boss attack','Dodge red lanes. Dash into the boss!']
}
const guest=(kind:Enemy|'chicken')=>guestImage(kind).toDataURL()
export function chooseMode(m:GameMode){
  for(const b of document.querySelectorAll<HTMLButtonElement>('#games [data-game]')){
    b.setAttribute('aria-pressed',String(b.dataset.game===m))
    const icon=b.querySelector('img')!
    if(!icon.hasAttribute('src'))icon.src=guest(b.dataset.game==='chaos'?'chicken':'donut')
  }
  write(el('objective').querySelector('span')!,m==='apocalypse'?'Survive together!':m==='classic'?'Most crown time wins!':brief[m])
  el('teamPractice').hidden=false
  write(el('practiceMode'),m==='classic'?'Classic practice':m==='chaos'?'Chaos playground':'Team practice')
}
export function explain(m:GameMode){
  const team=m==='apocalypse'
  write(el('practice').querySelector('span')!,team?'Team practice · Try a boss':m==='classic'?'Classic practice · Try a steal':'Chaos playground · Try powers')
  el('teamRules').hidden=!team
  el('dashTrial').hidden=team
  const goal=document.querySelector('.winRule')!
  goal.querySelector('img')!.src=team?guest('donut'):'./icons/crown.png'
  write(goal.querySelector('small')!,team?'Endless':'2 min')
  write(goal.querySelector('span')!,team?'Survive together! Each wave lasts 30s.':brief.classic)
  write(el('sweetHit'),team?'cost a shared heart. Lose the last one and the run ends.':'stun you. You drop the crown.')
  write(el('shieldRule'),team?'Stops one sweet':'Stops 1 hit or steal')
  el('healRule').hidden=!team
  el('powerRule').hidden=m==='classic'
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-rule]')){
    b.setAttribute('aria-pressed',String(b.dataset.rule===m))
    b.onclick=()=>explain(gameMode(b.dataset.rule))
  }
  for(const item of document.querySelectorAll<HTMLElement>('.crownRule'))item.hidden=team
  const guide=el('ruleGuide') as HTMLDetailsElement
  guide.open=false
  guide.hidden=m==='classic'
  guide.ontoggle=()=>{if(guide.open)guide.scrollIntoView({block:'start'})}
  const panel=el('newRules')
  panel.replaceChildren()
  if(guide.hidden)return
  function line(tag:string,text:string){
    const item=document.createElement(tag)
    item.textContent=text;panel.append(item)
  }
  function row(url:string,title:string,description:string,power?:Power){
    const p=document.createElement('p'),image=document.createElement('img')
    image.src=url;image.alt=''
    const span=document.createElement('span'),name=document.createElement('strong')
    name.textContent=title
    span.append(name,' '+description)
    p.append(power?demoButton(image,power,team):image,span);panel.append(p)
  }
  if(team){
    line('h3','Survival tips')
    line('p','The longest time wins. Team smashes break ties. Sweets speed up and come back faster. Watch for disasters from wave 6!')
    line('p','Count Cocoa and the Jelly Queen split into two minis. The Doughnut of Doom charges faster. Dash across Captain Cone’s ice.')
  }else line('p','Watch the four previews. Fake crowns wink! Dash into a boss twice for speed and a moustache. Try using Chicken then Bubble!')
  line('h3','Power-ups')
  for(const k of Object.keys(powers) as Power[]){
    if(team&&['bubble','banana','chicken'].includes(k))continue
    row(powerIcon(k),powerName(k),powerDescription(k,team),k)
  }
  line('h3','Special sweets')
  for(const [kind,name,desc] of villains)row(guest(kind),name,desc)
}

export function extraMessage(e:Notice,f:Frame,seat:Seat,labels:string[]){
  if(e.combo)return {hen:'Flying chicken!',blast:'Peel blast!',guards:'Giant bodyguards!',pop:'Bubble burglary!',rooster:'Mega chicken!'}[e.combo]
  if(e.what==='heal')return 'Team heart restored!'
  if(e.what==='wave')return 'Wave '+f.team?.wave+'!'
  if(e.what==='splat')return f.event?.kind==='duck'?'Flattened by a duck!':f.event?.kind==='pudding'?'Pudding pancake!':'Chocolate splat!'
  if(e.what==='slip')return 'Banana spin!'
  if(e.what==='collect'&&e.power)return powerName(e.power)+' saved!'
  if(e.what==='power'&&e.power){
    if(e.who===seat)return powerName(e.power)+'!'
    if(e.power==='chicken')return 'You’re a chicken!'
    if(e.target===seat)return 'You’ve been bubbled!'
    return labels[e.who]+' · '+powerName(e.power)
  }
  return ''
}
const strip=document.createElement('canvas')
strip.className='eventStrip';strip.width=256;strip.height=116
strip.setAttribute('aria-hidden','true')
el('eventFlag').append(strip)
const stripContext=strip.getContext('2d')!
stripContext.scale(2,2)
export function specials(f:Frame,i:Seat,labels:readonly string[]){
  const flag=el('eventFlag'),e=f.event
  const win=f.chaosWin&&f.time<f.chaosWin.until?f.chaosWin:undefined
  flag.hidden=!win&&(!e||e.ends<=f.time)
  strip.hidden=!!win||!e||f.mode!=='chaos'||f.time>=e.starts
  flag.classList.toggle('victory',!!win)
  if(win){
    flag.classList.remove('warning')
    write(flag.querySelector('b')!,bossNames[win.kind]+' beaten!')
    write(flag.querySelector('span')!,(win.who===i?'You':labels[win.who])+' won super speed! '+Math.ceil(win.until-f.time)+'s')
  }else if(e&&!flag.hidden){
    const warning=f.time<e.starts,[title,hint]=events[e.kind]
    const name=e.bossKind?bossNames[e.bossKind]:title
    const hp=f.bosses?.find(b=>!b.mini)?.hp??2
    const tip=e.kind==='boss'&&f.mode==='chaos'?(hp===1?'One more Dash to win!':'Dash into the boss twice!'):hint
    if(!strip.hidden)drawStrip(stripContext,e.kind,f.time,e.bossKind)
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
    icon.src=powerIcon(kind);icon.alt=powerName(kind)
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
  if(near)return 'Pick up '+powerName(near.kind)+' to use later'
  return ''
}

import {dashBuffer,type Frame,type Seat} from '../shared/play'
import {bossNames,bossHealth,wavePopulation,waveSeconds,waveBosses,defeatLife,doubleTroubleWindow,type BossKind} from '../shared/survival'
import {portraitScene} from './survival'
import {nextBoss} from './team-timing'
import './team-news.css'

const stage=document.getElementById('teamNews')!
const hint=document.getElementById('hint')!
const dash=document.getElementById('dash')!
const still=matchMedia('(prefers-reduced-motion: reduce)')
const set=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text}
const ability:Record<BossKind,string>={
  count:'Splits into two minis',donut:'Rolls extra fast',ice:'Leaves slowing ice',jelly:'Splits into two minis'
}
let previous='',lastFrame=0
const actor=document.createElement('canvas')
actor.width=174;actor.height=148;actor.ariaHidden='true'
const pen=actor.getContext('2d')!
const header=document.createElement('b'),name=document.createElement('strong'),detail=document.createElement('span')
const copy=document.createElement('div')
copy.append(header,name,detail)
stage.append(actor,copy)
function hide(){
  if(previous)stage.hidden=true
  previous=''
}
function card(id:string,style:string,top:string,title:string,subtitle:string,t:number,kind?:BossKind){
  const changed=id!==previous
  if(changed){
    stage.hidden=false
    stage.className=style
    actor.hidden=!kind
    if(!still.matches){
      stage.getAnimations().forEach(animation=>animation.cancel())
      stage.animate([{opacity:.45,scale:'.87',rotate:'-3deg'},{opacity:1,scale:'1.05',rotate:'1deg'},{opacity:1,scale:'1',rotate:'0deg'}],
        {duration:300,easing:'ease-out'})
    }
    previous=id
  }
  set(header,top);set(name,title);set(detail,subtitle)
  if(kind&&(changed||(!still.matches&&Math.abs(t-lastFrame)>.032))){
    lastFrame=t
    portraitScene(pen,kind,still.matches?0:t,style==='victory')
  }
}
function waveNews(f:Frame){
  const team=f.team!
  const n=team.wave,age=f.time-(n-1)*waveSeconds,left=waveSeconds-age,players=f.players.length
  const wins=team.defeats?.filter(p=>p.until>f.time)
  const boss=nextBoss(n,f.time)
  if(wins?.length){
    const last=wins[wins.length-1]
    const hearts=wins.filter(p=>p.healed).length
    const text=hearts?'+'+hearts+' team heart'+(hearts===1?'':'s')+'!':'Full hearts!'
    const minis=wins.some(p=>p.kind==='count'||p.kind==='jelly')&&f.bosses?.some(p=>p.mini)
    card('win'+last.id,'victory',wins.length>1?'Two bosses beaten!':bossNames[last.kind]+' beaten!',text,
      minis?'Watch for minis!':hearts?'You did it together!':'No room for more!',defeatLife+f.time-last.until,last.kind)
  }else if(boss){
    const {kind,index,pair}=boss
    const label=(pair?'Boss '+(index+1)+'/2':'Boss')+' in '+Math.ceil(left)+'s'
    card('boss'+n+kind,'warning',label+' · '+bossHealth(n+1,players)+' HP',bossNames[kind],ability[kind],boss.age,kind)
  }else if(age>=0&&age<3.25&&n>1){
    const pack=wavePopulation(n,players),extra=pack-wavePopulation(n-1,players),bosses=waveBosses(n).length
    const title=bosses?(bosses===2?'Two bosses!':'Boss battle!'):
      n===6?'Disasters begin!':n===2?'Watch for jelly!':extra?'More sweets!':'Faster sweets!'
    const info=bosses?'+1 heart per boss!':
      (extra?pack+' sweets':'Quicker returns')+' · '+team.goal+' to heal'
    card('wave'+n,bosses?'danger':'wave','Wave '+n,title,info,age)
  }else hide()
}

// One urgent action at a time. This sits in the normal hint slot, leaving
// the street, direction controls and both action buttons available.
export function teamNews(f:Frame,seat:Seat,labels:readonly string[]){
  if(!f.team||f.done||f.time<0){hide();return deleteTip()}
  waveNews(f)
  const team=f.team,me=f.players[seat],trapped=team.jelly
  const wait=Math.max(me.cooldown,me.stun)
  if(trapped&&trapped.until>f.time){
    const rescue=trapped.seat!==seat
    const left=trapped.until-f.time
    const action=me.burst?'Run through ':wait>=left?'Stay clear of sweets near ':wait>dashBuffer?'Get close to ':'Dash through '
    return tip(rescue?action+labels[trapped.seat]+'!':'In jelly! A friend can Dash you free',left,4,'jelly',rescue&&wait<=dashBuffer)
  }
  const cheer=team.cheer
  if(cheer?.kind==='Double Trouble'&&cheer.until>f.time&&(cheer.who===seat||cheer.other===seat)){
    return tip('Double Trouble! Double damage!',0,0,'good')
  }
  const assists=f.bosses?.filter(b=>b.assist&&b.assist.until>f.time&&!b.mini)??[]
  const other=assists.find(b=>b.assist!.seat!==seat)
  if(other){
    const left=other.assist!.until-f.time
    const target=bossNames[other.kind]
    const runner=labels[seat]
    const message=me.burst?runner+', hit '+target+'!':
      wait<=dashBuffer?runner+', Dash now! ×2 vs '+target:'Get ready to Dash into '+target
    if(wait<left||me.burst)return tip(message,left,doubleTroubleWindow,'assist',wait<=dashBuffer)
  }
  const warning=f.bosses?.find(b=>b.warning)
  if(warning)return tip(bossNames[warning.kind]+' · Dodge the red lane!',warning.warning!,2,'danger')
  if(assists.length){
    const target=assists[0]
    if(target.assist!.seat===seat){
      const buddy=f.players.length===2?labels[1-seat]:'Teammates'
      return tip(buddy+' can follow up on '+bossNames[target.kind]+'!',target.assist!.until-f.time,doubleTroubleWindow,'assist')
    }
  }
  if(team.cheer&&team.cheer.until>f.time){
    const {kind,who,other}=team.cheer
    if(kind==='Double Trouble')return tip('Double Trouble! Double damage!',0,0,'good')
    if(kind==='Heroic Rescue'||kind==='Jelly Rescue')return tip(labels[who]+' saved '+labels[other!]+'!',0,0,'good')
    if(kind==='High Five')return tip('High Five! Speed boost for both!',0,0,'good')
  }
  if(team.defeats?.some(d=>d.until>f.time))return tip(f.bosses?.some(b=>b.mini)?'Dash through the minis!':'Boss down! Keep moving!',0,0,'good')
  if(stage.className==='warning'&&!stage.hidden)return tip('Dash into the same boss within 1.5s!',0,0,'assist')
  return deleteTip()
}
function deleteTip(){
  if(hint.dataset.team){
    delete hint.dataset.team
    dash.classList.remove('helpNow')
  }
  return ''
}
function tip(message:string,left:number,total:number,tone:string,action=false){
  if(hint.dataset.team!==tone)hint.dataset.team=tone
  hint.style.setProperty('--timeLeft',(total?Math.min(1,left/total):0).toFixed(3))
  dash.classList.toggle('helpNow',action)
  return message+(total?' · '+(Math.ceil(left*10-1e-8)/10).toFixed(1)+'s':'')
}

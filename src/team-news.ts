import type {Frame,Seat} from '../shared/play'
import type {Roads} from '../shared/roads'
import {dashAction} from './guide'
import {dangerLane,dashReach} from './team-actions'
import {bossNames,bossHealth,wavePopulation,waveSeconds,waveBosses,defeatLife,type BossKind} from '../shared/survival'
import {portraitScene} from './survival'
import {nextBoss} from './team-timing'
import './team-news.css'

const stage=document.getElementById('teamNews')!
const hint=document.getElementById('hint')!
const dash=document.getElementById('dash')!
const touch=matchMedia('(pointer:coarse)').matches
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

// Prioritise danger on this runner's street. A teammate on the other
// side of town may need a very different instruction in the same frame.
export function teamNews(f:Frame,seat:Seat,labels:readonly string[],roads?:Roads,speed?:number){
  if(!f.team||f.done){hide();return deleteTip()}
  if(f.time<0){
    card('goal','goal','','Survive together!','',0)
    return deleteTip()
  }
  const team=f.team,me=f.players[seat],trapped=team.jelly
  const warning=dangerLane(me,f.bosses)
  if(warning&&trapped?.seat!==seat){
    hide()
    return tip('Dodge the red lane!',warning.warning!,2,'danger')
  }
  if(trapped&&trapped.until>f.time){
    hide()
    const left=trapped.until-f.time
    if(trapped.seat===seat)return tip('Friends can Dash you free!',left,4,'jelly')
    const name=labels[trapped.seat]
    const action=dashReach(me,f.players[trapped.seat],'rescue',left,roads,speed)
    const prompt=action?'Dash through ':me.burst?'Run through ':touch?'Tap ':'Click '
    return tip(prompt+name+(action||me.burst?'!':' to run there'),left,4,'jelly',action?'Rescue!':'')
  }
  const assists=f.bosses?.filter(b=>b.assist&&b.assist.until>f.time&&!b.mini)??[]
  const follow=assists.find(b=>b.assist!.seat!==seat&&dashReach(me,b,'assist',b.assist!.until-f.time,roads,speed))
  if(follow){
    hide()
    return tip('Hit the glowing boss!',0,0,'assist','Hit ×2!')
  }
  waveNews(f)
  if(team.cheer&&team.cheer.until>f.time){
    const {kind,who,other}=team.cheer
    if(kind==='Double Trouble')return tip('Double damage!',0,0,'good')
    if(kind==='Heroic Rescue'||kind==='Jelly Rescue')return tip(labels[who]+' saved '+labels[other!]+'!',0,0,'good')
    if(kind==='High Five')return tip('High Five! Both faster!',0,0,'good')
  }
  if(assists.length&&assists.every(b=>b.assist!.seat===seat)){
    return tip('A teammate can hit for ×2!',0,0,'assist')
  }
  if(team.defeats?.some(d=>d.until>f.time)&&f.bosses?.some(b=>b.mini))return tip('Dash through the minis!',0,0,'good')
  return deleteTip()
}
function deleteTip(){
  if(hint.dataset.team)delete hint.dataset.team
  dash.classList.remove('helpNow')
  if(document.body.dataset.game==='apocalypse')dashAction('')
  return ''
}
function tip(message:string,left:number,total:number,tone:string,action=''){
  if(hint.dataset.team!==tone)hint.dataset.team=tone
  hint.style.setProperty('--timeLeft',(total?Math.min(1,left/total):0).toFixed(3))
  dash.classList.toggle('helpNow',!!action)
  dashAction(action)
  return message+(total?' · '+(Math.ceil(left*10-1e-8)/10).toFixed(1)+'s':'')
}

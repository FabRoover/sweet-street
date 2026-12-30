import type {Frame,Seat} from '../shared/play'
import type {Roads} from '../shared/roads'
import {dashAction} from './guide'
import {dangerLane,dashReach,heartTargets} from './team-actions'
import {bossNames,wavePopulation,waveSeconds,defeatLife,helperCount,type BossKind} from '../shared/survival'
import {portraitScene} from './survival'
import {nextBoss} from './team-timing'
import {teamRadio} from './team-radio'
import './team-news.css'

const stage=document.getElementById('teamNews')!
const hint=document.getElementById('hint')!
const dash=document.getElementById('dash')!
const touch=matchMedia('(pointer:coarse)').matches
const still=matchMedia('(prefers-reduced-motion: reduce)')
const set=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text}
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
  const n=team.wave,age=f.time-(n-1)*waveSeconds,players=f.players.length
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
    card('boss'+n,'danger','Get ready!',(boss.pair?'Two bosses':'Boss')+' in '+boss.left+'s','',age)
  }else if(age>=0&&age<3.25&&n>1&&n%5!==0){
    const pack=wavePopulation(n,players),extra=pack-wavePopulation(n-1,players)
    const title=n===6?'Disasters begin!':n===2?'Watch for jelly!':extra?'More sweets!':'Faster sweets!'
    const info=(extra?pack+' sweets':'Quicker returns')+' · '+team.goal+' to heal'
    card('wave'+n,'wave','Wave '+n,title,info,age)
  }else hide()
}

// Prioritise danger on this runner's street. A teammate on the other
// side of town may need a very different instruction in the same frame.
export function teamNews(f:Frame,seat:Seat,labels:readonly string[],roads?:Roads,speed?:number){
  if(!f.team||f.done){hide();return deleteTip()}
  if(f.time<0){
    const pair=f.team.solo!==undefined?'You + a CPU':f.team.people?.length===2?'Both of you':'2 people'
    card('goal','goal','','Heal together!',pair+' · '+f.team.goal+' points',0)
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
    if(trapped.seat===seat)return tip('A friend can Dash you free for +1 ♥',left,4,'jelly')
    const name=labels[trapped.seat]
    const action=dashReach(me,f.players[trapped.seat],'rescue',left,roads,speed)
    const prompt=action?'Dash through ':me.burst?'Run through ':touch?'Tap ':'Click '
    return tip(prompt+name+(action||me.burst?' for +1 ♥':' to rescue'),left,4,'jelly',action?'Rescue!':'')
  }
  const assists=f.bosses?.filter(b=>b.assist&&b.assist.until>f.time&&!b.mini)??[]
  const follow=assists.find(b=>b.assist!.seat!==seat&&dashReach(me,b,'assist',b.assist!.until-f.time,roads,speed))
  if(follow){
    hide()
    return tip('Dash after '+labels[follow.assist!.seat]+' for ×2 damage!',0,0,'assist','Hit ×2!')
  }
  waveNews(f)
  if(team.cheer&&team.cheer.until>f.time&&(!team.healed||team.cheer.until>=team.healed.until)){
    const {kind,who,other,points,healed}=team.cheer
    if(kind==='Double Trouble')return tip('Double damage!',0,0,'good')
    const gain=healed||team.healed?.until===team.cheer.until?' +1 ♥':points?' +'+points+(points===1?' pt':' pts'):''
    if(kind==='Heroic Rescue'||kind==='Jelly Rescue')return tip(labels[who]+' saved '+labels[other!]+'!'+gain,0,0,'good')
    if(kind==='High Five')return tip('High Five! Both faster!'+gain,0,0,'good')
  }
  if(assists.length&&assists.every(b=>b.assist!.seat===seat)){
    return tip('A teammate can hit for ×2!',0,0,'assist')
  }
  if(team.defeats?.some(d=>d.until>f.time)&&f.bosses?.some(b=>b.mini))return tip('Dash through the minis!',0,0,'good')
  if(team.healed&&team.healed.until>f.time){
    const pair=team.healed.helpers
    return tip(pair.map(i=>labels[i]).join(' + ')+' earned a heart!',0,0,'good')
  }
  // Keep the immediate danger, rescue and boss instructions above the
  // heart meter. Give each helper a different, achievable next action.
  if(team.lives<team.max&&team.snacks>=team.goal&&helperCount(team)<2&&!me.stun&&!f.event&&!f.bosses?.length){
    if(team.people?.length===2){
      const partner=team.people.find(i=>i!==seat)!
      if(!helperCount(team))return tip('Both grab food or smash a sweet!',0,0,'assist')
      if(team.helpers?.includes(seat))return tip('High Five! Run past '+labels[partner],0,0,'assist')
    }
    if(team.helpers?.includes(seat))return tip('One more helper! Run past a friend',0,0,'assist')
    if(heartTargets(f,seat).length)return tip('Your turn! Grab glowing food for +1 ♥',0,0,'good')
    return tip('Your turn! Smash a sweet for +1 ♥',0,0,'assist')
  }
  const line=teamRadio.text(f)
  if(line&&!f.event&&!me.stun)return tip(line,0,0,'radio')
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

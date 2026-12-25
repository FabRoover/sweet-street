import {dashDuration,names,type Frame,type Player} from '../shared/play'
import {doubleTroubleWindow,type Boss,type Team} from '../shared/survival'
import type {Point} from '../shared/types'
import {seatColors} from '../shared/look'
import {drawPower} from './effects'
import {drawSurvival} from './survival'
import {coach} from './commentary'

type Stage={
  dialog:HTMLDialogElement;c:CanvasRenderingContext2D;steps:HTMLElement;title:HTMLElement;hint:HTMLElement
  dash:HTMLButtonElement;goal:HTMLButtonElement;token:HTMLImageElement;runners:HTMLCanvasElement[]
  spot:(n:number)=>Point;street:()=>void;seat:number;size:number
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const tau=2*Math.PI
const move=(from:number,to:number,d:number)=>from+Math.sign(to-from)*Math.min(Math.abs(to-from),d)
const wrap=(n:number)=>(n%4+4)%4
const count=(p:Point,hp=3):Boss=>({...p,kind:'count',hp,max:3})

// Draw the practice threats using the same street overlays and health bars
// as the real match. All positions have already been projected onto the lap.
function overlay(c:CanvasRenderingContext2D,time:number,size:number,players:Point[],bosses:Boss[],jelly=false){
  const team:Team={lives:7,max:8,wave:2,snacks:0,goal:8}
  if(jelly)team.jelly={seat:1,until:time+4-(time%4)}
  drawSurvival(c,{time,players,bosses,team} as Frame,p=>p,size/14,0)
}

function badge(ally:HTMLCanvasElement,jelly:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const c=canvas.getContext('2d')!
  const p={x:48,y:jelly?82:86}
  if(jelly)c.drawImage(ally,8,6,80,80)
  overlay(c,0,jelly?80:55,jelly?[p,p]:[],jelly?[]:[count(p)],jelly)
  return canvas.toDataURL()
}

// The other runner is a practice partner. Pause before the intimidating
// charge, then let players try the real 1.5 second follow-up as often as
// needed. The lesson never joins a room, records moves or posts scores.
export function teamLesson(ui:Stage){
  const {c,dialog,steps,title,hint,dash,goal,token,runners,spot}=ui
  dialog.classList.add('teamLesson')
  const get=(q:string)=>dialog.querySelector<HTMLElement>(q)!
  get('#lessonTitle').textContent='Team practice'
  get('canvas').ariaLabel='Team practice. Tap a target, swipe or use arrow keys to run. Press Space to Dash.'
  get('.lessonStreet').insertAdjacentHTML('beforeend',
    '<div class="teamMeter"><span>♥ <b></b></span><i>♥</i><strong></strong><em></em></div>'+
    '<div class="teamAssist" hidden><span></span><i></i></div>')
  const meter=get('.teamMeter'),lives=get('.teamMeter b'),heart=get('.teamMeter i'),next=get('.teamMeter strong')
  const energy=get('.teamMeter em'),assist=get('.teamAssist'),seconds=get('.teamAssist span')
  const apple='./icons/apple.png',bossBadge=badge(runners[0],false)
  const partnerBadges=runners.map(canvas=>[canvas.toDataURL(),badge(canvas,true)])
  let step=0,clock=0,age=0,success=0,wait=0,at=0,heading=0,ally=2,target=1,sprint=0,hearts=7,points=7
  let crossing=false,phase:'dodge'|'charge'|'ready'|'assist'|'retry'='dodge',boss=2
  const near=(n:number)=>at+wrap(n-at+2)-2
  const partner=()=>names[1-ui.seat]
  function meterText(gain=''){
    lives.textContent=hearts+'/8'
    heart.style.setProperty('--charge',(hearts===8?100:points*12.5)+'%')
    next.textContent=hearts===8?'Full':'Next '+points+'/8'
    if(!gain)return
    energy.textContent=gain
    if(!reduced.matches){
      energy.animate([{opacity:1,translate:'0 0'},{opacity:1,offset:.6},{opacity:0,translate:'0 -12px'}],{duration:1130})
      meter.animate([{scale:1},{scale:1.1},{scale:1}],{duration:410})
    }
  }

  function show(){
    const finish=step===4,active=!finish&&!success,name=partner()
    const icons=[apple,...partnerBadges[1-ui.seat],bossBadge]
    const goals=['Run to the apple','High five '+name,'Approach '+name+' in jelly','Dodge the red lane']
    steps.innerHTML=icons.map((src,i)=>'<span class="'+(i<step||i===step&&success?'done':i===step?'current':'')+'"><img alt="" src="'+src+'"></span>').join('')
    steps.ariaLabel=finish?'Finished':'Step '+(step+1)+' of 4'
    const prompts=[
      ['Fill the team heart!','Tap the apple! One more point earns a heart for both of you.'],
      ['High five!','Run past '+name+' while you’re both moving.'],
      ['Free '+name+'!','A sweet cost you a heart. Dash through your friend to break the jelly.'],
      ['Dodge Count Cocoa!','Tap the green spot to escape the red lane.'],
      ['Double Trouble!','Boss beaten! You earned a whole team heart.']
    ]
    const praise=[
      ['One heart back!','Fruit and veg give 1 point. Smash a sweet for 2.'],
      ['Both of you are faster!','A High Five boosts you both for 2.5 seconds.'],
      ['Jelly rescue!','Your friend is free! That’s 2 extra healing points.'],
      ['Double Trouble!','One hit each, three damage! Watch for the two little ones.']
    ]
    const instructions={
      dodge:prompts[3],
      charge:['Safe!','Let the boss rush past you.'],
      ready:[name+' goes first!','Get ready to Dash into the same boss.'],
      assist:['Dash now!','Hit Count Cocoa within '+doubleTroubleWindow+'s of '+name+' for double damage!'],
      retry:['Try again!','Dash as soon as '+name+' hits Count Cocoa.']
    }
    const [line,detail]=success?praise[step]:step===3?instructions[phase]:prompts[step]
    title.textContent=line;hint.textContent=detail
    get('.lessonPick').hidden=finish;get('.lessonEnd').hidden=!finish;get('.lessonSkip').hidden=finish
    get('.lessonGiant').hidden=true
    dash.hidden=step<2||finish
    dash.disabled=!active||sprint>0||step===3&&phase!=='assist'
    assist.hidden=step!==3||phase!=='assist'||!active
    goal.hidden=!active||step===2||step===1&&crossing||step===3&&phase!=='dodge'
    if(!goal.hidden){
      goal.classList.toggle('partner',step===1)
      goal.classList.toggle('safe',step===3)
      token.src=step===0?apple:icons[step]
      goal.ariaLabel=goals[step]
    }
    meterText()
    if(finish)get('.lessonEnd .ice').focus()
  }
  function begin(n:number){
    step=n;age=0;success=0;sprint=0;crossing=false;phase='dodge'
    if(n===0){clock=0;at=0;ally=2;target=1;hearts=7;points=7}
    if(n===1)target=ally
    if(n===2){target=ally;hearts=7;points=0;meterText('−1 ♥')}
    if(n===3){at=2.64;ally=1.34;target=3.55;boss=2}
    heading=at
    show();coach(6+n)
  }
  function celebrate(){
    success=Math.max(1.95,4.25-age)
    if(step===0){hearts=8;points=0;meterText('+1 ♥')}
    if(step===1){heading=1.86}
    if(step===2){points=2;meterText('+2')}
    if(step===3){hearts=8;points=0;meterText('+1 ♥')}
    show()
  }

  function head(n:number){
    if(success||step>=4||crossing||sprint||step===3&&phase!=='dodge')return
    heading=near(n)
    if(step===1&&Math.abs(near(target)-heading)<.2){
      // Either route around the block should meet the moving partner.
      crossing=true;goal.hidden=true
      at+=ally-near(ally);heading=ally
    }
  }
  function steer(dx:number,dy:number){
    const p=spot(at),score=(q:Point)=>((q.x-p.x)*dx+(q.y-p.y)*dy)/(Math.hypot(q.x-p.x,q.y-p.y)||1)
    const forward=score(spot(at+.16))>score(spot(at-.16))
    const length=forward?wrap(target-at):-wrap(at-target)
    head(at+Math.sign(length)*Math.min(1.7,Math.abs(length)))
  }
  function dashNow(){
    if(dash.hidden||dash.disabled)return
    sprint=dashDuration
    heading=near(step===2?ally:boss)
    dash.disabled=true
  }
  function meetBoss(dt:number){
    wait-=dt
    if(phase==='dodge'){
      if(Math.abs(near(target)-at)>.12)return
      phase='charge';wait=.84;show()
    }else if(phase==='charge'){
      boss=move(boss,3,dt/.84)
      if(wait<=0){phase='ready';wait=1.25;show()}
    }else if(phase==='ready'){
      ally=move(ally,3,dt*1.55)
      if(wait<=0){
        phase='assist';wait=doubleTroubleWindow;points=4;meterText('+2');show()
      }
    }else if(phase==='assist'){
      ally=move(ally,2.48,dt*1.65)
      seconds.textContent=Math.max(0,wait).toFixed(1)+'s'
      assist.style.setProperty('--left',String(Math.max(0,wait/doubleTroubleWindow)))
      if(sprint&&Math.abs(near(boss)-at)<.15&&wait>=0){
        heading=3.52;celebrate()
      }else if(wait<0){
        phase='retry';wait=1.8;sprint=0;heading=3.55;points=2;show()
      }
    }else{
      ally=move(ally,2.14,dt)
      if(wait<=0){phase='ready';wait=.75;show()}
    }
  }
  function travel(dt:number){
    clock+=dt;age+=dt;sprint=Math.max(0,sprint-dt)
    if(step===4)return
    at=move(at,heading,dt*(sprint?1.88:.8))
    if(success){
      if(step===1)ally=move(ally,1.14,dt*.86)
      if(step===2)ally=move(ally,1.52,dt*.86)
      success-=dt
      if(success<=0)begin(step+1)
      return
    }
    if(step===3){meetBoss(dt);return}
    if(step===1&&crossing)ally=move(ally,at,dt*.8)
    if(step===2&&!sprint)dash.disabled=false
    if(Math.abs(near(step===0?target:ally)-at)>.1)return
    if(step===2&&!sprint)return
    if(step===1&&!crossing)return
    if(step===0)heading=at=target
    if(step===2){at=ally;heading=.8}
    celebrate()
  }

  function actor(n:number,index:number,caption:string,running:boolean,dashing:boolean){
    const p=spot(n),s=ui.size,t=reduced.matches?0:clock
    const bob=Math.sin(t*(running?16:4))*(running?4:1.5)
    c.fillStyle='#36254060';c.beginPath();c.ellipse(p.x,p.y,s*.42,s*.18,0,0,tau);c.fill()
    c.lineWidth=3;c.strokeStyle=seatColors[index];c.stroke()
    c.drawImage(runners[index],p.x-s/2,p.y-s*.91+bob,s,s)
    if(dashing)drawPower(c,{x:p.x,y:p.y-s*.45},s*.6,{burst:1} as Player,t)
    c.font='16px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
    c.lineWidth=4;c.strokeStyle='#372151';c.fillStyle='#fff'
    c.strokeText(caption,p.x,p.y+18);c.fillText(caption,p.x,p.y+18)
  }
  function draw(){
    const p=spot(at),q=spot(ally),s=ui.size,t=reduced.matches?0:clock
    ui.street()
    c.save()
    const bosses:Boss[]=[]
    if(step>=3){
      if(success||step===4){
        const u=Math.max(0,Math.min(1,step===4?1:2.1-success))
        for(const sign of [-1,1])bosses.push({...count(spot(3+sign*(.06+.82*u)),1),mini:true})
      }else{
        const b=count(spot(boss),phase==='assist'?2:3)
        if(phase==='dodge'){b.lane=[spot(2),spot(3)];b.warning=2}
        if(phase==='charge')b.charge=true
        if(phase==='assist')b.assist={seat:1,until:t+wait}
        bosses.push(b)
      }
      overlay(c,t,s,[p,q],bosses)
    }
    const trail=step===2?ally:step===3&&phase==='assist'?boss:target
    if(!success&&step<4&&(step<3||phase==='dodge'||phase==='assist')){
      const end=spot(trail)
      goal.style.left=end.x+'px';goal.style.top=end.y+'px'
      c.save();c.lineCap='round';c.lineWidth=5;c.strokeStyle=step===3&&phase==='dodge'?'#0e9775':'#673cae';c.setLineDash([2,13])
      c.lineDashOffset=-22*t
      const dist=near(trail)-at
      c.beginPath()
      for(let i=0;i<=64;i++){const u=spot(at+i*dist/64);c.lineTo(u.x,u.y)}
      c.stroke();c.restore()
    }
    actor(ally,1-ui.seat,partner(),crossing||step===3&&phase==='ready',step===3&&phase==='ready')
    actor(at,ui.seat,'You',heading!==at,!!sprint)
    if(step===2&&!success)overlay(c,age,s,[p,q],[],true)
    if(success||step===4){
      for(let i=0;i<26;i++){
        const angle=i*tau/26+t*.6
        const radius=s*(.86+.26*Math.sin(i*7+t*4))
        c.fillStyle=['#fff','#ff549b','#ffe448','#24edf2'][i%4]
        c.fillRect(p.x+radius*Math.cos(angle),p.y+radius*Math.sin(angle)-s*.45,5,7)
      }
    }
    c.restore()
  }
  return {
    show,head,steer,sprint:dashNow,start:()=>begin(0),tick(dt:number){travel(dt);draw()},
    get finished(){return step===4},
    get goal(){return target}
  }
}

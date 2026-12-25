import {dashDelay,dashDuration,JUMP,JUMP_WARNING,names,shieldDuration,stealProtection,type Player} from '../shared/play'
import {seatColors} from '../shared/look'
import type {Point} from '../shared/types'
import {drawPower} from './effects'
import {coach} from './commentary'
import {drawTarget,crownGuide} from './landing'
import type {teamLesson} from './team-lesson'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const wrap=(n:number)=>(n%4+4)%4
const tau=2*Math.PI
const icon=(name:string)=>{
  const img=new Image()
  img.src='./icons/'+name+'.png'
  return img
}

// A four-street lap. The only way to aim a Dash is to choose a
// direction first, just as in a race. Misses retry just that manoeuvre.
export function classicLesson(ui:Parameters<typeof teamLesson>[0]){
  const {dialog,c,title,hint,dash,goal,steps,token,runners,spot}=ui
  dialog.classList.add('classicLesson')
  const get=(q:string)=>dialog.querySelector<HTMLElement>(q)!
  get('#lessonTitle').textContent='Classic practice'
  get('.lessonGiant').hidden=true
  const dashKey=get('.lessonDash small'),dashLabel=dashKey.textContent!
  const crown=icon('crown'),choco=icon('choco'),veg=icon('broccoli')
  const badge=document.createElement('canvas')
  badge.height=badge.width=72
  drawTarget(badge.getContext('2d')!,{x:36,y:36},24,0)
  const bullseye=badge.toDataURL(),portraits=runners.map(r=>r.toDataURL())
  const rival=()=>names[1-ui.seat]
  const ends=[1.44,2.49,3.72,4.81,7.25]
  let step=0,clock=0,age=0,at=0,target=0,dir=0,burst=0,cooldown=0
  let won=0,retry=0,shield=0,guard=false,charging=false
  let marker:Point|undefined
  let waiting=false,park=false,left=0
  const delta=(n:number)=>wrap(n-at+2)-2
  const active=()=>step<5&&!won&&!retry&&!shield&&!charging
  const dashChallenge=()=>step===1||step===3
  function say(first:string,second:string){
    if(first!==title.textContent)title.textContent=first
    if(second!==hint.textContent)hint.textContent=second
  }
  function message(){
    if(step===5)return say('Royal training complete!','Most crown time wins. Ready for a two-minute race?')
    if(won)return say(...([
      ['It’s yours!','Every second you wear the crown counts.'],
      ['Chocolate smashed!','Dash lasts '+dashDuration+'s and recharges in '+dashDelay+'s. Fruit gives you speed!'],
      ['Shield saved you!','Veg blocks one hit or steal for up to '+shieldDuration+' seconds.'],
      ['Royal robbery!','Nobody can steal it back for '+stealProtection+' seconds. Watch out for sweets!'],
      ['Perfect landing!','The crown jumps every '+JUMP+'s. Watch for the gold target!']
    ] as [string,string][])[step])
    if(retry)return say('Try again!',step===4?'Tap the target early so you can wait there.':
      step===1?'Steer towards the chocolate, then Dash.':'Get close, then Dash into '+rival()+'!')
    if(shield)return say('Here comes trouble!','Your shield can block this hit.')
    if(charging)return say('Shield cracked!','Let Dash recharge. One more Dash steals the crown!')
    if(step===0)return say('Around the corner!','Tap the crown or steer along the dotted route.')
    if(step===2)return say('Grab a shield!','Tap the broccoli to pick up a shield.')
    if(step===4){
      if(waiting)return say('Ready for landing!','Wait here. Steering or Dashing will move you away.')
      return say('Race to the gold target!',park?'Your runner will wait there for the crown.':'Tap the gold target to run there and wait.')
    }
    if(burst)return say('Dashing!',step===1?'Smash straight through that chocolate!':'Run right into '+rival()+'!')
    const whom=step===1?'the chocolate':rival()
    if(dir)return dir*delta(target)>=0&&Math.abs(delta(target))<1.32?
      say('Dash now!',step===1?'Smash through the chocolate!':guard?'Break the blue shield!':'Dash into '+rival()+' to steal!'):
      say('Turn around!','Tap '+whom+' to aim, then Dash.')
    say(step===1?'Smash the chocolate!':guard?'Break the shield!':'Steal the crown!',
      'Tap '+whom+' to aim, then Dash '+(step===1?'before it hits you!':guard?'to break the blue shield!':'to steal!'))
  }
  function buttons(){
    const dashStage=dashChallenge()||step===4
    dash.hidden=!dashStage
    dash.disabled=!active()||cooldown>0||!dir&&!waiting
    const wait=burst||cooldown
    const ready=!dash.disabled&&dashChallenge()&&dir*delta(target)>=0&&Math.abs(delta(target))<1.32
    const label=wait&&!won&&!retry?(Math.ceil(wait*10)/10).toFixed(1)+'s':
      ready?(step===1?'Smash!':guard?'Break shield!':'Steal!'):dashLabel
    dash.classList.toggle('aimed',ready)
    if(dashKey.textContent!==label)dashKey.textContent=label
    dash.style.setProperty('--fill',Math.round(100*(burst?burst/dashDuration:1-cooldown/dashDelay))+'%')
  }
  function show(){
    const finish=step===5
    const icons=[crown.src,choco.src,veg.src,portraits[1-ui.seat],bullseye]
    steps.innerHTML=icons.map((src,i)=>'<span class="'+(i<step||i===step&&won?'done':i===step?'current':'')+'"><img alt="" src="'+src+'"></span>').join('')
    steps.ariaLabel=finish?'Finished':'Step '+(step+1)+' of 5'
    get('.lessonPick').hidden=finish;get('.lessonEnd').hidden=!finish;get('.lessonSkip').hidden=finish
    goal.hidden=!active()||waiting
    if(!goal.hidden){
      goal.classList.toggle('painted',step>=3)
      goal.classList.toggle('marker',step===4)
      token.src=icons[step]
      goal.ariaLabel=['Run to the crown','Aim at the chocolate','Collect broccoli','Aim at '+rival(),'Run to the gold target'][step]
    }
    buttons();message()
    if(finish)get('.lessonEnd .ice').focus()
  }
  function reset(){
    dir=burst=shield=cooldown=won=retry=0
    waiting=charging=park=false
    left=JUMP_WARNING
    if(step<5){
      target=ends[step]+(step===3&&!guard?1:0)
      at=step===3&&!guard?ends[3]:step===4?ends[3]+1:step?ends[step-1]:0
    }
    show()
  }
  function start(stepIndex:number){
    step=stepIndex;age=0;guard=step===3
    reset();coach(11+step)
  }
  function win(){
    won=Math.max(1.85,4.25-age)
    burst=dir=cooldown=shield=0
    waiting=false;show()
  }
  function miss(){
    dir=burst=cooldown=0;retry=1.35;show()
  }
  function move(sign:number,aimed=false){
    if(!active())return
    dir=sign;waiting=false;park=aimed
    show()
  }
  function head(n:number){
    const direct=step===4&&Math.abs(wrap(n-target+2)-2)<.07
    if(direct&&Math.abs(delta(target))<.04){
      if(active()){dir=burst=0;waiting=park=true;show()}
      return
    }
    move(Math.sign(delta(n))||1,direct)
  }
  function tapMarker(p:Point){
    if(!marker||Math.abs(p.x-marker.x)>34||Math.abs(p.y-marker.y)>23)return false
    head(target)
    return true
  }
  function steer(dx:number,dy:number){
    const p=spot(at),score=(q:Point)=>((q.x-p.x)*dx+(q.y-p.y)*dy)/(Math.hypot(q.x-p.x,q.y-p.y)||1)
    move(score(spot(at+.16))>score(spot(at-.16))?1:-1)
  }
  function sprint(){
    if(dash.disabled||dash.hidden)return
    // No change of heading. A Dash can also cancel a deliberate wait.
    if(waiting){waiting=park=false;dir=1}
    burst=dashDuration;cooldown=dashDelay
    show()
  }
  function travel(dt:number){
    age+=dt;clock+=dt
    if(step===5)return
    if(won){won-=dt;if(won<=0)start(step+1);return}
    if(retry){retry-=dt;if(retry<=0)reset();return}
    cooldown=Math.max(0,cooldown-dt)
    if(shield){shield-=dt;if(shield<=0)win();return}
    if(charging){
      target=Math.min(ends[3]+1,target+dt*.3)
      if(!cooldown)reset()
      return
    }
    if(step===4){
      left=Math.max(0,left-dt)
      if(!left){if(waiting||Math.abs(delta(target))<.1)win();else miss();return}
    }
    if(!dir)return
    const d=delta(target)
    at+=.54*dt*(burst?2.25:1)*dir
    if(step===1)target-=dt*.19
    if(step===3)target+=dt*.19
    const gap=delta(target)
    if(step===4){
      if(park&&(Math.abs(gap)<.03||d*gap<=0&&Math.abs(d)<.2)){
        at=target;waiting=true;burst=dir=0;show()
      }
    }else if(step===2&&Math.abs(gap)<.08){
      at=target;dir=0;shield=1.35;show()
    }else if(step===0&&Math.abs(gap)<.08){
      at=target;win()
    }else if(dashChallenge()){
      if(Math.abs(gap)<.12){
        if(burst){
          if(guard){guard=false;charging=true;at=target;dir=burst=0;show()}
          else win()
          return
        }
        if(step===1||Math.abs(gap)<.045){miss();return}
      }
      if(burst&&burst<=dt){miss();return}
      if(!burst)message()
    }
    burst=Math.max(0,burst-dt)
  }
  function actor(n:number,player:number,worn:boolean,rim:number,t:number){
    const p=spot(n),s=ui.size,self=player===ui.seat
    const bounce=self&&waiting?Math.abs(Math.sin(t*6))*s*.13:Math.sin(t*(dir?16:4))*(dir?4:1.5)
    c.fillStyle='#36254060';c.beginPath();c.ellipse(p.x,p.y,s*.42,s*.18,0,0,tau);c.fill()
    c.lineWidth=3;c.strokeStyle=seatColors[player];c.stroke()
    c.drawImage(runners[player],p.x-s/2,p.y-s*.91-bounce,s,s)
    if(rim||self&&burst)drawPower(c,{x:p.x,y:p.y-s*.45-bounce},s*.6,{shield:rim,burst:self?burst:0} as Player,t)
    if(worn&&crown.naturalWidth)c.drawImage(crown,p.x-s*.32,p.y-s*1.33-bounce,s*.64,s*.64)
    c.fillStyle='#fff';c.strokeStyle='#392566';c.lineWidth=4
    const text=self?'You':rival()
    c.strokeText(text,p.x,p.y+16);c.fillText(text,p.x,p.y+16)
  }
  function draw(){
    const t=reduced.matches?0:clock,p=spot(at),q=spot(target),s=ui.size
    ui.street();c.save()
    c.lineCap='round';c.lineJoin='round'
    c.textAlign='center';c.textBaseline='middle';c.font='16px "Lilita One",sans-serif'
    if(!goal.hidden){
      goal.style.left=q.x+'px';goal.style.top=q.y+'px'
      const d=dir>0?wrap(target-at):dir<0?-wrap(at-target):delta(target)
      c.save();c.lineWidth=5;c.strokeStyle='#673cae';c.setLineDash([2,13]);c.lineDashOffset=-22*t;c.beginPath()
      for(let i=0;i<=64;i++){const u=spot(at+i*d/64);c.lineTo(u.x,u.y)}
      c.stroke();c.restore()
    }
    // Keep the timer off the waiting runner. The same badge is tappable
    // both here and in the race.
    marker=step===4&&!won&&!retry?
      crownGuide(c,crown,q,c.canvas.clientWidth,c.canvas.clientHeight,[],[q,p],[],s/14,left):undefined
    if(shield&&choco.naturalWidth){
      const m=spot(at+.83*shield/1.35)
      c.drawImage(choco,m.x-s*.4,m.y-s*.7,s*.8,s*.8)
    }
    if(step===3&&!won)actor(target,1-ui.seat,true,guard?shieldDuration:0,t)
    actor(at,ui.seat,step>0&&step!==3||!!won,shield?shieldDuration-1.35+shield:0,t)
    if(won||step===5){
      for(let i=0;i<24;i++){
        const a=i*tau/24+t*.7,r=s*(.82+.13*Math.sin(t*5+i))
        c.fillStyle=['#ffe354','#fff','#ff4f9d','#20fed1'][i%4]
        c.fillRect(p.x+r*Math.cos(a),p.y-s*.5+r*Math.sin(a),5,7)
      }
    }
    c.restore()
  }
  return {show,head,steer,sprint,tapMarker,start:()=>start(0),tick(dt:number){travel(dt);buttons();draw()},
    get finished(){return step===5},get goal(){return target}}
}

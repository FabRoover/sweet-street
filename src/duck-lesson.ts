import {dashDelay,dashDuration,names,shieldDuration,type Player} from '../shared/play'
import {seatColors} from '../shared/look'
import type {Point} from '../shared/types'
import {drawPower} from './effects'
import {coach} from './commentary'
import type {teamLesson} from './team-lesson'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const wrap=(n:number)=>(n%4+4)%4
const tau=2*Math.PI
const icon=(file:string)=>{
  const img=new Image()
  img.src='./icons/'+file
  return img
}

// Each station on the loop teaches one move. A miss costs only that
// attempt, so a player can take time to aim before trying Dash again.
export function duckLesson(ui:Parameters<typeof teamLesson>[0]){
  const {dialog,c,title,hint,dash,goal,steps,token,runners,spot}=ui
  dialog.classList.add('duckLesson')
  const get=(q:string)=>dialog.querySelector<HTMLElement>(q)!
  get('#lessonTitle').textContent='Berry practice'
  get('.lessonGiant').hidden=true
  const dashKey=get('.lessonDash small'),dashLabel=dashKey.textContent!
  const tap=matchMedia('(pointer:coarse)').matches?'Tap':'Click'
  const berry=icon('berry-buddy.svg'),blue=icon('berry-blue.svg'),gold=icon('golden-berry.svg'),blender=icon('smoothie.svg')
  const choco=icon('choco.png'),veg=icon('broccoli.png')
  const meter=document.createElement('div')
  meter.className='duckMeter'
  meter.innerHTML='<img alt="" src="'+berry.src+'"><span></span><img alt="" src="'+blender.src+'"><strong></strong>'
  get('.lessonStreet').append(meter)
  const signs=[berry,veg,choco,gold,blender]
  const targets=['Collect a berry','Collect broccoli','Aim at the chocolate','Aim at the first berry','Run to the juice blender']
  const rival=()=>names[1-ui.seat]
  const ends=[1.43,2.5,3.88,5.28,6.74]
  const finished=()=>step===ends.length
  let step=0,clock=0,age=0,at=0,target=0,dir=0,burst=0,heading=1
  let won=0,retry=0,shield=0
  const delta=(n:number)=>wrap(n-at+2)-2
  const active=()=>!finished()&&!won&&!retry&&!shield
  const challenge=()=>step===2||step===3
  const delivered=()=>finished()||step===4&&won>0
  const following=()=>delivered()||step===0&&!won?0:step===4||step===3&&won?3:1
  function say(first:string,second:string){
    if(first!==title.textContent)title.textContent=first
    if(second!==hint.textContent)hint.textContent=second
  }
  function message(){
    if(finished())return say('Smoothie superstar!','7 points banked! In a race, score the most points in two minutes to win.')
    if(won)return say(...([
      ['You’ve got company!','Run near more berries to grow your line.'],
      ['Safe and sound!','Veg shields the whole line for up to '+shieldDuration+' seconds. One hit or steal pops it.'],
      ['Chocolate smashed!','Dash lasts '+dashDuration+'s and recharges in '+dashDelay+'s. Apples boost speed!'],
      ['Two new followers!','You stole the berry you touched and the golden one behind it!'],
      ['Smoothie! +7 points','Two berries worth 1 each, plus 5 for the golden one!']
    ] as [string,string][])[step])
    if(retry)return say('Try again!',step===2?'Sweets can snap your line. Dash into the chocolate to smash it!':
      'Dash through the berries to steal them.')
    if(shield)return say('Here comes trouble!','Watch the broccoli shield protect your berries!')
    if(step===0)return say('Meet your first berry!',tap+' the berry or steer along the dotted line.')
    if(step===1)return say('Broccoli to the rescue!',tap+' the broccoli to shield your berry.')
    if(step===4)return say('To the juice blender!',tap+' the Blender sign to run there and score!')
    const aim=step===2?'the chocolate':'the first berry'
    if(burst)return say('Dashing!',step===2?'Smash that chocolate!':'Cut through '+rival()+'’s line!')
    if(dir)return dir*delta(target)>0&&Math.abs(delta(target))<1.7?
      say('Dash now!',step===2?'Smash through the chocolate!':'Steal both berries from '+rival()+'!'):
      say('Turn around!',tap+' '+aim+' to aim, then Dash.')
    say(step===2?'Smash the chocolate!':'Steal the bunch!',tap+' '+aim+' to aim, then Dash through it.')
  }
  function buttons(){
    dash.hidden=!challenge()
    dash.disabled=!active()||!dir||!!burst
    const ready=!dash.disabled&&dir*delta(target)>0&&Math.abs(delta(target))<1.7
    const label=ready?(step===2?'Smash!':'Steal!'):dashLabel
    dash.classList.toggle('aimed',ready)
    if(dashKey.textContent!==label)dashKey.textContent=label
    dash.style.setProperty('--fill',Math.round(100*(burst?burst/dashDuration:1))+'%')
  }
  function show(){
    const finish=finished()
    get('.duckMeter span').textContent=following()+' following'
    get('.duckMeter strong').textContent=delivered()?'7 pts':'0 pts'
    meter.classList.toggle('scored',delivered())
    steps.innerHTML=signs.map((img,i)=>'<span class="'+(i<step||i===step&&won?'done':i===step?'current':'')+'"><img alt="" src="'+img.src+'"></span>').join('')
    steps.ariaLabel=finish?'Finished':'Step '+(step+1)+' of '+ends.length
    get('.lessonPick').hidden=finish;get('.lessonEnd').hidden=!finish;get('.lessonSkip').hidden=finish
    goal.hidden=!active()
    if(!goal.hidden){
      goal.classList.toggle('cut',step===3)
      goal.classList.toggle('pool',step===4)
      token.src=step===3?blue.src:signs[step].src
      goal.ariaLabel=targets[step]
    }
    buttons();message()
    if(finish)get('.lessonEnd .ice').focus()
  }
  function reset(){
    dir=burst=shield=won=retry=0
    heading=1
    if(!finished()){
      target=ends[step]
      at=step?ends[step-1]:0
    }
    show()
  }
  function start(index:number){
    step=index;age=0;reset();coach(22+step)
  }
  function win(){
    won=Math.max(2.1,4.25-age)
    at=target;burst=dir=shield=0
    show()
  }
  function miss(){
    dir=burst=0;retry=1.6;show()
  }
  function move(sign:number){
    if(!active())return
    dir=heading=sign
    buttons();message()
  }
  function head(n:number){move(Math.sign(delta(n))||1)}
  function steer(dx:number,dy:number){
    const p=spot(at),score=(q:Point)=>((q.x-p.x)*dx+(q.y-p.y)*dy)/(Math.hypot(q.x-p.x,q.y-p.y)||1)
    move(score(spot(at+.16))>score(spot(at-.16))?1:-1)
  }
  function sprint(){
    if(dash.disabled||dash.hidden)return
    burst=dashDuration
    buttons();message()
  }
  function travel(dt:number){
    age+=dt;clock+=dt
    if(finished())return
    if(won){won-=dt;if(won<=0)start(step+1);return}
    if(retry){retry-=dt;if(retry<=0)reset();return}
    if(shield){shield-=dt;if(shield<=0)win();return}
    if(!dir)return
    at+=.53*dt*(burst?2.25:1)*dir
    if(Math.abs(delta(target))<.08){
      if(step===1){at=target;dir=0;shield=1.5;show()}
      else if(challenge()&&!burst)miss()
      else win()
      return
    }
    if(burst&&burst<=dt){miss();return}
    if(challenge()&&!burst)message()
    burst=Math.max(0,burst-dt)
  }
  function shadow(p:Point,s:number,player:number){
    c.fillStyle='#36254065';c.beginPath();c.ellipse(p.x,p.y,s*.42,s*.18,0,0,tau);c.fill()
    c.lineWidth=3;c.strokeStyle=seatColors[player];c.stroke()
  }
  function actor(n:number,player:number,t:number){
    const p=spot(n),s=ui.size,self=player===ui.seat
    const bounce=Math.sin(t*(dir?16:4))*(dir?4:1.5)
    shadow(p,s,player)
    c.drawImage(runners[player],p.x-s/2,p.y-s*.91-bounce,s,s)
    if(self&&(shield||burst))drawPower(c,{x:p.x,y:p.y-s*.45-bounce},s*.62,{shield:shield?shieldDuration-1.5+shield:0,burst} as Player,t)
    c.fillStyle='#fff';c.strokeStyle='#392566';c.lineWidth=4
    const text=self?'You':rival()
    const above=s<41&&step===4&&!won&&self
    const y=above?Math.max(11,p.y-s-8):Math.min(c.canvas.clientHeight-10,p.y+16)
    c.strokeText(text,p.x,y);c.fillText(text,p.x,y)
  }
  function follower(p:Point,img:HTMLImageElement,player:number,t:number){
    const s=Math.max(21,ui.size*(img===gold?.66:.56)),y=p.y-s*.4
    shadow(p,s,player)
    c.save()
    c.translate(p.x,y+Math.sin(t*12)*1.5);c.rotate(Math.sin(t*8)*.1)
    if(img.naturalWidth)c.drawImage(img,-s/2,-s/2,s,s)
    c.restore()
    if(shield)drawPower(c,{x:p.x,y},s*.68,{shield:shieldDuration-1.5+shield} as Player,t)
  }
  function draw(){
    const t=reduced.matches?0:clock,p=spot(at),q=spot(target),s=ui.size
    ui.street();c.save()
    c.lineCap='round';c.lineJoin='round'
    c.textAlign='center';c.textBaseline='middle';c.font=(s<41?14:16)+'px "Lilita One",sans-serif'
    if(!goal.hidden){
      goal.style.left=q.x+'px';goal.style.top=q.y+'px'
      const d=delta(target)
      c.save();c.lineWidth=5;c.strokeStyle='#673cae';c.setLineDash([2,13]);c.lineDashOffset=-22*t;c.beginPath()
      for(let i=0;i<=64;i++){const u=spot(at+i*d/64);c.lineTo(u.x,u.y)}
      c.stroke();c.restore()
    }
    if(step===3&&!won){
      const other=1-ui.seat
      actor(target-.54,other,t)
      follower(spot(target+.38),gold,other,t+.1)
      follower(q,blue,other,t)
    }
    if(shield&&choco.naturalWidth){
      const m=spot(at+.88*shield/1.5)
      c.drawImage(choco,m.x-s*.4,m.y-s*.72,s*.8,s*.8)
    }
    if(delivered()){
      const centre=spot(target-.35)
      if(blender.naturalWidth)c.drawImage(blender,centre.x-s,centre.y-s*1.36,2*s,2*s)
      for(let j=-1;j<=1;j++)follower({x:centre.x+j*s*.49,y:centre.y-s*.11},j===0?gold:j<0?berry:blue,ui.seat,t+j)
      actor(at+.29,ui.seat,t)
    }else{
      for(let i=following();i>0;i--)follower(spot(at-heading*(.15+.24*i)),i===3?gold:i===2?blue:berry,ui.seat,t+i)
      actor(at,ui.seat,t)
    }
    if(won||finished()){
      for(let i=0;i<24;i++){
        const a=i*tau/24+t*.7,r=s*(.82+.13*Math.sin(t*5+i))
        c.fillStyle=['#ffe354','#fff','#ff4f9d','#20fed1'][i%4]
        c.fillRect(p.x+r*Math.cos(a),p.y-s*.5+r*Math.sin(a),5,7)
      }
    }
    c.restore()
  }
  return {show,head,steer,sprint,start:()=>start(0),tick(dt:number){travel(dt);buttons();draw()},
    get finished(){return finished()},get goal(){return target}}
}

import {toScreen,TILT,dashDuration,shieldDuration,type Player,type GameMode} from '../shared/play'
import {defaultLook,seatColors} from '../shared/look'
import type {Point,Town} from '../shared/types'
import {runnerImage} from './portrait'
import {drawFlat} from './flat'
import {drawPower} from './effects'
import {powerIcon} from './mayhem-art'
import {coach} from './commentary'
import {teamLesson} from './team-lesson'
import {classicLesson} from './classic-lesson'
import './practice.css'

const corners=[{x:-24,y:24},{x:-24,y:-24},{x:24,y:-24},{x:24,y:24}]
const loop=(n:number)=>(n%4+4)%4
const park=(x:number,y:number,r:number)=>corners.map(q=>({x:x+q.x*r/24,y:y+q.y*r/24}))
const houses=[[-41,-22],[-42,-2],[-42,18],[-39,40],[-18,-43],[2,-43],[22,-43],[42,-43],
  [43,-20],[42,0],[42,21],[43,42],[-19,45],[4,44],[23,46]]
const tile:Town={
  radius:190,attribution:'',nodes:corners,
  edges:corners.map((_,i)=>({a:i,b:(i+1)%4,kind:'road',width:8})),
  buildings:houses.map(([x,y])=>park(x,y,7.5)),
  buildingInfo:houses.map((_,i)=>({height:7+i%4,roofShape:'hipped',roofRise:2,
    colour:[0xffeba6,0xffdac2,0xf7edd3][i%3],roofColour:[0xde684d,0x7994ca,0xe18a55,0x4facac][i%4]})),
  parks:[park(0,0,180)],
  water:[Array.from({length:24},(_,i)=>({x:8*Math.cos(i*Math.PI/12),y:6*Math.sin(i*Math.PI/12)}))],
  scenery:{sources:['canopy'],date:'',groves:[],lawns:[[park(0,0,17)]],
    trees:[[-13,9],[-11,-10],[-4,-12],[12,-10],[14,6],[8,12],[-33,-33],[-31,10],[-31,-24],
      [-4,-34],[34,-29],[19,-33],[-33,32],[32,34],[33,15],[-10,34],[27,34]].map(([x,y],i)=>({x,y,height:6+i%5}))}
}
const tasks=[
  ['Grab the apple!','Tap the apple or steer towards it.','Fruit makes you faster!'],
  ['Get the broccoli!','Tap it to pick up a shield.','Veg blocks one hit or crown steal!'],
  ['Smash the chocolate!','Dash through the sweet before it hits you.','A Dash smashes sweets for 1.5 seconds!'],
  ['Pick up Giant!','Run over the pink power to save it.','Giant lets you squash sweets!'],
  ['Steal the crown!','Dash into the crown holder to take it.','You stole the crown!']
]
const image=(name:string)=>'./icons/'+name+'.png'
const tau=Math.PI*2
const reduced=matchMedia('(prefers-reduced-motion: reduce)')

// Practice uses the game's street painter and runner portraits but only
// local input. A lap is four streets, with a safe stop at each lesson.
export function learn(mode:GameMode='classic'){
  const team=mode==='apocalypse'
  if(document.getElementById('streetLesson'))return
  const dialog=document.createElement('dialog')
  dialog.id='streetLesson'
  dialog.setAttribute('aria-labelledby','lessonTitle')
  dialog.innerHTML=`
    <header><strong id="lessonTitle">Learn to play</strong>
      <button class="lessonSkip">Skip lesson</button>
      <button class="lessonExit" aria-label="Close lesson">×</button>
    </header>
    <div class="lessonCoach" aria-live="polite" aria-atomic="true">
      <div class="lessonSteps"></div><h2></h2><p></p>
    </div>
    <div class="lessonStreet">
      <canvas aria-label="Practice street. Tap a street, swipe or use the arrow keys to run." tabindex="0"></canvas>
      <button class="lessonGoal"><img alt=""></button>
      <button class="lessonGiant power"><img alt=""><span>Giant</span><small>E</small></button>
      <button class="lessonDash power gold"><svg aria-hidden="true"><use href="#bolt"/></svg><span>Dash</span><small>Space</small></button>
    </div>
    <footer><div class="lessonPick"><span>Play as</span>
      <button aria-pressed="true"><img src="./icons/curl.png" alt="">Clara</button>
      <button aria-pressed="false"><img src="./icons/bob.png" alt="">Eloise</button>
    </div><div class="lessonEnd" hidden><button class="action ice">Play again</button><button class="action gold">Done</button></div></footer>`
  const get=<T extends HTMLElement=HTMLElement>(query:string)=>dialog.querySelector<T>(query)!
  const board=get<HTMLCanvasElement>('canvas'),c=board.getContext('2d')!
  const title=get('h2'),hint=get('p'),steps=get('.lessonSteps')
  const goal=get<HTMLButtonElement>('.lessonGoal'),token=get<HTMLImageElement>('.lessonGoal img')
  const dash=get<HTMLButtonElement>('.lessonDash'),use=get<HTMLButtonElement>('.lessonGiant')
  const exit=get<HTMLButtonElement>('.lessonExit'),skip=get<HTMLButtonElement>('.lessonSkip')
  const again=get<HTMLButtonElement>('.lessonEnd .ice')
  const pick=Array.from(dialog.querySelectorAll<HTMLButtonElement>('.lessonPick button'))
  const giant=powerIcon('giant'),items=[image('apple'),image('broccoli'),image('choco'),giant,image('crown')]
  const crown=new Image();crown.src=items[4]
  const runners=pick.map((_,i)=>runnerImage(defaultLook(i)))
  const touch=matchMedia('(pointer:coarse)').matches
  get<HTMLImageElement>('.lessonGiant img').src=giant
  get('.lessonDash small').textContent=touch?'Tap':'Space'
  get('.lessonGiant small').textContent=touch?'Tap':'E'

  let step=0,seat=0,at=0,destination=0,target=1,age=0,elapsed=0,win=0,boost=0,shield=0,big=0,burst=0
  let stored=false,frame=0,last=0,scale=1,size=50,x=0,y=0
  const point=(p:Point,h=0)=>{
    const s=toScreen(p.x,p.y)
    return {x:x+scale*s.x,y:y+scale*(s.y-h*Math.cos(TILT))}
  }
  function spot(n:number){
    const i=Math.floor(loop(n)),a=corners[i],b=corners[(i+1)%4],f=loop(n)-i
    return point({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f})
  }
  function fit(){
    const w=board.clientWidth,h=board.clientHeight,ratio=Math.min(2,devicePixelRatio)
    const wide=w>h*1.25
    if(team)dialog.classList.toggle('sideHud',wide)
    const top=team&&!wide?35:0
    const room=w-(wide?90:0),high=h-(wide?0:60)-top
    const compact=wide&&mode==='classic'
    scale=Math.max(1,Math.min(room/86,high/(compact?78:68)))
    size=Math.min(81,Math.max(compact?32:42,14*scale))
    x=room*.5;y=top+high*.5+size*.42
    board.width=Math.round(w*ratio);board.height=Math.round(h*ratio)
    c.setTransform(ratio,0,0,ratio,0,0)
    goal.style.width=Math.max(44,size*.96)+'px'
  }
  const lesson:(ReturnType<typeof teamLesson>&{tapMarker?:(p:Point)=>boolean})|undefined=
    mode==='chaos'?undefined:(team?teamLesson:classicLesson)({
    dialog,c,steps,title,hint,dash,goal,token,runners,spot,
    get seat(){return seat},
    get size(){return size},
    street(){
      c.clearRect(0,0,board.width,board.height)
      drawFlat(c,tile,undefined,point,scale)
    }
  })
  function show(){
    if(lesson)return lesson.show()
    const finish=step===5,ready=!win&&!finish
    steps.innerHTML=items.map((src,i)=>'<span class="'+(i<step||i===step&&win?'done':i===step?'current':'')+'"><img alt="" src="'+src+'"></span>').join('')
    steps.setAttribute('aria-label',finish?'Finished':'Step '+(step+1)+' of 5')
    title.textContent=finish?'Magnificent!':win?tasks[step][2]:stored?'Now use Giant!':tasks[step][0]
    hint.textContent=finish?'You’re ready for Sweet Street!':win?['Run with the wind!','Watch the blue ring fade.','Dash recharges in five seconds.','Saved powers go first in, first out.','Wear it the longest to win!'][step]:
      stored?'Tap Giant above Dash'+(touch?'!':' or press E.'):tasks[step][1]
    get('.lessonPick').hidden=finish
    get('.lessonEnd').hidden=!finish
    skip.hidden=finish
    use.hidden=!stored
    dash.hidden=step<2||finish
    dash.disabled=!ready||step===3||burst>0
    goal.hidden=!ready||stored
    if(ready){
      token.src=step===4?runners[1-seat].toDataURL():items[step]
      goal.setAttribute('aria-label',['Run to the apple','Run to the broccoli','Approach the chocolate','Collect Giant','Approach the crown holder'][step])
      goal.classList.toggle('crowned',step===4)
    }
    if(finish)again.focus()
  }
  function begin(n:number){
    if(lesson)return lesson.start()
    step=n;age=0;win=0;stored=false;target=n+1
    destination=at
    if(!n)at=destination=elapsed=shield=boost=burst=big=0
    if(n===4)big=0
    if(n===5)target=at
    show();coach(n)
  }
  function success(){
    if(step===0)boost=4
    if(step===1)shield=shieldDuration
    if(step===3)big=6
    if(step===4)shield=big=0
    destination=at
    win=Math.max(1.6,4.25-age)
    stored=false;show()
  }
  // Nearest equivalent point on the loop allows either direction.
  const near=(n:number)=>at+loop(n-at+2)-2
  function head(n:number){
    if(lesson)return lesson.head(n)
    if(win||stored||step===5||burst)return
    destination=near(n)
  }
  function sprint(){
    if(lesson)return lesson.sprint()
    if(dash.hidden||dash.disabled)return
    destination=near(target);burst=dashDuration;dash.disabled=true
  }
  function steer(dx:number,dy:number){
    if(lesson)return lesson.steer(dx,dy)
    if(win||stored||step===5||burst)return
    const p=spot(at),score=(q:Point)=>((q.x-p.x)*dx+(q.y-p.y)*dy)/(Math.hypot(q.x-p.x,q.y-p.y)||1)
    const forward=score(spot(at+.16))>score(spot(at-.16))
    destination=at+(forward?loop(target-at):-loop(at-target))
  }
  function travel(dt:number){
    elapsed+=dt;age+=dt
    boost=Math.max(0,boost-dt);shield=Math.max(0,shield-dt);big=Math.max(0,big-dt)
    burst=Math.max(0,burst-dt)
    if(step===5)return
    if(win){
      win-=dt
      if(win<=0)begin(step+1)
      return
    }
    if(stored)return
    if(step===2&&!burst){
      const d=near(target)-at
      target-=Math.sign(d)*dt*.18
    }
    if(!burst&&(step===2||step===4))dash.disabled=false
    const gap=destination-at,pace=.64*(burst?2.25:boost?1.43:1)
    at+=Math.sign(gap)*Math.min(Math.abs(gap),dt*pace)
    if(Math.abs(near(target)-at)>.1)return
    if((step===2||step===4)&&!burst){
      if(step===2){
        hint.textContent=shield?'Shield saved you! Now tap Dash.':'Here it comes again! Tap Dash.'
        shield=0;target=at+1;destination=at
      }else hint.textContent='You’re close! Now tap Dash.'
      return
    }
    at=destination=near(target)
    if(step===3){stored=true;show()}
    else success()
  }
  function draw(t:number){
    const p=spot(at),q=spot(target),s=size*(big?1.48:1),motion=!reduced.matches
    const clock=motion?elapsed:0
    c.clearRect(0,0,board.width,board.height)
    drawFlat(c,tile,undefined,point,scale)
    if(!goal.hidden){
      goal.style.left=q.x+'px';goal.style.top=q.y+'px'
      c.save();c.lineCap='round';c.lineWidth=5;c.strokeStyle='#673cae';c.setLineDash([2,13])
      c.lineDashOffset=-22*clock
      const direction=destination!==at?Math.sign(destination-at):Math.sign(near(target)-at)
      const end=direction>0?loop(target-at):-loop(at-target)
      c.beginPath()
      for(let i=0;i<=80;i++){const u=spot(at+i*end/80);c.lineTo(u.x,u.y)}
      c.stroke();c.restore()
    }
    const bob=Math.sin(clock*(destination===at?4:16))*(destination===at?1.5:4)
    c.fillStyle='#36254060';c.beginPath();c.ellipse(p.x,p.y,s*.42,s*.18,0,0,tau);c.fill()
    c.lineWidth=3;c.strokeStyle=seatColors[seat];c.stroke()
    c.drawImage(runners[seat],p.x-s/2,p.y-s*.91+bob,s,s)
    if(shield||burst)drawPower(c,{x:p.x,y:p.y-s*.45},s*.6,{shield,burst} as Player,clock)
    if((step===4&&win||step===5)&&crown.naturalWidth){
      c.drawImage(crown,p.x-s*.3,p.y-s*1.35+bob,s*.6,s*.6)
    }else{
      c.font='16px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
      c.lineWidth=4;c.strokeStyle='#372151';c.fillStyle='#fff'
      c.strokeText('You',p.x,p.y+18);c.fillText('You',p.x,p.y+18)
    }
    if(win||step===5){
      const phase=step===5?age:age-t
      const radius=size*(1+Math.min(1,phase))
      for(let i=0;i<22;i++){
        const angle=i*tau/22+clock*.5
        const r=motion?radius*(.65+.25*Math.sin(i*7+clock*4)):size*.88
        c.fillStyle=['#fff','#ff549b','#ffe448','#24edf2'][i%4]
        c.fillRect(p.x+r*Math.cos(angle),p.y+r*Math.sin(angle)-size*.45,5,7)
      }
    }
  }
  function tick(ms:number){
    if(!dialog.open)return
    const dt=Math.min(.08,(ms-(last||ms))/1000)
    last=ms
    if(lesson)lesson.tick(dt)
    else{travel(dt);draw(dt)}
    frame=requestAnimationFrame(tick)
  }
  function tap(p:Point){
    if(lesson?.tapMarker?.(p))return
    let best=Infinity,n=at
    for(let i=0;i<200;i++){
      const q=spot(i/50),d=Math.hypot(p.x-q.x,p.y-q.y)
      if(d<best){best=d;n=i/50}
    }
    head(n)
  }
  let down:Point|undefined
  board.onpointerdown=e=>{
    down={x:e.clientX,y:e.clientY}
    board.setPointerCapture(e.pointerId)
  }
  board.onpointercancel=()=>{down=undefined}
  board.onpointerup=e=>{
    if(!down)return
    const dx=e.clientX-down.x,dy=e.clientY-down.y
    if(Math.hypot(dx,dy)>14)steer(dx,dy)
    else tap({x:e.offsetX,y:e.offsetY})
    down=undefined
  }
  // The focused pickup disappears when collected. Keep shortcuts alive
  // while focus moves from its button to the next control.
  function shortcut(e:KeyboardEvent){
    const dir:Record<string,number[]>={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],
      KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]}
    const v=dir[e.code]
    if(!dialog.open||step===5||lesson?.finished)return
    if(e.code==='Enter'&&document.activeElement===board&&!goal.hidden){
      e.preventDefault()
      if(!e.repeat)goal.click()
      return
    }
    if(!v&&e.code!=='Space'&&e.code!=='KeyE')return
    e.preventDefault()
    if(e.repeat)return
    if(v)steer(v[0],v[1])
    else if(e.code==='KeyE')use.click()
    else sprint()
  }
  goal.onclick=()=>head(lesson?.goal??target)
  dash.onclick=sprint
  use.onclick=()=>{if(stored)success()}
  pick.forEach((button,i)=>button.onclick=()=>{
    seat=i
    pick.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
    show()
  })
  again.onclick=()=>{begin(0);board.focus()}
  exit.onclick=skip.onclick=get<HTMLButtonElement>('.lessonEnd .gold').onclick=()=>dialog.close()
  const resize=new ResizeObserver(fit)
  dialog.onclose=()=>{
    cancelAnimationFrame(frame);resize.disconnect();coach(-1)
    window.removeEventListener('keydown',shortcut)
    dialog.remove()
  }
  document.body.append(dialog)
  dialog.showModal()
  window.addEventListener('keydown',shortcut)
  resize.observe(board);fit();begin(0);board.focus({preventScroll:true})
  frame=requestAnimationFrame(tick)
}

import {toScreen,TILT,type GameMode} from '../shared/play'
import {defaultLook} from '../shared/look'
import type {Point,Town} from '../shared/types'
import {runnerImage} from './portrait'
import {drawFlat} from './flat'
import {playground} from './playground'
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
// Practice uses the game's street painter and runner portraits but only
// local input. A lap is four streets, with a safe stop at each lesson.
export function learn(mode:GameMode='classic'){
  const team=mode==='apocalypse',chaos=mode==='chaos'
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
      <button class="lessonGiant power"><img alt=""><span>Power</span><small>E</small></button>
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
  const runners=pick.map((_,i)=>runnerImage(defaultLook(i)))
  const touch=matchMedia('(pointer:coarse)').matches
  get('.lessonDash small').textContent=touch?'Tap':'Space'
  get('.lessonGiant small').textContent=touch?'Tap':'E'

  let seat=0,frame=0,last=0,scale=1,size=50,x=0,y=0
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
    const tall=chaos&&h>w*1.09
    const room=w-(tall?10:chaos?Math.min(93,w*.24):wide?90:0),high=h-(wide||chaos?0:60)-top
    const compact=chaos||wide&&mode==='classic'
    scale=Math.max(1,Math.min(room/86,high/(compact?78:68)))
    size=Math.min(81,Math.max(compact?32:42,14*scale))
    x=room*.5;y=top+high*(tall?.45:.5)+size*.42
    board.width=Math.round(w*ratio);board.height=Math.round(h*ratio)
    c.setTransform(ratio,0,0,ratio,0,0)
    goal.style.width=Math.max(44,size*.96)+'px'
  }
  const lesson:(ReturnType<typeof teamLesson>&{tapMarker?:(p:Point)=>boolean;use?:()=>void;free?:()=>void})=
    (chaos?playground:team?teamLesson:classicLesson)({
    dialog,c,steps,title,hint,dash,goal,token,runners,spot,
    get seat(){return seat},
    get size(){return size},
    street(){
      c.clearRect(0,0,board.width,board.height)
      drawFlat(c,tile,undefined,point,scale)
    }
  })
  function tick(ms:number){
    if(!dialog.open)return
    const dt=Math.min(.08,(ms-(last||ms))/1000)
    last=ms
    lesson.tick(dt)
    frame=requestAnimationFrame(tick)
  }
  function tap(p:Point){
    if(lesson.tapMarker?.(p))return
    let best=Infinity,n=0
    for(let i=0;i<200;i++){
      const q=spot(i/50),d=Math.hypot(p.x-q.x,p.y-q.y)
      if(d<best){best=d;n=i/50}
    }
    lesson.head(n)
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
    if(Math.hypot(dx,dy)>14)lesson.steer(dx,dy)
    else tap({x:e.offsetX,y:e.offsetY})
    down=undefined
  }
  // The focused pickup disappears when collected. Keep shortcuts alive
  // while focus moves from its button to the next control.
  function shortcut(e:KeyboardEvent){
    const dir:Record<string,number[]>={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],
      KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]}
    const v=dir[e.code]
    if(!dialog.open||lesson.finished)return
    if(e.code==='Enter'&&document.activeElement===board&&!goal.hidden){
      e.preventDefault()
      if(!e.repeat)goal.click()
      return
    }
    if(!v&&e.code!=='Space'&&e.code!=='KeyE')return
    e.preventDefault()
    if(e.repeat)return
    if(v)lesson.steer(v[0],v[1])
    else if(e.code==='KeyE')use.click()
    else lesson.sprint()
  }
  goal.onclick=()=>lesson.head(lesson.goal)
  dash.onclick=lesson.sprint
  use.onclick=()=>lesson.use?.()
  pick.forEach((button,i)=>button.onclick=()=>{
    seat=i
    pick.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
    lesson.show()
  })
  again.onclick=()=>{lesson.start();board.focus()}
  skip.onclick=lesson.free??(()=>dialog.close())
  exit.onclick=get<HTMLButtonElement>('.lessonEnd .gold').onclick=()=>dialog.close()
  const resize=new ResizeObserver(fit)
  dialog.onclose=()=>{
    cancelAnimationFrame(frame);resize.disconnect();coach(-1)
    window.removeEventListener('keydown',shortcut)
    dialog.remove()
  }
  document.body.append(dialog)
  dialog.showModal()
  window.addEventListener('keydown',shortcut)
  resize.observe(board);fit();lesson.start();board.focus({preventScroll:true})
  frame=requestAnimationFrame(tick)
}

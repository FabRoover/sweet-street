import {art,powerColour,powerName} from './mayhem-art'
import type {Frame,Power,Seat} from '../shared/play'

// Each scene is drawn in a 128 x 58 box. Keep the same artwork as the
// playing field, even on devices which render the town using Canvas.
const captions:Record<Power,string>={
  banana:'Drop slippery peels!',chicken:'Slow your rivals!',toot:'Blast sweets away!',
  giant:'Stomp sweets!',bubble:'Trap your rival!',vacuum:'Pull in snacks!',clones:'Distract sweets!'
}
const images=new Map<string,HTMLImageElement>()
function image(name:string){
  if(!images.has(name)){
    const img=new Image()
    img.src='./icons/'+name+'.png'
    images.set(name,img)
  }
  return images.get(name)!
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const seconds=2.65
function scene(c:CanvasRenderingContext2D,kind:Power,team:boolean,bob:boolean,t:number){
  const you=image(bob?'bob-run':'curl-run'),rival=image(bob?'curl-run':'bob-run')
  const sweet=image('candy'), hop=3*Math.abs(Math.sin(t*19))
  const phase=(start:number,duration:number)=>clamp((t-start)/duration)
  function show(icon:HTMLImageElement|HTMLCanvasElement,x:number,y:number,d:number,r=0,opacity=1){
    if(icon instanceof HTMLImageElement&&!icon.naturalWidth)return
    c.save();c.translate(x,y);c.rotate(r);c.globalAlpha=opacity
    c.drawImage(icon,-d/2,-d/2,d,d);c.restore()
  }
  function dot(x:number,y:number,r:number,paint:string){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=paint;c.fill()
  }
  function pop(x:number,y:number,k:number){
    if(k>=1||k<=0)return
    for(let i=0;i<8;i++){
      const a=Math.PI*i/4,d=10+24*k
      dot(x+d*Math.cos(a),y+d*Math.sin(a),4-4*k,i%2?'#fff':'#ffef4d')
    }
  }
  c.clearRect(0,0,128,58)
  c.fillStyle='#361c6b';c.fillRect(0,36,128,22)
  c.fillStyle='#fff5ca99'
  for(let i=0;i<8;i++)c.fillRect(20*i-(t*36)%20,50,11,2)
  switch(kind){
    case 'banana':{
      const slide=phase(1.16,.72)
      if(t>.3&&t<1.16)show(art('peel'),53,39,22)
      if(t>1.15)show(art('peel'),79,39,22)
      show(you,50+55*phase(0,1.9),29-hop,43)
      show(rival,13+40*phase(0,1.16)-23*slide,29-hop-8*Math.sin(slide*Math.PI),39,-slide*7.7)
      pop(53,34,phase(1.16,.53))
      break
    }
    case 'chicken':{
      const change=phase(.57,.33)
      if(change<1)show(rival,68+14*t,27-hop,42,0,1-change)
      if(change)show(art('chicken'),74+8*t,32-hop,31+4*change,0,change)
      show(you,18+33*t,28-hop,44)
      pop(81,28,phase(.57,.58))
      break
    }
    case 'toot':{
      const blast=phase(.48,1.2)
      show(sweet,40-53*blast,28-12*blast,33,-blast*8)
      for(let i=0;i<5;i++){
        const u=phase(.48+i*.12,.95)
        if(u>0&&u<1)dot(57-39*u+5*i,30+7*Math.sin(i*5),6+7*u,'#b6fc72bb')
      }
      show(you,65+blast*43,28-hop,44,.18*blast)
      break
    }
    case 'giant':{
      const grow=phase(.24,.47),stomp=phase(.77,.61)
      if(stomp<1)show(sweet,90,31,33,0,1-stomp**4)
      show(you,27+62*stomp,33-5*grow-8*Math.sin(stomp*Math.PI),27+30*grow,.08*Math.sin(12*t))
      pop(87,31,phase(1.2,.66))
      break
    }
    case 'bubble':{
      const lift=phase(.32,.73)
      show(you,20+39*phase(.8,1.65),28-hop,43)
      show(rival,92,34-12*lift,35)
      if(lift){
        dot(92,34-12*lift,21*lift,'#8eefff50')
        c.strokeStyle='#82fcff';c.lineWidth=2;c.stroke()
        dot(82,34-23*lift,3,'white')
      }
      break
    }
    case 'vacuum':{
      const loot=team?['carrot','apple','broccoli']:['apple','carrot','crown']
      loot.forEach((name,i)=>{
        const u=phase(.18+i*.53,.98)
        if(u<1)show(image(name),103-79*u,13+13*i+Math.sin(Math.PI*u)*10,23-8*u,u*3)
        pop(29,29,phase(1+i*.53,.44))
      })
      show(you,24,28-hop,43)
      break
    }
    case 'clones':{
      const scatter=phase(.31,1.05)
      show(sweet,95-78*scatter,24+hop,30,-.2)
      for(let i=0;i<3;i++)show(you,63+scatter*(i*25-28),33-hop,33,0,scatter*.84)
      show(you,63+scatter*45,23-hop,41)
      pop(65,27,phase(.31,.58))
      break
    }
  }
}

function animate(kind:Power,team:boolean,bob:boolean,preview:boolean){
  const box=document.createElement('div'),canvas=document.createElement('canvas')
  box.className='powerDemo';box.style.setProperty('--glow',powerColour[kind])
  box.setAttribute('role','status')
  canvas.width=256;canvas.height=116
  const c=canvas.getContext('2d')!
  c.scale(2,2)
  const label=document.createElement('span')
  label.textContent=kind==='vacuum'&&!team?'Pull in snacks & loose crowns!':captions[kind]
  box.append(canvas,label)
  const start=performance.now()
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  function frame(now:number){
    if(!box.isConnected)return
    const elapsed=Math.max(0,(now-start)/1000)
    if(elapsed>=seconds){
      if(!preview)box.remove()
      return
    }
    scene(c,kind,team,bob,still?1.15:elapsed)
    // Repaint until the local icons arrive, even for a still illustration.
    if(!still||[...images.values()].some(img=>!img.complete))requestAnimationFrame(frame)
    else if(!preview)setTimeout(()=>box.remove(),(seconds-elapsed)*1000)
  }
  requestAnimationFrame(frame)
  return box
}

const shown=new Set<Power>()
let current:{box:HTMLElement;kind:Power;notice:number}|undefined
export function introducePower(f:Frame,seat:Seat,button:HTMLElement){
  const p=f.players[seat],kind=p.queue?.[0]
  const waiting=f.time<1||p.stun>0||button.hidden||f.done
  // Two consecutive copies of one power look identical on the button.
  // Use the activation notice to dismiss even in that case.
  if(current&&(button.hidden||f.done||kind!==current.kind||!current.box.isConnected||
    f.events.some(e=>e.id>current!.notice&&e.who===seat&&e.what==='power'))){
    current.box.remove();current=undefined
  }
  if(waiting||!kind||shown.has(kind))return
  shown.add(kind)
  const key='sweetstreet.power-demo.'+kind
  try{
    if(localStorage.getItem(key))return
    localStorage.setItem(key,'seen')
  }catch{/* Private browsing can still remember the demos in this page. */}
  const box=animate(kind,!!f.team,p.kind==='bob',false)
  box.id='powerIntro'
  current={box,kind,notice:f.events.at(-1)?.id??0}
  button.after(box)
}

export function demoButton(icon:HTMLImageElement,kind:Power,team:boolean){
  const button=document.createElement('button')
  button.type='button';button.className='demoButton'
  button.setAttribute('aria-label','Show '+powerName(kind)+' in action')
  button.append(icon,'▶ Demo')
  button.onclick=()=>{
    const row=button.closest('p')!
    row.parentElement!.querySelector('.powerDemo')?.remove()
    const box=animate(kind,team,false,true)
    row.after(box)
    box.scrollIntoView({block:'nearest'})
  }
  return button
}

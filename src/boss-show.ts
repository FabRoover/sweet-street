import * as T from 'three'
import {bossIntroSeconds,bossNames,type BossIntro,type BossKind} from '../shared/survival'
import type {Frame,Seat} from '../shared/play'
import {bossFigure} from './boss-figures'
import {villain} from './survival'
import {reducedMotion} from './parade'
import './boss-show.css'

const byId=(name:string)=>document.getElementById(name)!
const poster=byId('bossIntro'),arena=byId('bossArena')
const clock=byId('bossClock').querySelector('span')!,fill=byId('bossClock').querySelector('b')!
const cardIndex=({kinds,elapsed}:BossIntro)=>Math.min(kinds.length-1,Math.floor(elapsed/bossIntroSeconds))
const splits=(kind:BossKind)=>kind==='count'||kind==='jelly'
const clamp=(x:number)=>Math.max(0,Math.min(x,1))
const {PI,sin,cos}=Math

export function closeBossPoster(){
  if(poster.hidden)return
  poster.hidden=true
  delete document.body.dataset.bossIntro
  delete poster.dataset.kind
}

// Use the room's clock for the card, action and countdown, even on reconnect.
export function bossPoster(f:Frame,intro:BossIntro){
  const first=poster.hidden
  const {kinds,elapsed}=intro,index=cardIndex(intro),kind=kinds[index]
  if(kind!==poster.dataset.kind){
    document.body.dataset.bossIntro=''
    poster.hidden=false
    poster.dataset.kind=kind
    poster.toggleAttribute('data-duo',kinds.length>1)
    const boss=f.bosses?.find(b=>b.kind===kind&&!b.mini)
    const round=f.team?'Wave '+f.team.wave:'Chaos'
    byId('bossRound').textContent=round+' · Boss'+(kinds.length>1?' '+(index+1)+' of '+kinds.length:'')
    byId('bossName').textContent=bossNames[kind]
    byId('bossMove').textContent=kind==='ice'?'Leaves ice that slows you!':kind==='donut'?'Rolls extra fast!':
      f.team?'Splits into two minis!':'Charges straight at you!'
    const bonus=f.team?(f.team.lives<f.team.max?'Win a heart!':'Team up for double hits!'):'Win a speed boost!'
    byId('bossHits').textContent=(boss?boss.hp+' hits  ·  ':'')+bonus
    if(!reducedMotion.matches)byId('bossTitle').animate(
      [{scale:'.68',opacity:.35},{scale:'1.07',opacity:1},{scale:'1'}],{duration:340,easing:'ease-out'})
  }
  const total=kinds.length*bossIntroSeconds,remaining=total-elapsed
  const age=elapsed-index*bossIntroSeconds
  arena.style.setProperty('--charge',String(reducedMotion.matches?1:clamp((age-.3)*3)*clamp((2.32-age)*3)))
  const label=remaining>0?'Back in '+Math.ceil(remaining)+'s':'GO!'
  if(clock.textContent!==label){
    clock.textContent=label
    clock.classList.toggle('go',remaining<=0)
  }
  fill.style.transform='scaleX('+clamp(remaining/total)+')'
  return first
}

type Pen=CanvasRenderingContext2D
// Speed lines, snow crystals and the impact are drawn on the existing HUD canvas.
function sparkle(c:Pen,x:number,y:number,r:number,angle:number,ice=false){
  c.save();c.translate(x,y);c.rotate(angle)
  c.fillStyle='#fffbd0';c.strokeStyle='white';c.lineWidth=r*.13;c.lineCap='round'
  c.beginPath()
  if(ice){
    for(let i=0;i<6;i++){
      c.moveTo(0,0);c.lineTo(0,-r)
      c.moveTo(-r*.28,-r*.72);c.lineTo(0,-r*.47);c.lineTo(r*.28,-r*.72)
      c.rotate(PI/3)
    }
    c.stroke()
  }else{
    for(let i=0;i<4;i++){c.lineTo(0,r);c.lineTo(-r*.27,r*.27);c.rotate(PI/2)}
    c.fill()
  }
  c.restore()
}
function strike(c:Pen,face:HTMLImageElement,u:number){
  const x=-1.1+u*1.19
  if(u<.83&&face.naturalWidth){
    c.save();c.translate(x,.18-u*.23);c.rotate(-.14)
    c.fillStyle='#fff790'
    for(let i=-1;i<=1;i++)c.fillRect(-.48,.084*i-.023,.45,.046)
    c.beginPath();c.arc(0,0,.17,0,2*PI);c.fill()
    c.lineWidth=.019;c.strokeStyle='#321949';c.stroke()
    c.drawImage(face,-.155,-.155,.31,.31)
    c.restore()
  }
  if(u<.72)return
  c.save();c.translate(-.23,-.05);c.rotate(-.19)
  const s=1.03+.15*sin(25*u)
  c.scale(s,s)
  c.fillStyle='#ffdd3e';c.lineWidth=.022;c.strokeStyle='#341746';c.lineJoin='round'
  c.beginPath()
  for(let i=0;i<22;i++){
    const r=i%2?.195:.31,a=i*PI/11
    c.lineTo(1.34*r*cos(a),r*sin(a))
  }
  c.closePath();c.fill();c.stroke()
  c.scale(.001,.001)
  c.fillStyle='#ff3a4d';c.font='156px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
  c.lineWidth=22;c.strokeText('POW!',0,0);c.fillText('POW!',0,0)
  c.restore()
}

export class BossShow{
  private scene=new T.Scene()
  private camera=new T.OrthographicCamera(-1,1,1,-1,1,3000)
  private rigs=new Map<string,ReturnType<typeof bossFigure>>()
  constructor(){
    const sun=new T.DirectionalLight(0xffecd3,2.12)
    sun.position.set(-60,100,65)
    this.scene.add(sun,new T.HemisphereLight(0xfff8ff,0xffd6ec,1.94))
    this.camera.position.z=1200
  }
  draw(intro:BossIntro,team:boolean,seat:Seat,renderer:T.WebGLRenderer|undefined,c:Pen,w:number,h:number){
    const index=cardIndex(intro),kind=intro.kinds[index],still=reducedMotion.matches
    const t=still?1.4:intro.elapsed-index*bossIntroSeconds
    const rect=arena.getBoundingClientRect()
    const x=rect.x+rect.width*.5,y=rect.y+rect.height*.5
    const size=Math.min(rect.width*.69,rect.height*.78,520)
    c.clearRect(0,0,w,h)
    if(size<1)return
    const hit=t>2.82&&t<3.02
    const spin=kind==='donut'?2*PI*clamp((t-.65)/1.05):0
    const charge=sin(PI*clamp((t-.48)/1.62))
    const dx=(hit?.13:0)+.04*sin(t*5)+(kind==='donut'?.12*sin(spin):-.12*charge*cos(t*3))
    const dy=.042*cos(t*8)
    c.save();c.translate(x,y);c.scale(size,size)
    for(const r of this.rigs.values())r.group.visible=false
    const boss=(id:string,bx:number,by:number,s:number,angle:number)=>{
      if(!renderer){
        c.save();c.translate(bx,by);c.rotate(angle);c.scale(s/72,s/72)
        villain(c,{kind,charge:!still},t)
        c.restore()
        return
      }
      const key=kind+id
      let rig=this.rigs.get(key)
      if(!rig){
        rig=bossFigure(kind)
        this.rigs.set(key,rig);this.scene.add(rig.group)
      }
      rig.group.visible=true
      rig.group.scale.setScalar(s*size)
      rig.group.position.set(x+bx*size,h-y-by*size,id?size*.55:0)
      rig.group.rotation.set(.49,.22*sin(t*4),-angle,'ZYX')
      rig.pose(t,t>.55&&t<1.8,t<.55,hit)
    }
    const pop=clamp(t/.36)
    boss('',dx,dy,.77*(.48+.52*pop+.15*sin(pop*PI)),spin-.11*sin(t*6))
    if(splits(kind)&&team&&(still||t>2.9)){
      const bounce=still?1:clamp((t-2.9)*4)
      for(const side of [-1,1])boss(String(side),side*bounce*.49,.27+.06*sin(t*10),.28*bounce,-side*.3)
    }
    if(renderer){
      this.camera.right=w;this.camera.left=0;this.camera.top=h;this.camera.bottom=0
      this.camera.updateProjectionMatrix()
      renderer.render(this.scene,this.camera)
    }
    for(let i=0;i<8;i++){
      const a=PI*(i+.5)/4
      sparkle(c,.635*cos(a),.52*sin(a),(.05+.026*sin(t*6+i*9))*(kind==='ice'?1.62:1),t+i,kind==='ice')
    }
    if(t>2.3&&t<3.02)strike(c,byId('p'+seat).querySelector('img')!,(t-2.3)/.72)
    c.restore()
  }
}

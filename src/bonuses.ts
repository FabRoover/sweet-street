import * as T from 'three'
import {ANGLE,TILT, type Bonus, type Frame, type Notice} from '../shared/play'
import type {Point} from '../shared/types'

type Brush=CanvasRenderingContext2D
type Kind=Bonus['kind']
type Snack=NonNullable<Notice['snack']>
type Flight={from:Point,who:number,snack:Snack,time:number}
type VisualFrame=Frame & {pulls?:Flight[]}
type Stamp=Kind|'ice'|Snack
type Paint=(stamp:Stamp,p:Point,height:number,px:number)=>void
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const towardCamera=new T.Vector3(Math.sin(ANGLE)*Math.cos(TILT),Math.sin(TILT),Math.cos(ANGLE)*Math.cos(TILT))
const ink='#261646',tau=Math.PI*2

function flake(c:Brush){
  c.beginPath()
  for(let i=0;i<6;i++){
    c.rotate(tau/6)
    c.moveTo(0,0);c.lineTo(0,-46)
    c.moveTo(-14,-35);c.lineTo(0,-22);c.lineTo(14,-35)
  }
  c.lineWidth=16;c.strokeStyle='#124799';c.stroke()
  c.lineWidth=10;c.strokeStyle='white';c.stroke()
  c.beginPath();c.arc(0,0,7,0,tau);c.fillStyle='#74faff';c.fill()
}
function magnet(c:Brush){
  c.rotate(.38)
  c.beginPath()
  c.moveTo(-28,-27);c.lineTo(-28,10);c.arc(0,10,28,Math.PI,0,true);c.lineTo(28,-27)
  c.lineCap='butt'
  for(const [width,colour] of [[34,ink],[24,'#ff2550']] as const){
    c.lineWidth=width;c.strokeStyle=colour;c.stroke()
  }
  c.beginPath();c.arc(0,10,34,1.57,2.85);c.lineWidth=5;c.strokeStyle='#ffadb8';c.stroke()
  for(const x of [-28,28]){
    c.fillStyle='#f6feff';c.strokeStyle=ink;c.lineWidth=5
    c.beginPath();c.roundRect(x-14,-30,28,20,2);c.fill();c.stroke()
    c.beginPath();c.moveTo(x-2,-38);c.lineTo(x+4,-45);c.lineTo(x-4,-45);c.lineTo(x+1,-52)
    c.strokeStyle='#ffef37';c.lineWidth=6;c.stroke()
  }
}
function disc(c:Brush,kind:Kind){
  c.save()
  c.translate(90,90)
  const chilly=kind==='freeze'
  c.lineCap=c.lineJoin='round'
  c.beginPath();c.arc(0,0,62,0,tau)
  const g=c.createLinearGradient(0,-64,0,64)
  g.addColorStop(0,chilly?'#51ffff':'#ff8bdd');g.addColorStop(1,chilly?'#0476fa':'#9b0ed2')
  c.fillStyle=g;c.fill();c.strokeStyle=ink;c.lineWidth=17;c.stroke()
  c.strokeStyle=chilly?'#e5ffff':'#ffeaff';c.lineWidth=7;c.stroke()
  if(chilly)flake(c)
  else magnet(c)
  c.restore()
}
function card(kind:Kind,caption:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=180
  const c=canvas.getContext('2d')!
  if(caption)c.translate(0,-18)
  else {c.translate(90,90);c.scale(1.24,1.24);c.translate(-90,-90)}
  disc(c,kind)
  if(caption){
    c.fillStyle=ink;c.strokeStyle=kind==='freeze'?'#62faff':'#ff88f6'
    c.lineWidth=5;c.beginPath();c.roundRect(9,135,162,52,22);c.fill();c.stroke()
    c.font='40px "Lilita One", sans-serif';c.fillStyle='white'
    c.textAlign='center';c.textBaseline='middle'
    c.fillText(kind==='freeze'?'Freeze':'Magnet',90,163,145)
  }
  return canvas
}
function ice(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=180
  const c=canvas.getContext('2d')!
  c.lineJoin='round'
  c.beginPath();c.moveTo(22,32);c.lineTo(103,10);c.lineTo(158,41)
  c.lineTo(164,142);c.lineTo(76,170);c.lineTo(15,143);c.closePath()
  c.fillStyle='#42e3ff62';c.fill()
  c.lineWidth=12;c.strokeStyle='#124699';c.stroke()
  c.lineWidth=6;c.strokeStyle='#b6ffff';c.stroke()
  c.beginPath();c.moveTo(22,32);c.lineTo(74,52);c.lineTo(158,41)
  c.lineTo(103,10);c.closePath();c.fillStyle='#d5ffff9c';c.fill();c.stroke()
  c.beginPath();c.moveTo(74,52);c.lineTo(76,170);c.stroke()
  c.translate(144,42);c.scale(.61,.61);c.lineCap='round';flake(c)
  return canvas
}

const stamps=new Map<Stamp,HTMLCanvasElement|HTMLImageElement>()
const sprites=new Map<Stamp,T.SpriteMaterial>()
function stamp(k:Stamp){
  let pic=stamps.get(k)
  if(!pic){
    if(k==='magnet'||k==='freeze')pic=card(k,true)
    else if(k==='ice')pic=ice()
    else{pic=new Image();pic.src='./icons/'+k+'.png'}
    stamps.set(k,pic)
  }
  return pic
}
export function prepareBadges(){
  for(const img of document.querySelectorAll<HTMLImageElement>('img[data-bonus]')){
    img.src=card(img.dataset.bonus as Kind,false).toDataURL()
  }
  for(const snack of ['apple','berry','carrot','broccoli'] as const)stamp(snack)
}
export class Pulls {
  private pickups:Flight[]=[]
  collect(e:Notice,f:Frame){
    if(e.snack&&e.at&&!reduced.matches)this.pickups.push({snack:e.snack,who:e.who,from:e.at,time:f.time})
  }
  frame(f:Frame):VisualFrame{
    if(!this.pickups.length)return f
    this.pickups=this.pickups.filter(a=>f.time-a.time<.46)
    return {...f,pulls:this.pickups}
  }
}

// Both renderers place collectibles on the street, underneath the buildings.
// Their captions and the ice blocks are part of the same depth-tested layer.
function paint(f:VisualFrame,scale:number,draw:Paint){
  const px=Math.max(43,Math.min(66,scale*11.8))
  const t=reduced.matches?0:f.time
  for(const [i,b] of (f.bonuses??[]).entries()){
    if(!b.hidden)draw(b.kind,b,(px*.57+1.8*Math.sin(t*3+i))/(scale*Math.cos(TILT)),px)
  }
  if(f.freeze>0){
    for(const piece of f.pieces){
      if(!piece.hidden&&(piece.kind==='choco'||piece.kind==='candy'))
        draw('ice',piece,5.2,Math.max(34,Math.min(68,scale*10.5)))
    }
  }
  for(const a of f.pulls??[]){
    const u=Math.max(0,Math.min(1,(f.time-a.time)/.46))
    const g=f.players[a.who],v=u*u
    draw(a.snack,{x:a.from.x+(g.x-a.from.x)*v,y:a.from.y+(g.y-a.from.y)*v},
      5+Math.sin(u*Math.PI)*7,Math.max(22,scale*6)*(1-.55*u))
  }
}
export function drawBonuses(ctx:Brush,f:Frame,project:(p:Point,h?:number)=>Point,scale:number){
  paint(f,scale,(kind,p,h,px)=>{
    const at=project(p,h),image=stamp(kind)
    if(image.width)ctx.drawImage(image,at.x-px/2,at.y-px/2,px,px)
  })
}
export function updateBonuses(group:T.Group,f:Frame,scale:number){
  let n=0
  paint(f,scale,(kind,p,h,px)=>{
    let material=sprites.get(kind)
    if(!material){
      const image=stamp(kind)
      if(!image.width)return
      const map=new T.CanvasTexture(image)
      map.colorSpace=T.SRGBColorSpace
      material=new T.SpriteMaterial({map,depthTest:true,depthWrite:false,transparent:true,alphaTest:.04})
      sprites.set(kind,material)
    }
    let sprite=group.children[n++] as T.Sprite
    if(!sprite){sprite=new T.Sprite(material);group.add(sprite)}
    sprite.material=material
    sprite.visible=true
    sprite.position.set(p.x,h,p.y)
    // Place the icy face on the near side of the sweet rather than through
    // its centre. This changes only depth, keeping the same screen position.
    if(kind==='ice')sprite.position.addScaledVector(towardCamera,6.7)
    sprite.scale.setScalar(px/scale)
  })
  for(;n<group.children.length;n++)group.children[n].visible=false
}

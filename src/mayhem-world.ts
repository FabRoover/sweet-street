import * as T from 'three'
import {level} from './relief'
import {ANGLE,TILT,toScreen,type Frame} from '../shared/play'
import type {Point} from '../shared/types'
import {art,type Art} from './mayhem-art'
import {pickupSize} from './pickups'
import {part} from './figures'
export {powerColour,powerIcon} from './mayhem-art'
export {drawWeather} from './mayhem-weather'

type Brush=CanvasRenderingContext2D
type Project=(p:Point,h?:number)=>Point
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const floor=Math.sin(TILT)
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
type Paint=(kind:Art,p:Point,width:number,height?:number)=>void

// Both renderers keep the pickup's shadow at street level. Its badge is
// drawn once on the common overlay so no wall can slice through the icon.
function street(f:Frame,scale:number,draw:Paint){
  const t=reduced.matches?0:f.time
  const width=pickupSize(scale)/scale
  for(const p of f.powers??[])if(!p.hidden)draw('shadow',p,width*.54)
  for(const p of f.peels??[]){
    const d=Math.max(24/scale,10)
    draw('peel',p,d,d*.33)
    draw('shadow',p,d)
  }
  // Match the simulation's ten-metre warning radius and 1.7 s travel time.
  for(const drop of f.rain??[]){
    const left=drop.impact-f.time
    if(left>0){
      const height=7+58*Math.pow(clamp(left/1.7,0,1),.84)
      draw('bar',drop,clamp(14*scale,36,78)/scale,height)
      draw('target',drop,22+Math.sin(t*10)*.6)
    }else draw('splat',drop,21+clamp(-left*42,0,6))
  }
  if(f.duck)draw('shadow',f.duck,28)
  for(const p of f.custard??[])draw('custard',p,18)
  for(const p of f.fakes??[]){
    draw('decoy',p,clamp(14*scale,29,64)/scale,8+Math.sin(4*t+p.x)*.8)
    draw('shadow',p,10)
  }
  for(const p of f.rolling??[])draw('shadow',p,f.event?.kind==='pudding'?28:17)
}

function duckTurn(f:Frame){
  if(!f.duck)return 1
  let dist=Infinity,right=1
  for(const p of f.players){
    const dx=p.x-f.duck.x,dy=p.y-f.duck.y,d=dx*dx+dy*dy
    if(d<dist){dist=d;right=toScreen(dx,dy).x>=0?1:-1}
  }
  return right
}
export function drawWorld(ctx:Brush,f:Frame,project:Project,scale:number){
  if(!f.mode||f.mode==='classic')return
  // The fallback composes scenery from front to back with destination-over.
  if(f.duck){
    const s=scale*30,p=project(f.duck,16),t=reduced.matches?0:f.time
    ctx.save();ctx.translate(p.x,p.y-Math.abs(Math.sin(t*7))*scale)
    ctx.scale(duckTurn(f),1);ctx.rotate(.1*Math.sin(t*7))
    ctx.drawImage(art('duck'),-s/2,-s/2,s,s);ctx.restore()
  }
  for(const [i,q] of (f.rolling??[]).entries()){
    const pudding=f.event?.kind==='pudding',r=pudding?13:8,s=scale*r*2.5
    const pose=rollPose(f.time,i,pudding),p=project(q,r+pose.bounce)
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-pose.angle)
    ctx.drawImage(art(pudding?'pudding':'pea'),-s/2,-s/2,s,s);ctx.restore()
  }
  street(f,scale,(kind,p,width,height)=>{
    const at=project(p,height??.39),w=scale*width,h=height?w:w*floor
    ctx.drawImage(art(kind),at.x-w/2,at.y-h/2,w,h)
  })
}

// The duck has a low centre of gravity and an alternating waddle. The two
// eyes and beak sit high enough to read from the isometric camera.
function rubberDuck(){
  const root=new T.Group(),body=new T.Group()
  root.add(body)
  const gold=0xffbc05,yellow=0xffdf12,orange=0xff7021,ink=0x311a42
  const mat=new Map<number,T.MeshStandardMaterial>()
  const ball=new T.SphereGeometry(1,20,14)
  function lump(colour:number,x:number,y:number,z:number,a:number,b:number,c:number){
    if(!mat.has(colour))mat.set(colour,new T.MeshStandardMaterial({color:colour,roughness:.34}))
    const piece=new T.Mesh(ball,mat.get(colour))
    piece.position.set(x,y,z);piece.scale.set(a,b,c);body.add(piece)
    return piece
  }
  lump(gold,0,9,-2,10.4,8.7,12.2)
  lump(yellow,0,10,-12.6,6,2.9,6.1).rotation.x=.62
  const wings=[-1,1].map(side=>lump(yellow,side*8.5,10,-2.8,3.2,4.4,7.8))
  lump(yellow,0,19,4,8.7,8,8.3)
  for(const side of [-1,1]){
    lump(ink,side*4.5,21.3,10.25,1.1,1.55,1.16)
    lump(0xffffff,side*4.5-.16,22.08,11,.43,.43,.43)
    lump(0xff8649,side*6.3,18.8,9.3,1.52,.8,.62).rotation.y=side*.85
  }
  lump(orange,0,17.9,12.6,4.8,1.12,3.4)
  lump(0x871f38,0,18.52,12.8,4.42,.7,3.8)
  lump(0xff8329,0,19.3,12.7,5.2,1.26,4.26)
  const hat=new T.Group()
  hat.position.set(-1,26.4,3);hat.rotation.z=.18;body.add(hat)
  for(const [colour,y,a,b] of [[0x4c349a,0,5.5,.7],[0xfffffa,1.35,4.4,2],[0x2972b9,1,4.55,.86],[0xfd3758,3.4,1.12,1.12]]){
    const m=lump(colour,0,y,0,a,b,a);hat.add(m)
  }
  return {root,place(f:Frame){
    const t=reduced.matches?0:f.time
    const angle=ANGLE+duckTurn(f)*.72+Math.sin(t*6)*.08
    const wave=Math.sin(t*7)
    root.position.set(f.duck!.x,0,f.duck!.y)
    root.rotation.y+=Math.atan2(Math.sin(angle-root.rotation.y),Math.cos(angle-root.rotation.y))*.18
    body.rotation.z=wave*.13;body.position.y=Math.abs(wave)*1.45
    body.scale.y=1+.025*Math.sin(t*14)
    for(const [i,wing] of wings.entries())wing.rotation.x=.25+(i?.22:-.22)*wave
  }}
}
const stickers=new Map<Art,T.SpriteMaterial>(),ground=new Map<Art,T.MeshBasicMaterial>()
const quad=new T.PlaneGeometry(1,1)
function texture(kind:Art){
  const map=new T.CanvasTexture(art(kind))
  map.colorSpace=T.SRGBColorSpace
  return {map,transparent:true,depthTest:true,depthWrite:false,alphaTest:.03}
}
function rollPose(time:number,i:number,pudding:boolean){
  const angle=reduced.matches?0:time*(pudding?2.5:3.7)+i
  return {angle,bounce:Math.abs(Math.sin(angle))*(pudding?1.1:2)}
}
// Bake the whole character into one mesh. The isometric camera looks
// squarely at the face as the little sprout / cherry tumbles past it.
function roller(parent:T.Group,pudding:boolean){
  const root=new T.Group()
  parent.add(root)
  root.rotation.set(-TILT,ANGLE,0,'YXZ')
  const ink=0x2d1339,white=0xfff8ce
  const body=part(root,pudding?'pudding-avalanche':'giant-pea',[0,0,0],s=>{
    s.oval(pudding?0xa9522d:0x91e125,0,0,0,1,1,1,0,0,0,22)
    if(pudding){
      s.oval(white,0,.65,0,.82,.41,.82,0,0,0,16)
      for(let j=0;j<11;j++){
        const a=j*Math.PI*2/11
        s.oval(white,.8*Math.sin(a),.52,.8*Math.cos(a),.18,.2+(j%3)*.055,.18)
      }
      s.oval(0xf5204a,0,1.08,0,.24)
      s.oval(white,-.07,1.17,.18,.055)
      s.line(0x663721,.036,[[0,1.15,0],[.01,1.26,0],[.16,1.39,0]])
    }
    for(const side of [-1,1]){
      if(pudding)s.oval(ink,.38*side,.18,.95,.21,.046,.06,.43*side)
      else s.oval(0x3ebb31,.22*side,1,0,.36,.16,.15,.44*side)
      s.oval(ink,.36*side,-.025,.94,.117,.157,.08)
      s.oval(white,.36*side-.026,.035,1.01,.04)
      s.oval(0xff8850,.56*side,-.2,.81,.13,.072,.046,0,0,side*.61)
    }
    s.oval(ink,0,-.29,.966,.18,.135,.054,0,.32)
    s.oval(0xff5577,0,-.35,.991,.088,.048,.025,0,.32)
  })
  body.scale.setScalar(pudding?13:8)
  return root
}
type StreetArt={floor:T.Group;billboards:T.Group;bird?:ReturnType<typeof rubberDuck>;peas:T.Group[];pudding:T.Group[]}
// Recycle nodes between races. Use the town's depth buffer for hazards
// and shadows, just as for the moving sweets and vegetables.
export function updateWorld(group:T.Group,f:Frame,scale:number,height=level){
  group.visible=!!f.mode&&f.mode!=='classic'
  if(!group.visible)return
  let batch:StreetArt=group.userData.street
  if(!batch){
    batch=group.userData.street={floor:new T.Group(),billboards:new T.Group(),peas:[],pudding:[]}
    group.add(batch.floor,batch.billboards)
  }
  if(f.duck){
    if(!batch.bird){batch.bird=rubberDuck();group.add(batch.bird.root)}
    batch.bird.place(f)
    batch.bird.root.position.y=height(f.duck.x,f.duck.y,f.duck.road)
  }
  if(batch.bird)batch.bird.root.visible=!!f.duck
  for(const pool of [batch.peas,batch.pudding])for(const model of pool)model.visible=false
  for(const [i,q] of (f.rolling??[]).entries()){
    const pudding=f.event?.kind==='pudding',pool=pudding?batch.pudding:batch.peas
    const model=pool[i]??=roller(group,pudding)
    const pose=rollPose(f.time,i,pudding)
    model.visible=true
    model.position.set(q.x,height(q.x,q.y,q.road)+(pudding?13:8)+pose.bounce,q.y)
    model.children[0].rotation.z=pose.angle
  }
  const {floor,billboards}=batch
  let b=0,g=0
  street(f,scale,(kind,p,width,h)=>{
    if(h!==undefined){
      if(!stickers.has(kind))stickers.set(kind,new T.SpriteMaterial(texture(kind)))
      const m=stickers.get(kind)!
      let s=billboards.children[b++] as T.Sprite
      if(!s){s=new T.Sprite(m);billboards.add(s)}
      s.visible=true;s.material=m
      s.position.set(p.x,height(p.x,p.y,p.road)+h,p.y);s.scale.setScalar(width)
    }else{
      if(!ground.has(kind))ground.set(kind,new T.MeshBasicMaterial(texture(kind)))
      const m=ground.get(kind)!
      let s=floor.children[g++] as T.Mesh
      if(!s){s=new T.Mesh(quad,m);floor.add(s)}
      s.visible=true;s.material=m
      s.position.set(p.x,height(p.x,p.y,p.road)+.4,p.y);s.scale.setScalar(width)
      s.rotation.set(-Math.PI/2,ANGLE,0,'YXZ')
    }
  })
  for(;b<billboards.children.length;b++)billboards.children[b].visible=false
  for(;g<floor.children.length;g++)floor.children[g].visible=false
}

import * as T from 'three'
import {level} from './relief'
import { part, type Sculpt } from './figures'
import type { Enemy, Frame, Happening, Player } from '../shared/play'
import type { Point } from '../shared/types'

export type Guest=Enemy|'chicken'|'guard'
export const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const dark=0x290e38,red=0xf52248,gold=0xffc919,white=0xfffaf1,honey=0xf79223
const sides=[-1,1]
const {PI,sin,cos}=Math

export function active(f:Frame|undefined,kind:Happening) {
  return f?.event?.kind===kind && f.event.starts<=f.time && f.time<f.event.ends
}
export const scaleOf=(p:Player,f:Frame)=>p.effects?.giant?1.69:active(f,'tiny')?1.37:active(f,'shrink')?.65:1
export const floatOf=(p:Player,f:Frame)=>p.effects?.bubble?3.7+sin(f.time*4):p.ready&&!p.stun&&!reducedMotion.matches?1.7*Math.abs(sin(f.time*8)):0
export const royal=(f:Frame,i:number)=>Math.max(f.chaosWin?.who===i&&f.time<f.chaosWin.until?3:0,
  i>=0&&f.holder===i&&f.mode==='chaos'?Math.floor((f.royal??0)/5):0)
export const attendants=(f:Frame)=>royal(f,f.holder)>=5?4:royal(f,f.holder)>=4?2:0

function eyes(s:Sculpt,depth:number,panic:boolean,kind:Guest) {
  const mild=kind==='chicken'||kind==='guard'
  for(const k of sides){
    const x=k*.152, tilt=(panic?-.51:.43)*k
    s.oval(dark,x,.075,depth,.149,.142,.057,tilt)
    s.oval(panic||mild?white:0xffec77,x,.075,depth+.025,.135,.124,.058,tilt)
    s.oval(dark,x*(panic?1.1:.76),.066,depth+.069,panic?.031:.061,panic?.055:.09,.025)
    s.oval(white,x*.76-.017,.099,depth+.091,.019)
    if(!mild)s.box(dark,x,panic?.266:.179,depth+.077,.337,.079,.079,.03,tilt)
    if(panic) {
      s.oval(0x23dafa,k*.49,.31,.19,.063,.11,.045,k*.63)
      s.oval(white,k*.48,.34,.229,.019)
    }
  }
  if(mild)return
  if(kind==='baron'){
    s.add(new T.TorusGeometry(.17,.028,6,20),gold,.15,.07,depth+.1)
    s.line(gold,.017,[[.315,.06,depth+.1],[.38,-.26,depth+.03],[.48,-.33,.045],[.43,-.08,0]])
  }
  if(kind==='donut'&&!panic)return // the hole is its shout
  s.oval(dark,0,-.147,depth,.154,panic?.126:.081,.061,panic?0:.15)
  s.oval(red,0,-.18,depth+.034,.076,.042,.034)
  for(const k of sides)s.add(new T.ConeGeometry(.046,.11,6),white,.083*k,-.13+.014*k,depth+.065,PI)
}

function torso(s:Sculpt,kind:Guest) {
  switch(kind){
    case 'baron':
      s.box(0x471528,0,0,0,.85,1.02,.36,.045)
      for(const x of [-.2,.2])for(const y of [.016,.344]){
        s.box(0x873b20,x,y,.19,.375,.314,.15,.044)
        s.box(0xb3592f,x,y,.25,.297,.239,.06,.025)
      }
      s.box(0xb61049,0,-.366,0,.884,.315,.442,.052)
      s.box(gold,0,-.258,0,.89,.078,.457,.031)
      for(const k of sides)s.oval(red,k*.116,-.355,.26,.131,.092,.043,k*.29)
      s.oval(gold,0,-.355,.296,.064)
      s.add(new T.CylinderGeometry(.296,.221,.32,16),dark,-.138,.684,0,.19)
      s.oval(dark,-.108,.51,0,.411,.043,.374,.19)
      s.add(new T.CylinderGeometry(.249,.246,.072,16),red,-.119,.572,0,.19)
      break
    case 'mini': case 'mallow':
      s.add(new T.CylinderGeometry(.434,.441,.773,20),0xffefed)
      for(const k of sides)s.oval(k===1?0xfffdfe:0xffc4dd,0,k*.364,0,.441,.11,.441,0,0,0,20)
      for(const k of sides)s.oval(0xff789e,k*.277,-.1,.333,.083,.047,.059)
      if(kind==='mallow'){
        for(const k of sides)s.oval(0xb62cff,.208+k*.169,.481,.168,.179,.127,.09,k*.36-.31)
        s.oval(0xff5fa1,.215,.496,.268,.101)
        for(let j=0;j<11;j++)s.oval(0xfb2b93,.456*sin(j*.572),-.31,.456*cos(j*.572),.07)
      }
      break
    case 'lol':
      s.oval(white,0,-.43,0,.058,.407,.055)
      s.add(new T.CylinderGeometry(.507,.507,.191,28),0x88efff,0,0,0,0,PI/2)
      for(let i=0;i<10;i++){
        const stripe=new T.RingGeometry(.005,.507,9,5,i*PI/5,PI/5)
        const p=stripe.getAttribute('position')
        for(let j=0;j<p.count;j++){
          const x=p.getX(j),y=p.getY(j),a=Math.hypot(x,y)*2.74
          p.setXY(j,x*cos(a)-y*sin(a),x*sin(a)+y*cos(a))
        }
        s.add(stripe,i%2?0x00bee4:white,0,0,.098)
      }
      s.add(new T.TorusGeometry(.495,.046,7,28),0x2078c7)
      for(const k of sides)s.oval(0x1a4594,k*.126,-.479,.093,.158,.096,.062,.3*k)
      s.oval(gold,0,-.47,.151,.054)
      break
    case 'donut':
      s.add(new T.TorusGeometry(.403,.207,11,30),0xd96d26)
      s.add(new T.TorusGeometry(.398,.175,10,30),0xe53298,0,0,.105)
      for(let j=0;j<26;j++){
        const a=j*PI/13,r=.38+.066*sin(j*3)
        s.oval([gold,white,0x83f6ee,red][j%4],sin(a)*r,cos(a)*r,.278,.029,.073,.032,1.25*j)
      }
      break
    case 'chicken':
      s.oval(0xffe999,0,-.28,-.135,.479,.438,.54)
      s.oval(white,0,.105,.035,.499,.503,.457,0,0,0,18)
      for(const k of [-1,0,1])s.oval(0xed1737,k*.15,.61-.042*k*k,0,.104,.202,.117,-.45*k)
      s.oval(red,0,-.245,.409,.091,.147,.084)
      s.add(new T.ConeGeometry(.18,.322,8).scale(1,1,.69),0xff9815,0,-.067,.589,0,PI/2)
      break
    case 'guard':
      s.oval(0xe71539,0,-.316,0,.311,.345,.26)
      s.oval(0xffcb7b,0,.088,0,.413,.351,.364)
      s.oval(dark,0,.504,-.033,.489,.388,.437)
      s.add(new T.CylinderGeometry(.432,.429,.132,16),gold,0,.303,0)
      s.oval(red,.052,.704,.331,.092,.281,.092,-.27)
      s.line(dark,.018,[[-.116,-.057,.341],[0,-.126,.351],[.116,-.057,.341]])
      for(const k of [-1,0,1])s.oval(gold,0,-.421+k*.111,.257,.043)
  }
}

export function guest(kind:Guest) {
  const group=new T.Group(),body=new T.Group()
  group.name=kind;group.add(body)
  const chicken=kind==='chicken',guard=kind==='guard',roll=kind==='donut'
  const height=chicken?1.05:guard?.923:kind==='lol'?.93:roll?.622:.79
  const sweet=part(body,kind+' body',[0,0,0],s=>torso(s,kind))
  const depth={baron:.293,mini:.409,mallow:.409,lol:.113,donut:.263,chicken:.479,guard:.35}[kind]
  const faces=[false,true].map(scared=>part(body,kind+' face '+scared,[0,roll?.231:0,0],s=>eyes(s,depth,scared,kind)))
  const limbs=roll?[]:sides.map(k=>{
    const leg=part(group,'marching '+kind,[k*.198,.345,0],s=>{
      s.oval(chicken?honey:dark,0,-.089,0,.063,.211,.063)
      s.oval(chicken?honey:dark,0,-.239,.069,.135,.103,.163)
    })
    const arm=part(body,kind+' arm',[k*(chicken?.415:.377),-.09,0],s=>{
      if(chicken)s.oval(0xffcd40,0,-.104,-.011,.122,.232,.352)
      else{
        s.oval(guard?red:dark,0,-.112,0,.072,.182,.067)
        s.oval(white,0,-.244,.021,.119,.121,.119)
      }
    })
    return {leg,arm,k}
  })
  // A change of speed affects only the next step. Multiplying the entire
  // race clock by a new speed used to flip the doughnut and snap limbs.
  let previous=0,extra=0,lean=0,alarm=0
  const animate=(t:number,weight:number,panic=false,charging=false)=>{
    const dt=Math.max(0,Math.min(.08,t-previous))
    previous=t
    extra+=dt*(panic?8:charging?6:0)
    const blend=1-Math.exp(-dt/.055)
    lean+=(Number(charging)-lean)*blend
    alarm+=(Number(panic)-alarm)*blend
    const step=sin(16*t+extra),stride=weight*step,bounce=stride**2
    body.position.y=height+(roll?.023:.075)*bounce+.017*cos(t*4)
    body.rotation.x=-.45+.061*sin(t*9)
    body.rotation.z=(.112+.168*alarm)*step+.24*lean
    if(roll)sweet.rotation.z+=dt*(1+weight*(charging?12:7))
    faces[0].visible=!panic;faces[1].visible=panic
    for(const {leg,arm,k} of limbs){
      leg.rotation.x=k*1.03*stride
      leg.position.y=body.position.y-height+.345
      arm.rotation.x=-k*.68*stride-.23
      const normal=chicken?1.07+.85*sin(21*t):.5+.3*stride
      arm.rotation.z=k*(normal+(2.47+.5*stride-normal)*alarm)
    }
  }
  animate(0,0)
  return {group,animate}
}

// Accessories parented to the animated jacket and head follow all looks.
// They are lazy so Classic and the portrait studio pay no extra draw calls.
export function dress(group:T.Group,stage:number,t:number){
  const body=group.getObjectByName('runner: jacket')
  const head=group.getObjectByName('runner: head')
  if(!body||!head)return
  let cape=body.getObjectByName('coronation cape')
  if(!cape&&stage>=2)cape=part(body,'coronation cape',[0,.121,-.197],s=>{
    s.oval(0xab0a34,0,-.232,-.85,.627,.096,1.026,0,-.252)
    s.oval(red,0,-.186,-.827,.574,.093,1,0,-.252)
    for(let j=-5;j<=5;j++)s.oval(white,j*.096,-.394,-1.77+.012*j*j,.081,.084,.094)
    for(const k of sides)s.oval(gold,k*.419,-.148,-.898,.036,.062,.74,0,-.244,-.22*k)
  })
  if(cape){cape.visible=stage>=2;cape.rotation.x=.14*sin(t*11);cape.rotation.y=.81+.16*cos(t*10)}
  let moustache=head.getObjectByName('monarch moustache')
  if(!moustache&&stage>=3)moustache=part(head,'monarch moustache',[0,-.17,.531],s=>{
    for(const k of sides){
      s.oval(dark,k*.157,0,0,.211,.092,.064,-.18*k)
      s.line(dark,.036,[[k*.193,-.017,0],[k*.374,-.014,0],[k*.439,.085,0],[k*.386,.14,0],[k*.334,.102,0]])
    }
  })
  if(moustache){moustache.visible=stage>=3;moustache.rotation.z=.126*sin(t*10)}
}

export function escort(p:Point & {facing:number},scale:number,n:number):Point {
  const x=(n%2===0?-1:1)*scale*(n>=2?11:7.8)
  const z=-scale*(n>=2?15.7:7.8)
  return {x:p.x+x*cos(p.facing)+z*sin(p.facing),y:p.y+z*cos(p.facing)-x*sin(p.facing)}
}

export class Parade {
  private guards:ReturnType<typeof guest>[]=[]
  private copies:{group:T.Group; source:T.Group; parts:{a:T.Object3D;b:T.Object3D}[]}[]=[]
  private layer=new T.Group()
  constructor(parent:T.Group){parent.add(this.layer)}
  reset(){
    this.layer.clear()
    this.guards=[];this.copies=[]
  }
  update(f:Frame,units:{group:T.Group}[],zoom:number,t:number,height=level){
    const count=attendants(f)
    for(let n=0;n<Math.max(count,this.guards.length);n++){
      if(!this.guards[n]){
        const usher=guest('guard')
        if(n<2)part(usher.group,'trumpet',[0,.794,.306],s=>{
          s.add(new T.CylinderGeometry(.224,.036,.627,12),gold,0,0,.336,0,PI/2)
          s.add(new T.TorusGeometry(.236,.032,6,12),honey,0,0,.65)
          s.oval(0xc86120,0,0,.655,.173,.173,.013)
        })
        if(n>=2)part(usher.group,'standard',[.533,.2,-.074],s=>{
          s.oval(gold,0,.923,0,.046,1,.046)
          s.oval(gold,0,1.99,0,.094)
          s.box(0xa734ce,.396,1.614,0,.763,.506,.066,.03)
          s.add(new T.OctahedronGeometry(.184),gold,.395,1.614,.055)
          s.add(new T.OctahedronGeometry(.184),gold,.395,1.614,-.055)
        })
        this.guards.push(usher);this.layer.add(usher.group)
      }
      const {group,animate}=this.guards[n]
      group.visible=n<count
      if(!group.visible)continue
      const p=f.players[f.holder],q=escort(p,zoom,n)
      group.position.set(q.x,height(q.x,q.y,q.road)+.4,q.y)
      group.scale.setScalar(4.06*zoom)
      group.rotation.y=p.facing
      animate(t+n*1.23,1)
    }
    const clones=f.doubles??[]
    for(let j=0;j<Math.max(clones.length,this.copies.length);j++){
      const q=clones[j]
      if(!q){this.copies[j].group.visible=false;continue}
      const source=units[q.seat].group
      if(this.copies[j]?.source!==source||this.copies[j].group.children.length!==source.children.length){
        this.copies[j]?.group.removeFromParent()
        // Clone the skeleton once, sharing the real runner's textures and
        // geometry. A copied avatar must never carry a second crown.
        const parts:{a:T.Object3D;b:T.Object3D}[]=[]
        const copy=(a:T.Object3D)=>{
          const b=a.clone(false)
          parts.push({a,b})
          for(const child of a.children)if(!['coronation cape','monarch moustache'].includes(child.name))b.add(copy(child))
          return b
        }
        const group=copy(source) as T.Group
        this.copies[j]={group,source,parts}
        this.layer.add(group)
      }
      const {group,parts}=this.copies[j]
      for(const {a,b} of parts){
        b.position.copy(a.position);b.quaternion.copy(a.quaternion)
        b.scale.copy(a.scale);b.visible=a.visible
      }
      group.visible=true
      if(q.giant&&!f.players[q.seat].effects?.giant)group.scale.multiplyScalar(1.69/scaleOf(f.players[q.seat],f))
      group.position.set(q.x,height(q.x,q.y,q.road)+.46,q.y);group.rotation.y=q.facing
    }
  }
}

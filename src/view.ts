import * as T from 'three'
import type {DestinationFrame} from './destinations'
import { makeTownView, updateOcclusion } from './town'
import { Motion } from './motion'
import { Stride } from './stride'
import {DuckFlock} from './duck-flock'
import {DuckGuide,miniFlock,flockWindows} from './duck-view'
import {TripGuide} from './trip-view'
import {TripProps} from './trip-props'
import { drawPower,Impacts } from './effects'
import { Pulls,updatePulls } from './bonuses'
import { drawTarget, crownGuide, streetTarget, type Box } from './landing'
import { makeFigure,disposeAvatar,walkingSnack,type Kind } from './figures'
import {chaosEffects} from './chaos-fx'
import { active, dress, floatOf, guest, Parade, reducedMotion, royal, scaleOf } from './parade'
import { drawWeather, powerColour, updateWorld } from './mayhem-world'
import { drawPickups,pickupLayout,tappedPickup,type Pickup } from './pickups'
import { drawFlat } from './flat'
import { drawSurvival,drawRescueArrow } from './survival'
import { BossStage } from './boss-stage'
import {BossShow} from './boss-show'
import { bossBounds,onBoss } from './boss-layout'
import { footsteps, raceEffects, defenceBadge } from './feedback'
import { actorWindows,hazardWindows } from './actor-windows'
import { position } from '../shared/mercator'
import { contains } from '../shared/outlines'
import { Atlas } from './atlas'
import { joinLandmarkParts } from './join-landmarks'
import { withShortcuts } from '../shared/shortcuts'
import { architecture,landmarkHeight } from './architecture'
import { level,relief,groundPoint,pickGround,type Ground } from './relief'
import {streetAt,traceStreet} from './street-picking'
import { Roads,distance } from '../shared/roads'
import { ANGLE,TILT,toScreen,fromScreen,names,type Frame,type Seat,type Piece,type Notice } from '../shared/play'
import type { Town,Point } from '../shared/types'
import { defaultLook,cleanLook,seatColors as colours,type Look } from '../shared/look'

const gold='#ffe530', edge='#2b194a'
const angles=[Math.sin(ANGLE),Math.cos(ANGLE)]
const tau=2*Math.PI
const ease=(ms:number,delay:number)=>1-Math.exp(-ms/delay)
type Token=ReturnType<typeof guest> & {shadow:T.Mesh;ring?:T.Mesh;at:Point;stride?:Stride;hen?:ReturnType<typeof guest>}
const img=new Image();img.src='./icons/crown.png'
const surface=document.getElementById('town') as HTMLCanvasElement
const canvas=document.getElementById('overlay') as HTMLCanvasElement
const ctx=canvas.getContext('2d')!
const projectY=Math.cos(TILT)
function circle(x:number,y:number,r:number,fill:string,outline?:string,weight=2){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=fill;ctx.fill()
  if(outline){ctx.lineWidth=weight;ctx.strokeStyle=outline;ctx.stroke()}
}
function label(x:number,y:number,text:string,size:number,bg:string,used:Box[],local:boolean,crowned:boolean,lock:number,shield:boolean,flash:boolean){
  ctx.font=size+'px "Lilita One", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  // Fit the complete nickname, including names with identical prefixes.
  const badge=crowned?size*(lock||shield?2.5:1.3):0
  const limit=Math.max(size,Math.min(size*10,innerWidth*.4-badge))
  const width=Math.min(ctx.measureText(text).width,limit)+size*1.2+badge,h=1.55*size
  const r=width/2,pad=h/2+4
  if(x<0||x>innerWidth||y>innerHeight+h)return
  const anchor=x
  x=Math.max(r+4,Math.min(innerWidth-r-4,x))
  y=Math.max(pad,Math.min(innerHeight-pad,y))
  // Retain all four names at a junction. Stack upwards first, then move
  // to the nearest free side when the screen edge or scoreboard intervenes.
  const fits=(a:number,b:number)=>a>=r+3&&a<=innerWidth-r-3&&b>=pad&&b<=innerHeight-pad&&
    !used.some(p=>Math.abs(a-p.x)<r+p.w+4&&Math.abs(b-p.y)<h/2+p.h+4)
  if(!fits(x,y)){
    const rows=[0,1,2,3,4].map(row=>y-row*(h+5))
    rows.push(y+h*.4)
    const free=rows.find(top=>fits(x,top))
    if(free!==undefined)y=free
    else{
      const offset=r+size*2.5
      const sides=[anchor-offset,anchor+offset,...used.flatMap(p=>[p.x-p.w-r-5,p.x+p.w+r+5])]
        .sort((a,b)=>Math.abs(a-x)-Math.abs(b-x))
      for(const top of [...rows,y+h+5,y+2*(h+5),y+3*(h+5),y+4*(h+5)]){
        const side=sides.find(a=>Math.abs(a-x)<width+32&&(top<=y||Math.abs(a-anchor)>=offset)&&fits(a,top))
        if(side!==undefined){x=side;y=top;break}
      }
    }
  }
  if(!fits(x,y)){
    // No detached tags under the scoreboard. Keep a crown visible even if
    // the runner has moved right up against the edge of the viewport.
    if(!local&&!crowned)return
    const clear=[1,2,3,4,5].map(i=>y+i*(h+4)).find(top=>fits(x,top))
    if(clear!==undefined)y=clear
    else if(!local)return
  }
  const box={x,y,w:r,h:h/2}
  used.push(box)
  ctx.fillStyle=bg;ctx.strokeStyle=edge;ctx.lineWidth=2
  ctx.beginPath();ctx.roundRect(x-width/2,y-h/2,width,h,h/2);ctx.fill();ctx.stroke()
  if(Math.abs(x-anchor)>r){
    const dir=Math.sign(anchor-x),a=x+(r-h*.1)*dir
    ctx.beginPath();ctx.moveTo(a,y-5);ctx.lineTo(a+7*dir,y);ctx.lineTo(a,y+5)
    ctx.stroke();ctx.fill()
  }else if(local){
    ctx.beginPath();ctx.moveTo(x-5,y+h/2-1);ctx.lineTo(x,y+h/2+5);ctx.lineTo(x+5,y+h/2-1)
    ctx.stroke();ctx.fill()
  }
  if(crowned){
    const cx=x-r+h/2
    circle(cx,y,h*.49,edge,flash?'#ffe752':undefined,3)
    if(lock||shield)defenceBadge(ctx,cx+size*1.24,y,size,lock)
    if(img.naturalWidth)ctx.drawImage(img,cx-h*.44,y-h*.46,h*.88,h*.88)
  }
  ctx.fillStyle=edge;ctx.fillText(text,x+badge/2,y+1,limit)
  return box
}
function disk(r:number,colour:number,opacity:number,inner=0){
  const mat=new T.MeshBasicMaterial({color:colour,transparent:true,opacity,depthWrite:false,side:T.DoubleSide})
  const m=new T.Mesh(new T.RingGeometry(inner,r,40),mat)
  m.rotation.x=-Math.PI/2
  return m
}

export class View{
  private renderer?:T.WebGLRenderer
  private scene=new T.Scene()
  private streetActors=new T.Group()
  private parade=new Parade(this.streetActors)
  private flock=new DuckFlock(this.streetActors)
  private duckGuide?:DuckGuide
  private trips?:TripGuide
  private tripProps=new TripProps(this.streetActors)
  private bossStage=new BossStage(this.streetActors)
  private cast=new T.Scene()
  private pullTokens=new T.Group()
  private worldTokens=new T.Group()
  private ground:Ground=level
  private skyline=0
  private pulls=new Pulls()
  private camera=new T.OrthographicCamera(-1,1,1,-1,.1,4200)
  private target={x:0,y:0}
  private town?:Town
  private model?:T.Group
  private roads?:Roads
  private motion=new Motion()
  private impacts=new Impacts()
  private units:Token[]=[]
  private looks=names.map((_,i)=>defaultLook(i))
  private runnerNames:readonly string[]=names
  get teamRoads(){return this.roads}
  refreshHud(){this.hudState=-1}
  private rescue?:Box
  private marker?:Point
  private holderTag?:Box & {seat:number}
  private pickups:Pickup[]=[]
  private hud:Box[]=[]
  private hudState=-1
  private hudBottom=0
  private tokens:T.Group=new T.Group()
  private destinationFrame?:DestinationFrame
  private previewSlot?:DOMRect
  private preview=true
  private replay=false
  private dirty=true
  private w=0
  private h=0
  private ratio=1
  private scale=1
  private raceScale=1
  private cx=0
  private cy=0
  private mx=0
  private my=0
  private mapSize=0
  private mapScale=1
  private seat:Seat=0
  private route:Point[]=[]
  private destination?:Point
  private destinationAge=0
  private particles:{x:number;y:number;dx:number;dy:number;life:number;ink:string}[]=[]
  private atlas?:Atlas
  editingPin=false
  private exploring=false
  private zoom=1
  private island?:{x:number;y:number}
  private pointer={x:0,y:0}
  private touched=false
  constructor(){
    try{
      if(new URLSearchParams(location.search).has('flat'))throw new Error('Canvas mode')
      const context=surface.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance'})
      if(!context)throw new Error('No WebGL 2')
      this.renderer=new T.WebGLRenderer({canvas:surface,context,antialias:true,alpha:true})
      this.renderer.setClearColor(0,0)
    }catch{surface.hidden=true}
    const sun=new T.DirectionalLight(0xffecd3,2.12)
    sun.position.set(-60,100,65)
    const sky=new T.HemisphereLight(0xfff8ff,0xffd6ec,1.94)
    this.cast.add(sky,sun,this.tokens)
    this.streetActors.add(this.pullTokens,this.worldTokens)
    this.scene.add(sky.clone(),sun.clone(),this.streetActors)
    window.addEventListener('resize',()=>this.dirty=true)
    surface.addEventListener('webglcontextrestored',()=>this.dirty=true)
    document.fonts.ready.then(()=>this.dirty=true)
  }
  setTown(town:Town,keepCamera=false,frame?:DestinationFrame){
    // Derive the same lanes as the simulation before any visual-only
    // changes to the building footprints. The atlas and both views share them.
    town=joinLandmarkParts(withShortcuts(town))
    this.preview=true;this.dirty=true;this.streetActors.visible=this.tokens.visible=false
    this.destinationFrame=frame
    if(!keepCamera)this.explore()
    if(this.town===town)return
    this.town=town;this.roads=new Roads(town)
    this.ground=relief(town).height
    this.island=undefined
    // Frame a small island around the pin instead of fitting mostly empty
    // ocean. Retain the full original bounds for panning and zooming out.
    for(const ring of Object.values(town.waterHoles??{}).flat()){
      if(!contains({ring},{x:0,y:0})||ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>=town.radius-1))continue
      let x=0,y=0
      for(const p of ring){
        const at=groundPoint(p,this.ground)
        x=Math.max(x,Math.abs(at.x));y=Math.max(y,Math.abs(at.y))
      }
      if(x>10&&y>10&&x<town.radius*.87)this.island={x,y}
      break
    }
    // Fit real spires into the overview without globally shrinking a
    // landmark or changing the camera scale during the race.
    this.skyline=0
    const include=(p:Point,h:number)=>{
      this.skyline=Math.max(this.skyline,h*projectY-groundPoint(p,this.ground).y)
    }
    for(const [i,ring] of town.buildings.entries()){
      if(ring.length<3)continue
      const h=architecture(town,i).top
      for(const p of ring)include(p,h)
    }
    for(const p of town.landmarks??[])include(p,landmarkHeight(town,p))
    if(this.model){
      this.scene.remove(this.model)
      this.model.traverse(o=>{
        if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}
      })
    }
    if(this.renderer){
      this.model=makeTownView(town)
      this.scene.add(this.model)
    }
    this.atlas=new Atlas(town)
  }
  explore(open=false){
    this.exploring=open;this.zoom=1;this.target={x:0,y:0}
    if(open&&this.island&&this.town){
      const span=(this.town.radius+2)*2*(angles[0]+angles[1])
      const fit=Math.min(innerWidth*.96/span,Math.max(innerHeight*.66,innerHeight-133)/(span*Math.sin(TILT)+34))
      this.zoom=Math.min(4,Math.max(1,this.islandScale(innerWidth,innerHeight-92)/fit))
    }
    this.editingPin=false;this.dirty=true
  }
  private islandScale(w:number,h:number){
    if(!this.island)return 0
    return Math.min(w*.46/this.island.x,h*.43/Math.max(this.island.y,this.skyline))
  }
  pinLocation(){
    if(!this.town?.grid||Math.hypot(this.target.x,this.target.y)<1)return
    const [longitude,lat]=position(this.town.grid,this.target)
    return {lat,lon:((longitude+540)%360)-180}
  }
  centreOn(x:number,y:number){this.pan(this.cx-x,this.cy-y)}
  pan(dx:number,dy:number){
    if(!this.exploring)return
    const d=pickGround(-dx/this.scale,-dy/this.scale,this.target,this.ground),r=this.town!.radius
    this.target.x=Math.min(r,Math.max(-r,d.x))
    this.target.y=Math.min(r,Math.max(-r,d.y))
    this.dirty=true
  }
  magnify(factor:number,x=this.cx,y=this.cy){
    if(!this.exploring)return
    if(!factor){this.target={x:0,y:0};this.zoom=1;this.dirty=true;return}
    const z=Math.max(1,Math.min(this.zoom*factor,10))
    this.pan((x-this.cx)*(this.zoom/z-1),(y-this.cy)*(this.zoom/z-1))
    this.zoom=z
  }
  crownJump(_from:number,time:number,to?:Point){this.motion.jump(time,to)}
  setLooks(looks:(Look|null)[],labels:readonly string[]=names,local?:{seat:number;look:Look}){
    this.runnerNames=labels
    for(let i=0;i<names.length;i++){
      // The local costume is a render-only copy. Remote looks still pass validation.
      const next=local?.seat===i?local.look:cleanLook(looks[i])??defaultLook(i)
      const before=this.looks[i]
      this.looks[i]=next
      const obj=this.units[i]
      if(!obj?.ring||JSON.stringify(before)===JSON.stringify(next))continue
      const fig=makeFigure(i%2?'bob':'curl',next)
      fig.group.position.copy(obj.group.position)
      fig.group.rotation.copy(obj.group.rotation)
      fig.group.scale.copy(obj.group.scale)
      fig.group.visible=obj.group.visible
      this.tokens.remove(obj.group)
      disposeAvatar(obj.group)
      this.tokens.add(fig.group)
      obj.hen=undefined
      Object.assign(obj,fig)
    }
    this.dirty=true
  }
  private clearUnits(){
    for(const obj of this.units){
      obj.group.removeFromParent()
      if(obj.ring)disposeAvatar(obj.group)
      for(const disk of [obj.shadow,obj.ring]){
        if(!disk)continue
        disk.removeFromParent()
        disk.geometry.dispose()
        if(disk.material instanceof T.Material)disk.material.dispose()
      }
    }
    this.units=[]
  }
  start(frame:Frame,seat:Seat){
    this.replay=document.body.dataset.replay==='true'
    this.motion=new Motion()
    this.duckGuide=frame.flock&&this.roads?new DuckGuide(this.roads,i=>this.renderer?this.units[i]?.at:undefined):undefined
    this.trips=this.roads?new TripGuide(this.roads):undefined
    this.parade.reset()
    this.impacts=new Impacts()
    this.pulls=new Pulls(!!frame.mode&&frame.mode!=='classic')
    this.exploring=false
    this.preview=false;this.dirty=true;this.seat=seat;this.marker=undefined;this.holderTag=undefined;this.pickups=[]
    this.route=[];this.destination=undefined;this.particles=[];this.touched=false;this.pointer={x:0,y:0}
    const focus=frame.players[seat]
    const goal=this.follow(frame)
    this.target={x:focus.x*.67+goal.x*.33,y:focus.y*.67+goal.y*.33}
    this.streetActors.visible=this.tokens.visible=true
    if(!this.renderer)return
    const list=[...frame.players,...frame.pieces,{...frame.crown,kind:'crown',enemy:undefined}]
    const count=frame.players.length
    if(this.units.length!==list.length||list.some((p,i)=>this.units[i]?.group.name!==(p.enemy??p.kind)))this.clearUnits()
    for(const [i,p] of list.entries()){
      if(!this.units[i]){
        const fig=p.enemy?guest(p.enemy):makeFigure(p.kind as Kind,i<count?this.looks[i]:undefined)
        const shadow=disk(i<count?4.6:3.15,0x612528,.24)
        const ring=i<count?disk(5.6,0xffffff,.98,4.35):undefined
        // Street actors and their shadows share the town's depth buffer.
        const layer=i<count||p.kind==='crown'?this.tokens:this.streetActors
        layer.add(fig.group,shadow)
        if(ring){this.tokens.add(ring);ring.renderOrder=1}
        this.units.push({...fig,shadow,ring,at:{x:0,y:0}})
      }
      const obj=this.units[i]
      obj.at={x:p.x,y:p.y,road:p.road}
      if(i<count||p.kind==='candy'||p.kind==='choco')obj.stride=new Stride(p)
      obj.group.rotation.set(0,ANGLE,0)
    }
  }
  private resize(){
    const w=this.w=innerWidth,h=this.h=innerHeight
    const d=this.ratio=Math.min(devicePixelRatio||1,2,Math.max(1,1900/Math.max(w,h)))
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)||ctx.getTransform().a!==d){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
      ctx.setTransform(d,0,0,d,0,0)
      this.renderer?.setPixelRatio(d)
      this.renderer?.setSize(w,h,false)
    }
    this.cx=w*.5;this.cy=h*.53
    this.previewSlot=undefined
    if(this.exploring){
      this.cy=h*.50
      const r=this.town!.radius
      const span=(r+2)*2*(angles[0]+angles[1])
      const extra=Math.max(0,this.skyline-span*Math.sin(TILT)*.5)
      this.scale=this.zoom*Math.min(w*.96/span,Math.max(h*.66,h-133)/(span*Math.sin(TILT)+34+extra))
      if(!this.editingPin)this.cy+=Math.min(h*.29,extra*this.scale*.5/this.zoom)
    }else if(this.preview){
      this.target={x:0,y:0}
      const bound=(this.town!.radius+2)*2*(angles[0]+angles[1])
      const extra=Math.max(0,this.skyline-bound*Math.sin(TILT)*.5)
      const slot=document.getElementById('openPreview')?.getBoundingClientRect()
      if(slot?.width&&slot.height){
        // Show the neighbourhood around the pin. Explore map still fits the whole map.
        this.previewSlot=slot
        const across=slot.width/bound,high=slot.height/(bound*Math.sin(TILT))
        this.scale=Math.max(1.58*Math.min(across,high),1.32*across,
          Math.min(3.7*across,this.islandScale(slot.width,slot.height)))
        this.cx=slot.left+slot.width/2
        this.cy=slot.top+slot.height*.55+Math.min(slot.height*.19,extra*this.scale*.5)
        if(this.destinationFrame){
          // Leave some streets around the landmark. Fit the entire silhouette
          // even when the setup controls leave only a shallow strip of map.
          const [x,y,width]=this.destinationFrame
          this.target={x,y}
          this.scale=Math.min(slot.width,slot.height/.66)/width
          this.cy=slot.top+slot.height*.5
        }
      }else{
        const side=document.querySelector<HTMLElement>('.side:not([hidden])')?.getBoundingClientRect()
        const availableW=w>h?(side?.left||w*.6):w,availableH=w>h?h-24:(side?.top||h*.55)
        this.cx=availableW/2;this.cy=availableH*.51
        this.scale=Math.min(availableW*.95/bound,availableH*.9/(bound*Math.sin(TILT)+25+extra))
        this.cy+=extra*this.scale*.5
      }
    }else{
      this.scale=(this.replay?1.04:.82)*Math.max(3.45,Math.min(w/92,h/93,Math.sqrt(w*h)/113,9))
      this.raceScale=this.scale
      this.mapSize=Math.min(158,w<=h?Math.max(84,w*.24):Math.max(76,h*.22))
      const left=12,half=this.mapSize/2
      let top=12
      for(const id of ["scores","exit","transfer"]){
        const rect=document.getElementById(id)!.getBoundingClientRect()
        // Reserve the full crown warning width, even during the shorter countdown.
        if(rect.left<left+this.mapSize+10 || (id==='transfer'&&w<560))top=Math.max(top,rect.bottom+12)
      }
      this.mx=left+half;this.my=top+half
      this.hudState=-1
      this.mapScale=this.mapSize/(this.town!.radius*2.96)
    }
    this.frameCamera()
    this.dirty=false
  }
  private frameCamera(){
    const c=this.camera
    c.left=-this.cx/this.scale;c.right=(this.w-this.cx)/this.scale
    c.top=this.cy/this.scale;c.bottom=-(this.h-this.cy)/this.scale
    c.updateProjectionMatrix()
  }
  invalidate(){this.dirty=true}
  private screen=(p:Point,height=0)=>{
    const q=toScreen(p.x-this.target.x,p.y-this.target.y)
    const above=height+this.ground(p.x,p.y,p.road)-this.ground(this.target.x,this.target.y)
    return {x:this.cx+q.x*this.scale,y:this.cy+(q.y-above*projectY)*this.scale}
  }
  private tappedHolder(tap:Point,f:Frame){
    const i=f.holder,runner=f.players[i]
    if(!runner||runner.hidden||f.team||i===this.seat)return false
    const tag=this.holderTag
    if(tag?.seat===i&&Math.abs(tap.x-tag.x)<=tag.w&&Math.abs(tap.y-tag.y)<=tag.h)return true
    // Aim at the sprite as drawn, including its crown and the whole bubble.
    // The destination is still the runner's ground position at tap time.
    const zoom=this.actorScale()*scaleOf(runner,f),lift=floatOf(runner,f),size=this.scale*zoom
    if(runner.effects?.bubble&&distance(tap,this.screen(runner,5.9*zoom+lift))<=7.25*size)return true
    const at=this.units[i]?.at??runner,feet=this.screen(at),top=this.screen(at,19*zoom+lift)
    return Math.abs(tap.x-feet.x)<=Math.max(17,4.5*size)&&tap.y>=top.y&&tap.y<=feet.y+size*2
  }
  aim(x:number,y:number,frame:Frame):Point{
    const mini=Math.max(Math.abs(x-this.mx),Math.abs(y-this.my))<=this.mapSize/2
    const dx=mini?(x-this.mx)/this.mapScale:(x-this.cx)/this.scale
    const dy=mini?(y-this.my)/this.mapScale:(y-this.cy)/this.scale
    let q=mini?fromScreen(dx,dy*Math.sin(TILT)):pickGround(dx,dy,this.target,this.ground)
    // A marked street can be chosen on the ground, on its floating
    // countdown or arrow, or directly on the overview.
    const tap={x,y}
    const target=frame.flock?undefined:streetTarget(frame)
    const project=mini?this.miniPoint:this.screen
    const duck=frame.flock&&this.duckGuide?.tap(tap,frame.flock,project,mini,this.scale)
    const trip=this.trips?.tap(frame,tap,project,mini,this.scale)
    const trapped=frame.team?.jelly
    const friend=trapped&&trapped.seat!==this.seat?frame.players[trapped.seat]:undefined
    const arrow=this.rescue
    if(trip&&(!mini||!duck||distance(tap,project(trip))<distance(tap,project(duck))))q=trip
    else if(duck)q=duck
    else if(friend&&(mini?distance(tap,this.miniPoint(friend))<14:
        (arrow&&Math.abs(x-arrow.x)<=arrow.w&&Math.abs(y-arrow.y)<=arrow.h)||
        distance(tap,this.screen(friend,5))<Math.max(30,this.scale*6)))q=friend
    else if(target&&(
      mini&&distance(tap,this.miniPoint(target))<16||
      !mini&&this.marker&&Math.abs(x-this.marker.x)<34&&Math.abs(y-this.marker.y)<23||
      !mini&&distance(tap,this.screen(target))<21
    ))q=target
    else if(!mini){
      const boss=frame.bosses?.find(b=>onBoss(b,this.screen(b),tap,this.scale))
      const hits=[...(frame.team?.jelly?[frame.players[frame.team.jelly.seat]]:[]),...(frame.holder<0&&!frame.team&&!frame.flock?[frame.crown]:[]),...frame.pieces.filter(f=>!f.hidden&&f.kind!=='choco'&&f.kind!=='candy')]
      const close=hits.find(h=>distance(tap,this.screen(h,5))<Math.max(18,this.scale*5))
      const power=tappedPickup(this.pickups,frame,tap)
      if(this.tappedHolder(tap,frame))q=frame.players[frame.holder]
      else if(boss)q=boss
      else if(close===frame.crown)q=close
      else if(power)q=power
      else if(close)q=close
      else if(this.roads?.hasBridges)q=streetAt(this.town!,tap,q,this.screen,this.scale)
    }
    // A tap sets one fixed destination, even if a runner moves away.
    const r=this.roads!,p=frame.players[this.seat]
    const goal=r.nearest(q)
    this.route=r.corners(r.nearest(p),goal)
    this.destination=goal;this.destinationAge=0;this.touched=true
    // Use the announced coordinates so a crossing bridge doesn't divert
    // the player to a different segment when the server resolves the route.
    const pin=q===target||q===frame.crown||q===frame.players[frame.holder]||q===trip?q:goal
    return r.hasBridges?{x:pin.x,y:pin.y,road:r.index(goal.a,goal.b)}:{x:pin.x,y:pin.y}
  }
  steering(dx:number,dy:number){
    this.route=[];this.destination=undefined
    this.pointer={x:dx,y:dy};this.touched=false
  }
  impact(e:Notice,f:Frame){
    this.impacts.add(e,f)
    this.pulls.collect(e,f)
  }
  burst(p:Point,colour:string){
    const at=this.screen(p,5),offset=Math.max(18,6.4*this.scale*(this.renderer?this.actorScale():1))
    for(let i=0;i<17;i++){
      const a=Math.random()*tau,r=45+Math.random()*105
      this.particles.push({x:at.x+offset*Math.cos(a),y:at.y+offset*Math.sin(a),dx:r*Math.cos(a),dy:r*Math.sin(a)-70,life:.4*(1+Math.random()),ink:i%3===0?'white':colour})
    }
  }
  private place(p:Piece,i:number,time:number,ms:number,f:Frame){
    const obj=this.units[i],group=obj.group,g=group.position,a=obj.at
    const dx=p.x-a.x,dz=p.y-a.y,gap=Math.hypot(dx,dz)
    // Treat a respawn as a fresh start even if it is on a nearby street.
    const returning=!group.visible
    const mix=gap>20||returning?1:ease(ms,46)
    a.x+=dx*mix;a.y+=dz*mix
    a.road=p.road
    const street=this.ground(a.x,a.y,a.road)
    g.set(a.x,street+.45,a.y)
    group.visible=obj.shadow.visible=!p.hidden
    if(obj.ring)obj.ring.visible=!p.hidden
    if(p.hidden)return
    const player=i<f.players.length,sweet=p.kind==='candy'||p.kind==='choco'
    const runner=player?f.players[i]:undefined
    const effects=runner?.effects
    const size=runner?scaleOf(runner,f):p.enemy==='mini'?.64:p.enemy?1.14:1
    const stunned=player&&f.players[i].stun>0
    const stride=obj.stride?.sample(p,f.time,ms,returning||stunned)??Number(walkingSnack(p,f))
    const stage=royal(f,i)
    // Let each little villain turn partly toward the camera so its face
    // reads when chasing away from the viewer, especially on a tiny screen.
    const desired=p.enemy||effects?.chicken?ANGLE+.69*Math.sin(p.facing-ANGLE):stage>=3?ANGLE+.39*Math.sin(p.facing-ANGLE):stride>0?p.facing:group.rotation.y
    group.rotation.y+=Math.atan2(Math.sin(desired-group.rotation.y),Math.cos(desired-group.rotation.y))*ease(ms,84)
    group.rotation.z=stunned?.24*Math.sin(time*21):0
    group.scale.setScalar((player?5.8:(sweet?7:5.9))*this.actorScale()*size)
    if(runner){
      if(effects?.chicken&&!obj.hen){
        obj.hen=guest('chicken')
        obj.hen.group.scale.setScalar(1.18)
        group.add(obj.hen.group)
      }
      if(obj.hen){
        group.children[0].visible=!effects?.chicken
        obj.hen.group.visible=!!effects?.chicken
        if(obj.hen.group.visible)obj.hen.animate(time+i,stride)
      }
      if(f.mode==='chaos')dress(group,stage,time)
      if(effects?.spin)group.rotation.y=ANGLE+(reducedMotion.matches?0:f.time*16)
      g.y+=floatOf(runner,f)
      if(active(f,'disco')){
        group.rotation.z+=.24*Math.sin(f.time*9+i)
        g.y+=1.7*Math.abs(Math.sin(f.time*9))
      }
    }
    obj.shadow.scale.setScalar(size)
    obj.shadow.position.set(g.x,street+.36,g.z)
    if(obj.ring){
      const ring=obj.ring as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
      ring.position.set(g.x,street+.41,g.z)
      ring.material.color.set(colours[i])
      ring.scale.setScalar(this.actorScale()*size*(1+.045*Math.sin(time*7)))
    }
    obj.animate(time+i*1.92,stride,p.panic,p.charging)
  }
  private actorScale(){return Math.max(1,Math.min(1.49,5.4/this.scale))}
  private miniPoint=(p:Point)=>{
    const a=toScreen(p.x,p.y)
    return{x:this.mx+a.x*this.mapScale,y:this.my+a.y*this.mapScale/Math.sin(TILT)}
  }
  private minimap(f:Frame){
    const s=this.mapSize/2,x=this.mx,y=this.my
    const local=this.miniPoint
    ctx.beginPath();ctx.roundRect(x-s,y-s,2*s,2*s,15)
    ctx.fillStyle='#271b4ad9';ctx.fill();ctx.strokeStyle='#fffa';ctx.lineWidth=2;ctx.stroke()
    ctx.beginPath()
    for(const e of this.town!.edges){
      const a=local(this.town!.nodes[e.a]),b=local(this.town!.nodes[e.b])
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
    }
    ctx.lineCap='round';ctx.lineWidth=Math.max(1.55,s/34);ctx.strokeStyle='#d3c8f39e';ctx.stroke()
    if(this.roads?.hasBridges){
      ctx.beginPath()
      for(const e of this.town!.edges)if(e.bridge){
        const a=local(this.town!.nodes[e.a]),b=local(this.town!.nodes[e.b])
        ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
      }
      ctx.lineWidth=4.5;ctx.strokeStyle='#22173c';ctx.stroke()
      ctx.lineWidth=1.9;ctx.strokeStyle='#9efaff';ctx.stroke()
    }
    if(this.destination){
      const start=local(f.players[this.seat])
      ctx.beginPath();ctx.moveTo(start.x,start.y)
      for(const pt of [...this.route,this.destination]){
        const at=local(pt);ctx.lineTo(at.x,at.y)
      }
      ctx.lineWidth=4;ctx.strokeStyle=edge;ctx.stroke()
      ctx.lineWidth=2.4;ctx.strokeStyle=gold;ctx.stroke()
      const end=local(this.destination)
      circle(end.x,end.y,4.5,gold,edge,1.5)
    }
    for(const p of f.pieces)if(!p.hidden&&(p.kind==='choco'||p.kind==='candy')){
      const m=local(p);circle(m.x,m.y,2.4,p.panic?'#b6faff':'#ff722e',edge,1)
    }
    for(const b of f.powers??[])if(!b.hidden){
      const q=local(b);circle(q.x,q.y,3.4,powerColour[b.kind],'#fff',1)
    }
    for(const boss of f.bosses??[]){
      const m=local(boss)
      if(boss.assist&&boss.assist.seat!==this.seat&&boss.assist.until>f.time)circle(m.x,m.y,10,gold,edge,1.6)
      circle(m.x,m.y,boss.mini?4:6,'#d91b53','white',1.8)
    }
    if(f.team?.jelly){
      const m=local(f.players[f.team.jelly.seat]);circle(m.x,m.y,9,'#cf5bfb','white',1.6)
    }
    if(f.flock)miniFlock(ctx,f.flock,local,this.seat)
    if(f.duck){const q=local(f.duck);circle(q.x,q.y,5,gold,edge,1)}
    this.trips?.mini(ctx,f,local)
    for(const [i,p] of [...f.players.entries()].sort(([a],[b])=>Number(a===this.seat)-Number(b===this.seat))){
      const m=local(p)
      circle(m.x,m.y,i===this.seat?5.3:4.3,colours[i],i===this.seat?'white':edge,1.8)
    }
    const c=local(f.crown)
    if(!f.team&&!f.flock&&img.naturalWidth)ctx.drawImage(img,c.x-9,c.y-17,18,18)
    if(f.landing)drawTarget(ctx,local(f.landing),8,f.jump,true)
  }
  private waypoints(f:Frame,dt:number){
    const p=f.players[this.seat]
    if(this.destination){
      this.destinationAge+=dt
      const goal=this.destination
      if(distance(p,goal)<3&&Math.abs(this.ground(p.x,p.y,p.road)-this.ground(goal.x,goal.y,goal.road))<2||p.ready){this.destination=undefined;this.route=[];return}
      while(this.route.length&&distance(p,this.route[0])<5)this.route.shift()
      ctx.save();ctx.setLineDash([3,8]);ctx.lineCap='round';ctx.lineWidth=4
      ctx.strokeStyle=colours[this.seat]
      ctx.beginPath()
      traceStreet(p,[...this.route,goal],w=>{
        const m=this.screen(w);ctx.lineTo(m.x,m.y)
      })
      ctx.stroke();ctx.restore()
      const pt=this.screen(goal)
      circle(pt.x,pt.y,7,colours[this.seat],'white',3)
      if(this.destinationAge<1.2){
        const x=pt.x,y=pt.y
        ctx.save()
        ctx.globalAlpha=Math.min(1,(1.2-this.destinationAge)*4)
        ctx.strokeStyle=edge;ctx.lineWidth=2.5;ctx.lineJoin='round'
        ctx.fillStyle=gold
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-31);ctx.lineTo(x+20,y-25);ctx.lineTo(x,y-18)
        ctx.fill();ctx.stroke();ctx.restore()
      }
    }else if(p.turn)footsteps(ctx,this.screen,p,p.turn,colours[this.seat],f.time,this.scale)
    // The buffered turn path already ends in an arrow on the chosen street.
    if(!p.turn?.length&&!this.touched&&Math.hypot(this.pointer.x,this.pointer.y)>0){
      const here=this.screen(p)
      ctx.save();ctx.translate(here.x,here.y);ctx.rotate(Math.atan2(this.pointer.y,this.pointer.x));ctx.translate(8*this.scale,0)
      ctx.fillStyle='white';ctx.strokeStyle=edge;ctx.lineWidth=2
      ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-6,-8);ctx.lineTo(-3,0);ctx.lineTo(-6,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()
    }
  }
  private follow(f:Frame){
    return this.replay||f.flock?f.players[this.seat]:streetTarget(f)??f.players[this.seat]
  }
  private getHud(f:Frame){
    const me=f.players[this.seat]
    // Remeasure at layout changes, not every animation frame.
    const state=Number(!!f.landing)+2*Number(!!f.event)+4*Number(me.shield>0)+
      8*(me.effects?Object.keys(me.effects).length:0)+128*Number(!document.getElementById('teamNews')?.hidden)+
      256*Number(!!document.getElementById('powerIntro'))+512*Number(!!me.queue?.length)
    if(state===this.hudState)return
    this.hudState=state
    const r=this.mapSize/2
    this.hudBottom=0
    this.hud=[{x:this.mx,y:this.my,w:r,h:r}]
    for(const id of ['scores','transfer','tools','dash','usePower','powers','street','hint','banner','eventFlag','teamNews','powerIntro','attribution']){
      const box=document.getElementById(id)?.getBoundingClientRect()
      if(!box?.width||!box.height)continue
      if(id==='eventFlag'||id==='transfer'||id==='teamNews')this.hudBottom=Math.max(this.hudBottom,box.bottom)
      this.hud.push({x:box.left+box.width/2,y:box.top+box.height/2,w:box.width/2,h:box.height/2})
    }
  }
  private heads(f:Frame,t:number,used:Box[]){
    this.rescue=!this.replay&&f.team?drawRescueArrow(ctx,f,this.seat,this.screen,this.w,this.h,used):undefined
    if(this.rescue)used.push(this.rescue)
    this.holderTag=undefined
    if(!this.replay&&!f.team&&!f.flock){
      const goal=streetTarget(f)
      this.marker=goal?crownGuide(ctx,img,this.screen(goal),this.w,this.h,this.hud,
        f.players.map(p=>this.screen(p)),[],
        this.scale,f.landing?f.jump:0):undefined
      if(this.marker)used.push({...this.marker,w:34,h:18})
    }
    for(const [i,p] of f.players.entries()){
      if(p.hidden)continue
      const zoom=this.actorScale()*scaleOf(p,f)
      const at=this.screen(this.renderer?this.units[i].at:p,6*zoom+floatOf(p,f))
      used.push({...at,w:Math.max(18,4*zoom*this.scale),h:Math.max(19,4.5*zoom*this.scale)})
      if(i===f.holder){
        const crown=this.screen(this.renderer?this.units[i].at:p,15*zoom+floatOf(p,f))
        used.push({...crown,w:Math.max(21,5*zoom*this.scale),h:Math.max(13,3.6*zoom*this.scale)})
      }
    }
    const priority=(i:number)=>i===this.seat?0:i===f.holder?1:2
    for(const [i,g] of [...f.players.entries()].sort(([a],[b])=>priority(a)-priority(b))){
      if(g.hidden)continue
      const zoom=this.actorScale()*scaleOf(g,f),lift=floatOf(g,f)
      const h=(f.holder===i?20:14)*zoom+lift+
        (f.mode==='chaos'||f.mode==='apocalypse'?2.9*zoom:0)
      const at=this.renderer?this.units[i].at:g
      if(this.screen(at).y<0||this.screen(at).y>this.h+h*this.scale)continue
      const a=this.screen(at,h)
      const size=this.scale*zoom
      let top=a.y-9+(reducedMotion.matches?0:Math.sin(t*3)*1.5)
      if(g.shield>0||g.immune>0||g.burst>0){
        const centre=this.screen(at,5.7*zoom+lift)
        const rim=drawPower(ctx,centre,Math.max(21,7.25*size),g,f.time)
        top=Math.min(top,rim-12)
      }
      const crowned=!f.team&&i===f.holder
      const box=label(a.x,top,this.runnerNames[i]||names[i],Math.min(16,Math.max(12,this.scale*2.2)),colours[i],used,i===this.seat&&!this.replay,crowned,f.crownLock||0,g.guard,!!g.burst||!g.guard&&!f.crownLock&&this.openUntil>f.time)
      if(crowned&&box)this.holderTag={...box,seat:i}
    }
  }
  private openUntil=0
  private showBoss=new BossShow()
  private guarded=-1
  render(t:number,ms:number,f?:Frame){
    if(!this.town||(!this.dirty&&this.preview))return
    if(f&&this.replay)t=f.time
    if(this.dirty||this.w!==innerWidth||this.h!==innerHeight)this.resize()
    if(f?.intro&&!this.preview&&!this.replay){
      this.showBoss.draw(f.intro,!!f.team,this.seat,this.renderer,ctx,this.w,this.h)
      return
    }
    if(f){
      const guarded=f.crownLock||f.players[f.holder]?.guard
      if(!guarded&&this.guarded>=0&&f.holder===this.guarded)this.openUntil=f.time+.7
      if(f.time<0||guarded)this.openUntil=0
      this.guarded=guarded?f.holder:-1
    }
    const dt=ms/1000,flight=!!f&&!f.flock&&!this.preview&&this.motion.flying(f,this.actorScale())
    if(f&&!this.preview){
      f=this.pulls.frame(f)
      if(this.duckGuide)f=this.duckGuide.frame(f,ms)
      if(!this.replay)this.getHud(f)
      const g=f.players[this.seat],k=ease(ms,110)
      // Ease toward the announced street and leave room to change direction.
      const focus=this.follow(f)
      const dx=focus.x-g.x,dy=focus.y-g.y
      const v=toScreen(dx,dy)
      v.y-=(this.ground(focus.x,focus.y,focus.road)-this.ground(g.x,g.y,g.road))*projectY
      const fit=Math.min(this.raceScale,.61*this.w/(Math.abs(v.x)||1),.46*this.h/(Math.abs(v.y)||1))
      const desired=Math.max(fit,this.raceScale*.71)
      this.scale+=(desired-this.scale)*ease(ms,desired<this.scale?265:560)
      this.frameCamera()
      const lead=Math.min(.36,.215*this.w/this.scale/(Math.abs(v.x)||1),.15*this.h/this.scale/(Math.abs(v.y)||1))
      // At phone landscape heights an event and the countdown can stack
      // over a runner. Keep their face and route in the visible strip.
      const room=this.hudBottom+17*this.actorScale()*this.scale*projectY+19
      const shift=this.replay?0:Math.max(0,Math.min(this.h*.615,room)-(this.cy-v.y*lead*this.scale))
      const follow=pickGround(v.x*lead,v.y*lead-shift/this.scale,g,this.ground)
      this.target.x+=(follow.x-this.target.x)*k
      this.target.y+=(follow.y-this.target.y)*k
      if(this.renderer){
        updatePulls(this.pullTokens,f,this.scale,this.ground)
        updateWorld(this.worldTokens,f,this.scale,this.ground)
        this.flock.draw(f.flock,this.ground,this.actorScale(),reducedMotion.matches?0:t,this.screen,this.w,this.h,this.scale)
        this.tripProps.draw(f.trip,this.ground,reducedMotion.matches?0:f.time)
        const list=[...f.players,...f.pieces]
        for(const [i,p] of list.entries())this.place(p,i,t,ms,f)
        this.parade.update(f,this.units,this.actorScale(),t,this.ground)
        this.bossStage.draw(f,this.scale,this.ground,reducedMotion.matches)
        const c=this.units[list.length],carried=f.holder>=0
        const v=carried?this.units[f.holder].group.position:undefined
        const x=v?.x??f.crown.x,z=v?.z??f.crown.y
        const zoom=this.actorScale()*(carried?scaleOf(f.players[f.holder],f):1)
        const ground=this.ground(x,z,f.crown.road)
        c.group.position.set(x,(carried?13.2*zoom+(v!.y-.45):ground+2.6)+Math.sin(t*4)*.6,z)
        c.group.scale.setScalar((carried?6.7:9.3)*zoom*(active(f,'shrink')?2:1));c.animate(t,0)
        c.group.visible=!flight&&!f.team&&!f.flock
        c.shadow.visible=!carried&&!f.team&&!f.flock;c.shadow.position.set(x,ground+.39,z)
      }
    }
    const cam=this.camera
    const z=this.target.y
    const ground=this.ground(this.target.x,z)
    cam.position.set(this.target.x+angles[0]*1400,ground+1400*Math.tan(TILT),z+angles[1]*1400)
    cam.lookAt(this.target.x,ground,z)
    ctx.clearRect(0,0,this.w,this.h)
    const flockBoxes=f?.flock&&!this.preview?flockWindows(f.flock,this.screen,this.scale,this.actorScale(),this.w,this.h):[]
    if(this.renderer){
      if(this.model){
        const frame=this.preview?undefined:f
        const actors=frame?actorWindows(frame.pieces,this.screen,this.scale*this.actorScale(),this.w,this.h,
          i=>this.units[frame.players.length+i].at):[]
        if(frame)actors.unshift(...hazardWindows(frame,this.screen,this.scale))
        const height=frame&&active(frame,'tiny')?.23:frame&&active(frame,'jelly')&&!reducedMotion.matches?1+.13*Math.sin(frame.time*10):1
        if(flockBoxes.length)actors.push(...flockBoxes)
        updateOcclusion(this.model,frame?.players??[],this.scale,frame&&!frame.flock?streetTarget(frame):undefined,frame?.powers,actors,this.seat,height)
      }
      this.renderer.render(this.scene,cam)
      if(!this.preview){
        // Runners and crown draw in a separate pass. Sweets and snacks
        // keep their street depth behind the local scenery windows.
        this.renderer.autoClear=false
        this.renderer.clearDepth()
        this.renderer.render(this.cast,cam)
        this.renderer.autoClear=true
      }
    }else drawFlat(ctx,this.town,this.preview?undefined:f,this.screen,this.scale,flight,this.looks,this.actorScale(),this.seat,flockBoxes)
    if(this.preview){
      // The selected landmark is named on the setup card. Explore map restores all labels and the pin.
      if(this.destinationFrame&&!this.exploring&&this.previewSlot)return
      this.atlas!.annotate(ctx,this.screen,this.scale,this.cx*2,this.exploring?this.h:(this.previewSlot?.bottom??this.cy*2),this.exploring?'model':'preview',
        this.previewSlot?[{x:this.cx,y:0,w:this.cx,h:this.previewSlot.top}]:[],
        this.editingPin?{x:this.cx,y:this.cy}:undefined)
      return
    }
    if(!f)return
    const occupied:Box[]=this.replay?[]:this.hud.slice()
    // Use the displayed runner positions, including network interpolation.
    const avoid:Box[]=[]
    if(f.bosses?.length)for(const [i,p] of f.players.entries()){
      if(p.hidden)continue
      const zoom=this.actorScale()*scaleOf(p,f)
      const at=this.renderer?this.units[i].at:p
      const head=this.screen(at,(f.holder===i?18:13)*zoom+floatOf(p,f)),feet=this.screen(at)
      avoid.push({x:head.x,y:(head.y+feet.y)/2,w:4.9*zoom*this.scale,h:(feet.y-head.y)/2+3})
    }
    // Give the centre of play, warnings and nameplates first choice of space.
    for(const boss of f.bosses??[]){
      const box=bossBounds(boss,this.screen(boss),this.scale)
      occupied.push(box)
      if(boss.warning)for(const point of boss.lane??[])occupied.push({...this.screen(point),w:21,h:17})
    }
    this.trips?.world(ctx,f,this.screen,this.scale,reducedMotion.matches,!this.renderer)
    drawWeather(ctx,f,this.screen,this.scale,this.w,this.h)
    drawSurvival(ctx,f,this.screen,this.scale,this.seat,{avoid,occupied})
    this.motion.trails(ctx,this.screen,f,this.scale,colours,this.seat)
    if(f.flock)this.duckGuide?.effects(ctx,f,this.screen,this.scale,this.actorScale(),!this.renderer,reducedMotion.matches,occupied)
    else this.motion.party(ctx,this.screen,f,this.scale,this.actorScale())
    chaosEffects(ctx,this.screen,f,this.seat,this.scale,this.actorScale(),!!this.replay)
    if(!this.replay)this.waypoints(f,dt)
    this.impacts.draw(ctx,this.screen,f,this.scale*this.actorScale())
    if(!this.replay)this.minimap(f)
    raceEffects(ctx,this.screen,f,this.scale*this.actorScale(),this.seat)
    this.heads(f,t,occupied)
    for(const [i,p] of f.players.entries()){
      if(p.hidden)continue
      const zoom=this.actorScale()*scaleOf(p,f)
      const at=this.screen(this.renderer?this.units[i].at:p,6*zoom+floatOf(p,f))
      occupied.push({...at,w:Math.max(22,6*zoom*this.scale),h:Math.max(30,8*zoom*this.scale)})
    }
    if(f.landing)occupied.push({...this.screen(f.landing),w:47,h:56})
    if(f.flock&&!this.replay)this.duckGuide?.point(ctx,f,this.seat,this.screen,occupied,this.w,this.h,this.scale)
    if(!f.team&&!f.flock&&f.holder<0)occupied.push({...this.screen(f.crown,5),w:26,h:28})
    const me=f.players[this.seat]
    for(const point of me.turn??[])occupied.push({...this.screen(point),w:15,h:16})
    if(f.trip){
      if(!this.replay)this.trips?.point(f,this.seat,this.screen,occupied,this.w,this.h)
      if(f.trip.kind==='chest'||f.trip.kind==='infestation'){
        const radius=Math.max(22,this.scale*6)
        occupied.push({...this.screen(f.trip,4),w:radius,h:radius})
      }
    }
    for(const {x,y,radius} of flockBoxes)occupied.push({x,y,w:radius,h:radius})
    this.pickups=pickupLayout(f,this.screen,this.scale,this.w,this.h,occupied,reducedMotion.matches)
    drawPickups(ctx,this.pickups)
    if(!this.replay)this.trips?.draw(ctx,f,this.screen)
    const urgent=!!(f.landing||f.trip||f.event||f.team?.jelly||f.bosses?.length||me.burst||me.stun||f.time<.65)
    if(!urgent){
      occupied.push(...this.pickups)
      for(const p of f.pieces)if(!p.hidden)occupied.push({...this.screen(p,5),w:5*this.scale,h:8*this.scale})
      this.atlas!.annotate(ctx,this.screen,this.scale,this.w,this.h,'race',occupied)
    }
    if(flight)this.motion.crown(ctx,this.screen,f,img,this.actorScale(),this.w,this.h)
    for(const p of this.particles){
      p.life-=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=275*dt
      if(p.life>0)circle(p.x,p.y,Math.min(4,p.life*13),p.ink)
    }
    this.particles=this.particles.filter(p=>p.life>0)
  }
}

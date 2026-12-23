import * as T from 'three'
import { makeTownView } from './town'
import { makeFigure,type Kind } from './figures'
import { drawFlat,drawRunners } from './flat'
import type { StreetMap } from './basemap'
import { Sparkles } from './sparkles'
import { position } from '../shared/mercator'
import { Atlas,plan } from './atlas'
import { Roads,distance } from '../shared/roads'
import { ANGLE,TILT,toScreen,fromScreen,names,type Frame,type Seat,type Piece } from '../shared/play'
import type { Town,Point } from '../shared/types'

const ice='#00e7eb', pink='#ff407c', gold='#ffe530', edge='#2b194a'
const colours=[pink,ice]
const angles=[Math.sin(ANGLE),Math.cos(ANGLE)]
const tau=2*Math.PI
const ease=(ms:number,delay:number)=>1-Math.exp(-ms/delay)
type Token=ReturnType<typeof makeFigure> & {shadow:T.Mesh;ring?:T.Mesh;at:Point}
const img=new Image();img.src='./icons/crown.png'
const surface=document.getElementById('town') as HTMLCanvasElement
const canvas=document.getElementById('overlay') as HTMLCanvasElement
const ctx=canvas.getContext('2d')!
const projectY=Math.cos(TILT)
function circle(x:number,y:number,r:number,fill:string,outline?:string,weight=2){
  ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=fill;ctx.fill()
  if(outline){ctx.lineWidth=weight;ctx.strokeStyle=outline;ctx.stroke()}
}
function label(x:number,y:number,text:string,size:number,ink:string,bg:string){
  ctx.font=size+'px "Lilita One", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  const width=ctx.measureText(text).width+size*1.2,h=1.55*size
  ctx.fillStyle=bg;ctx.strokeStyle=edge;ctx.lineWidth=2
  ctx.beginPath();ctx.roundRect(x-width/2,y-h/2,width,h,h/2);ctx.fill();ctx.stroke()
  ctx.fillStyle=ink;ctx.fillText(text,x,y+1)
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
  private cast=new T.Scene()
  private camera=new T.OrthographicCamera(-1,1,1,-1,.1,4200)
  private target={x:0,y:0}
  private town?:Town
  private model?:T.Group
  private roads?:Roads
  private units:Token[]=[]
  private tokens:T.Group=new T.Group()
  private preview=true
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
  private basemap?:StreetMap
  private sparkles?:Sparkles
  north=false
  routes=true
  editingPin=false
  private mapMode?:'plan'|'model'
  private zoom=1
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
    this.cast.add(new T.HemisphereLight(0xfff8ff,0xffd6ec,1.94),sun,this.tokens)
    window.addEventListener('resize',()=>this.dirty=true)
    surface.addEventListener('webglcontextrestored',()=>this.dirty=true)
    document.fonts.ready.then(()=>this.dirty=true)
  }
  setTown(town:Town){
    this.preview=true;this.dirty=true;this.tokens.visible=false
    this.explore()
    if(this.town===town)return
    this.basemap?.dispose()
    this.basemap=undefined
    this.north=false
    this.town=town;this.roads=new Roads(town)
    this.sparkles=new Sparkles(this.roads)
    if(this.model){
      this.scene.remove(this.model)
      this.model.traverse(o=>{
        if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}
      })
    }
    if(this.renderer){
      this.model=makeTownView(town)
      this.scene.add(this.model)
      if(town.grid)void import('./basemap').then(({StreetMap})=>{
        if(this.town===town)this.basemap=new StreetMap(town,()=>this.invalidate())
      }).catch(()=>{ /* The local street plan works offline too. */ })
    }
    this.atlas=new Atlas(town)
  }
  explore(mode?:'plan'|'model'){
    if(!mode||!this.mapMode||this.editingPin){this.zoom=1;this.target={x:0,y:0}}
    this.mapMode=mode
    this.editingPin=false
    this.north=mode==='plan'
    this.routes=true
    this.dirty=true
  }
  pinLocation(){
    if(!this.town?.grid||Math.hypot(this.target.x,this.target.y)<1)return
    const [longitude,lat]=position(this.town.grid,this.target)
    return {lat,lon:((longitude+540)%360)-180}
  }
  centreOn(x:number,y:number){this.pan(this.cx-x,this.cy-y)}
  pan(dx:number,dy:number){
    if(!this.mapMode)return
    const d=this.mapMode==='plan'?{x:dx,y:dy}:fromScreen(dx,dy)
    const r=this.editingPin&&this.basemap?.ready?Math.max(1200,this.town!.radius):this.town!.radius
    this.target.x=Math.min(r,Math.max(-r,this.target.x-d.x/this.scale))
    this.target.y=Math.min(r,Math.max(-r,this.target.y-d.y/this.scale))
    this.dirty=true
  }
  magnify(factor:number,x=this.cx,y=this.cy){
    if(!this.mapMode)return
    if(!factor){this.target={x:0,y:0};this.zoom=1;this.dirty=true;return}
    const z=Math.max(1,Math.min(this.zoom*factor,10))
    this.pan((x-this.cx)*(this.zoom/z-1),(y-this.cy)*(this.zoom/z-1))
    this.zoom=z
  }
  start(frame:Frame,seat:Seat){
    this.north=false
    this.sparkles?.reset()
    this.preview=false;this.dirty=true;this.seat=seat
    this.route=[];this.destination=undefined;this.particles=[];this.touched=false;this.pointer={x:0,y:0}
    const focus=frame.players[seat];this.target={x:focus.x*.67+frame.crown.x*.33,y:focus.y*.67+frame.crown.y*.33}
    this.tokens.visible=true
    if(!this.renderer)return
    const list=[...frame.players,...frame.pieces,{...frame.crown,kind:'crown'}]
    for(const [i,p] of list.entries()){
      if(!this.units[i]){
        const fig=makeFigure(p.kind as Kind)
        const shadow=disk(i<2?4.6:3.15,0x612528,.24)
        const ring=i<2?disk(5.6,0xffffff,.98,4.35):undefined
        this.tokens.add(fig.group,shadow)
        if(ring)this.tokens.add(ring)
        this.units.push({...fig,shadow,ring,at:{x:0,y:0}})
      }
      const obj=this.units[i]
      obj.at={x:p.x,y:p.y}
      obj.group.rotation.y=this.north?0:ANGLE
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
    if(this.mapMode){
      this.cy=h*.50
      const r=this.town!.radius
      const span=(r+2)*2*(angles[0]+angles[1])
      this.scale=this.zoom*(this.north?Math.min(w*.92,Math.max(h*.58,h-163))/(2*r):
        Math.min(w*.96/span,Math.max(h*.66,h-133)/(span*Math.sin(TILT)+34)))
    }else if(this.preview){
      const side=document.querySelector<HTMLElement>('.side:not([hidden])')?.getBoundingClientRect()
      const left=w>h
      const availableW=left?(side?.left||w*.6):w,availableH=left?h-24:(side?.top||h*.55)
      this.cx=availableW/2;this.cy=availableH*.51
      this.target={x:0,y:0}
      const bound=(this.town!.radius+2)*2*(angles[0]+angles[1])
      this.scale=this.north?Math.min(availableW*.89,availableH*.84)/(2*this.town!.radius):
        Math.min(availableW*.95/bound,availableH*.9/(bound*Math.sin(TILT)+25))
    }else{
      this.scale=this.north?Math.max(3.65,Math.min(6.3,w/98,h/98)):Math.max(3.45,Math.min(w/92,h/93,Math.sqrt(w*h)/113,9))
      this.raceScale=this.scale
      this.mapSize=Math.min(180,Math.max(88,Math.min(w,h)*.245))
      this.mx=this.mapSize/2+14;this.my=h-this.mapSize/2-32
      this.mapScale=this.mapSize/(this.town!.radius*(this.north?2.25:2.96))
    }
    this.model?.traverse(o=>{
      if(o.userData.building)o.scale.y=this.preview?1:.70
      if(o.userData.coveredRoute)o.visible=!this.preview
    })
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
    if(this.north)return {x:this.cx+(p.x-this.target.x)*this.scale,y:this.cy+(p.y-this.target.y-height*projectY)*this.scale}
    const q=toScreen(p.x-this.target.x,p.y-this.target.y)
    return {x:this.cx+q.x*this.scale,y:this.cy+(q.y-height*projectY)*this.scale}
  }
  aim(x:number,y:number,frame:Frame):Point{
    const mini=Math.hypot(x-this.mx,y-this.my)<this.mapSize*.54
    const dx=mini?(x-this.mx)/this.mapScale:(x-this.cx)/this.scale
    const dy=mini?(y-this.my)/this.mapScale:(y-this.cy)/this.scale
    let q=this.north?{x:dx,y:dy}:fromScreen(dx,mini?dy*Math.sin(TILT):dy)
    if(!mini){q.x+=this.target.x;q.y+=this.target.y}
    // Players often aim for the crown or the rival's head, above the road.
    if(!mini){
      const hits=[frame.crown,frame.players[1-this.seat],...frame.pieces.slice(4).filter(f=>!f.hidden)]
      const close=hits.find(h=>distance({x,y},this.screen(h,5))<Math.max(18,this.scale*5))
      if(close)q=close
    }
    return this.chase(frame,q)
  }
  chase(frame:Frame,q:Point=frame.crown){
    const r=this.roads!,p=frame.players[this.seat]
    const goal=r.nearest(q)
    this.route=r.route(r.nearest(p),goal).slice(0,-1).map(i=>r.nodes[i])
    this.destination=goal;this.destinationAge=0;this.touched=true
    return {x:goal.x,y:goal.y}
  }
  steering(dx:number,dy:number){
    this.route=[];this.destination=undefined
    this.pointer={x:dx,y:dy};this.touched=false
  }
  burst(p:Point,colour:string,small=false){
    const at=this.screen(p,small?3:7)
    for(let i=0;i<(small?6:17);i++){
      const a=Math.random()*tau,r=45+Math.random()*(small?55:105)
      this.particles.push({x:at.x,y:at.y,dx:r*Math.cos(a),dy:r*Math.sin(a)-70,life:(small?.18:.4)*(1+Math.random()),ink:i%3===0?'white':colour})
    }
  }
  // Compensate for the camera tilt on the ground plane only. The characters
  // stay upright and their feet track the north-up map at 1:1 horizontal scale.
  private depth(y:number){return this.north?y/Math.sin(TILT):y}
  private place(p:Piece,i:number,time:number,ms:number,f:Frame){
    const obj=this.units[i],group=obj.group,g=group.position,a=obj.at
    const dx=p.x-a.x,dz=p.y-a.y,running=Math.hypot(dx,dz)>.12
    const mix=distance(p,a)>20?1:ease(ms,46)
    a.x+=dx*mix;a.y+=dz*mix
    // A little leap on a successful tag keeps the two runners visible.
    const hop=i===f.holder&&f.grace>1.95?Math.sin((2.7-f.grace)*Math.PI/.75)*4:0
    g.set(a.x,.45+hop,this.depth(a.y))
    group.visible=obj.shadow.visible=!p.hidden
    if(p.hidden)return
    const stunned=i<2&&f.players[i].stun>0
    const desired=running?p.facing:group.rotation.y
    group.rotation.y+=Math.atan2(Math.sin(desired-group.rotation.y),Math.cos(desired-group.rotation.y))*ease(ms,84)
    group.rotation.z=stunned?.24*Math.sin(time*21):0
    group.scale.setScalar((i<2?5.8:(i<6?7:5.9))*this.actorScale())
    obj.shadow.position.set(g.x,.36,g.z)
    if(obj.ring){
      const ring=obj.ring as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
      ring.position.set(g.x,.41,g.z)
      ring.material.color.set(f.holder===i&&f.grace>0?gold:colours[i])
      ring.scale.setScalar(this.actorScale()*(1+.045*Math.sin(time*7)))
    }
    obj.animate(time+i*1.92,running&&!stunned)
  }
  private actorScale(){return Math.max(1,Math.min(1.32,5.4/this.scale))}
  private minimap(f:Frame){
    const s=this.mapSize/2,x=this.mx,y=this.my
    const local=(p:Point)=>{
      if(this.north)return {x:x+p.x*this.mapScale,y:y+p.y*this.mapScale}
      const a=toScreen(p.x,p.y)
      return{x:x+a.x*this.mapScale,y:y+a.y*this.mapScale/Math.sin(TILT)}
    }
    ctx.beginPath();ctx.roundRect(x-s,y-s,2*s,2*s,15)
    ctx.fillStyle='#271b4ad9';ctx.fill();ctx.strokeStyle='#fffa';ctx.lineWidth=2;ctx.stroke()
    ctx.beginPath()
    for(const e of this.town!.edges){
      const a=local(this.town!.nodes[e.a]),b=local(this.town!.nodes[e.b])
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
    }
    ctx.lineCap='round';ctx.lineWidth=Math.max(1.55,s/34);ctx.strokeStyle='#d3c8f39e';ctx.stroke()
    for(const p of f.pieces.slice(0,4))if(!p.hidden){
      const m=local(p);circle(m.x,m.y,2.4,'#ff722e',edge,1)
    }
    for(const [i,p] of f.players.entries()){
      const m=local(p)
      circle(m.x,m.y,i===this.seat?5.3:4.3,colours[i],i===this.seat?'white':edge,1.8)
    }
    const c=local(f.crown)
    if(img.naturalWidth)ctx.drawImage(img,c.x-9,c.y-17,18,18)
  }
  private waypoints(f:Frame,dt:number){
    const p=f.players[this.seat]
    if(this.destination){
      this.destinationAge+=dt
      const goal=this.destination
      if(distance(p,goal)<3||this.destinationAge>9){this.destination=undefined;this.route=[];return}
      if(this.route.length&&distance(p,this.route[0])<4)this.route.shift()
      ctx.save();ctx.setLineDash([3,8]);ctx.lineCap='round';ctx.lineWidth=4
      ctx.strokeStyle=colours[this.seat]
      ctx.beginPath()
      for(const w of [p,...this.route,goal]){
        const m=this.screen(w);ctx.lineTo(m.x,m.y)
      }
      ctx.stroke();ctx.restore()
      const pt=this.screen(goal)
      circle(pt.x,pt.y,8,colours[this.seat],'white',3)
    }
    if(!this.touched&&Math.hypot(this.pointer.x,this.pointer.y)>0){
      const here=this.screen(p)
      ctx.save();ctx.translate(here.x,here.y);ctx.rotate(Math.atan2(this.pointer.y,this.pointer.x));ctx.translate(8*this.scale,0)
      ctx.fillStyle='white';ctx.strokeStyle=edge;ctx.lineWidth=2
      ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-6,-8);ctx.lineTo(-3,0);ctx.lineTo(-6,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()
    }
  }
  private heads(f:Frame,t:number){
    for(const [i,g] of f.players.entries()){
      const h=(f.holder===i?20:14)*this.actorScale()+(f.holder===i&&f.grace>1.95?4:0)
      const a=this.screen(g,h)
      if(g.guard||g.immune>0){
        const pos=this.screen(g,5.5)
        circle(pos.x,pos.y,6.75*this.scale,g.guard?'#83faff26':'#ffffff40',g.guard?'#adffff':'white',2.5)
      }
      const txt=g.stun>0?'Ouch!':g.superTime>0?'SUPER!':g.guard?'Shield':g.boost>0?'Speed!':i===this.seat?'YOU':names[i]
      if(i===this.seat||distance(...f.players)>15)
        label(a.x,a.y-9+Math.sin(t*3)*1.5,txt,Math.min(16,Math.max(12,this.scale*2.2)),i===1?edge:'white',i===1?ice:'#d9155d')
    }
    const other=f.holder===this.seat
    const goal=other?f.players[1-this.seat]:f.crown
    const q=this.screen(goal,5)
    const x=q.x-this.cx,y=q.y-this.cy
    const k=Math.max(Math.abs(x)/(this.w*.46-18),Math.abs(y)/(this.h*.38-24))
    if(k>1){
      const tx=this.cx+x/k,ty=this.cy+y/k
      ctx.save();ctx.translate(tx,ty);ctx.rotate(Math.atan2(y,x))
      ctx.beginPath();ctx.moveTo(25,0);ctx.lineTo(11,-10);ctx.lineTo(11,10);ctx.closePath();ctx.lineWidth=3;ctx.strokeStyle=edge
      ctx.fillStyle=other?colours[1-this.seat]:gold;ctx.fill();ctx.stroke();ctx.restore()
      circle(tx,ty,16,edge,'white')
      if(other)circle(tx,ty,9,colours[1-this.seat])
      else if(img.naturalWidth)ctx.drawImage(img,tx-13,ty-13,26,26)
    }
  }
  render(t:number,ms:number,f?:Frame){
    if(!this.town||(!this.dirty&&this.preview))return
    if(this.dirty||this.w!==innerWidth||this.h!==innerHeight)this.resize()
    const dt=ms/1000
    if(f&&!this.preview){
      const g=f.players[this.seat],k=ease(ms,110)
      // Leave space between the runners for reading the next turn. Limit
      // the lead so the local player always has room to reverse direction.
      const focus=f.holder<0?f.crown:f.players[1-this.seat]
      const dx=focus.x-g.x,dy=focus.y-g.y
      const v=toScreen(dx,dy,this.north)
      if(!this.north){
        // Pull back gently during a long chase without changing orientation.
        const fit=Math.min(this.raceScale,.61*this.w/(Math.abs(v.x)||1),.46*this.h/(Math.abs(v.y)||1))
        const desired=Math.max(fit,this.raceScale*.71)
        this.scale+=(desired-this.scale)*ease(ms,desired<this.scale?265:560)
        this.frameCamera()
      }
      const lead=Math.min(.36,.215*this.w/this.scale/(Math.abs(v.x)||1),.15*this.h/this.scale/(Math.abs(v.y)||1))
      this.target.x+=(g.x+dx*lead-this.target.x)*k;this.target.y+=(g.y+dy*lead-this.target.y)*k
      if(this.renderer){
        const list=[...f.players,...f.pieces]
        for(const [i,p] of list.entries())this.place(p,i,t,ms,f)
        const c=this.units[list.length],carried=f.holder>=0
        const v=carried?this.units[f.holder].group.position:undefined
        const x=v?.x??f.crown.x,z=v?.z??this.depth(f.crown.y)
        c.group.position.set(x,(carried?13.2*this.actorScale()+(v!.y-.45):2.6)+Math.sin(t*4)*.6,z)
        c.group.scale.setScalar((carried?6.7:9.3)*this.actorScale());c.animate(t,false)
        c.shadow.visible=!carried;c.shadow.position.set(x,.39,z)
      }
    }
    const cam=this.camera
    const z=this.depth(this.target.y)
    cam.position.set(this.target.x+(this.north?0:angles[0])*1400,1400*Math.tan(TILT),z+(this.north?1:angles[1])*1400)
    cam.lookAt(this.target.x,0,z)
    ctx.clearRect(0,0,this.w,this.h)
    const center={x:this.target.x+(this.w/2-this.cx)/this.scale,y:this.target.y+(this.h/2-this.cy)/this.scale}
    const showRoutes=this.routes&&!this.editingPin
    const mapped=!!(this.north&&this.basemap?.show(center,this.scale,this.w,this.h,showRoutes,!this.preview))
    if(!mapped)this.basemap?.hide()
    surface.style.visibility=this.north&&(!mapped||this.preview)?'hidden':''
    if(this.north&&!mapped){
      plan(ctx,this.town,this.screen,this.scale,showRoutes)
      if(f&&!this.preview)drawRunners(ctx,f,this.screen,this.scale)
    }else if(this.renderer){
      if(!this.north)this.renderer.render(this.scene,cam)
      else if(!this.preview)this.renderer.clear()
      if(!this.preview){
        // Give moving figures a separate depth pass. A facade can border a
        // narrow alley without hiding the runner, crown or pursuing sweets.
        this.renderer.autoClear=false
        this.renderer.clearDepth()
        this.renderer.render(this.cast,cam)
        this.renderer.autoClear=true
      }
    }else drawFlat(ctx,this.town,this.preview?undefined:f,this.screen,this.scale)
    if(this.preview){
      this.atlas!.annotate(ctx,this.screen,this.scale,this.cx*2,this.cy*2,this.mapMode||'preview',[],mapped,
        this.editingPin?{x:this.cx,y:this.cy}:undefined)
      return
    }
    if(!f)return
    const occupied=[...f.players,...f.pieces.filter(p=>!p.hidden),f.crown].map(p=>{
      const a=this.screen(p,5)
      return {x:a.x,y:a.y,w:5*this.scale,h:8*this.scale}
    })
    this.waypoints(f,dt)
    this.sparkles!.draw(ctx,f,this.screen,this.scale,this.w,this.h)
    this.atlas!.annotate(ctx,this.screen,this.scale,this.w,this.h,'race',occupied,mapped)
    this.heads(f,t)
    this.minimap(f)
    for(const p of this.particles){
      p.life-=dt;p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=275*dt
      if(p.life>0)circle(p.x,p.y,Math.min(4,p.life*13),p.ink)
    }
    this.particles=this.particles.filter(p=>p.life>0)
  }
}


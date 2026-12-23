import type {Town,Point} from '../shared/types'
import {distance} from '../shared/roads'

type Pen=CanvasRenderingContext2D
type Project=(p:Point,h?:number)=>Point
type Box={x:number;y:number;w:number;h:number}
type Candidate={name:string;a:Point;b:Point;weight:number;width:number;length:number}
const ink='#35284f'

// Clip the arcade markings to roofs, retaining the shapes of both the
// buildings and the walkable passages underneath them.
export function coveredRoutes(ctx:Pen,town:Town,project:Project,scale:number,roofs:Path2D){
  ctx.save();ctx.clip(roofs,'evenodd')
  ctx.beginPath()
  for(const e of town.edges){
    const a=project(town.nodes[e.a]),b=project(town.nodes[e.b])
    ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
  }
  ctx.strokeStyle='#ffae65d9';ctx.lineWidth=2.4*scale;ctx.lineCap='round';ctx.stroke()
  ctx.setLineDash([scale,2.6*scale]);ctx.strokeStyle='#fffbea';ctx.lineWidth=.45*scale;ctx.stroke()
  ctx.restore()
}

// This layer is orthographic, north up and at the same horizontal and
// vertical scale. Use the very same local coordinates as the chase.
export function plan(ctx:Pen,town:Town,project:Project,scale:number){
  const o=project({x:0,y:0}),r=town.radius
  ctx.save()
  ctx.translate(o.x,o.y);ctx.scale(scale,scale)
  ctx.beginPath();ctx.roundRect(-r,-r,r*2,r*2,6)
  ctx.fillStyle='#ede8d9'
  ctx.shadowColor='#21658e70';ctx.shadowOffsetY=6;ctx.shadowBlur=22
  ctx.fill();ctx.shadowColor='transparent';ctx.clip()
  function ring(points:Point[]){
    for(const [i,p] of points.entries()){
      if(i===0)ctx.moveTo(p.x,p.y)
      else ctx.lineTo(p.x,p.y)
    }
    ctx.closePath()
  }
  for(const [regions,col] of [[town.parks,'#aedf9e'],[town.plazas||[],'#fcf6e4'],[town.water,'#78caeb']] as const){
    ctx.fillStyle=col
    for(const p of regions){ctx.beginPath();ring(p);ctx.fill()}
  }
  ctx.lineJoin='round';ctx.lineCap='round'
  function line(a:Point,b:Point,width:number,col:string){
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
    ctx.lineWidth=width;ctx.strokeStyle=col;ctx.stroke()
  }
  for(const e of town.context||[])line(e.a,e.b,e.width,'#afb9c5')
  for(const pad of [1.4,0])for(const e of town.edges){
    const road=e.kind==='road'
    line(town.nodes[e.a],town.nodes[e.b],(e.width||(road?6:2.4))+pad,pad?'#fffdf4':road?'#ffa975':'#ffc38e')
  }
  // Detail the individual sections of a roof even when several are stacked.
  const roofs=new Path2D()
  for(const [i,outer] of town.buildings.entries()){
    const info=town.buildingInfo?.[i]
    ctx.beginPath();ring(outer)
    for(const h of info?.holes||[])ring(h)
    for(const face of [outer,...(info?.holes||[])]){
      for(const [j,p] of face.entries())j?roofs.lineTo(p.x,p.y):roofs.moveTo(p.x,p.y)
      roofs.closePath()
    }
    ctx.fillStyle=(info?.height||5)>15?'#c5afaa':'#dbcac2'
    ctx.fill('evenodd')
    ctx.lineWidth=Math.min(.42,.84/scale);ctx.strokeStyle='#9d8983';ctx.stroke()
  }
  coveredRoutes(ctx,town,p=>p,1,roofs)
  ctx.restore()
}

// Prefer a long visible stretch of a named street over its first tile vertex.
// Collision checks run in screen pixels so small screens simply get fewer labels.
export class Atlas {
  private candidates:Candidate[]=[]
  constructor(private town:Town){
    const totals=new Map<string,number>()
    const add=(name:string|undefined,a:Point,b:Point,width:number)=>{
      if(!name||name.length>54)return
      const length=distance(a,b)
      this.candidates.push({name,a,b,length,width,weight:0})
      totals.set(name,length+(totals.get(name)||0))
    }
    for(const e of town.edges)add(e.name,town.nodes[e.a],town.nodes[e.b],e.width||4)
    for(const e of town.context||[])add(e.name,e.a,e.b,e.width)
    for(const c of this.candidates)c.weight=c.length+Math.min(180,totals.get(c.name)!)*.5+c.width*17
    this.candidates.sort((a,b)=>b.weight-a.weight)
  }
  annotate(ctx:Pen,project:Project,scale:number,w:number,h:number,mode:'preview'|'race'|'plan'|'model',occupied:Box[]=[]){
    const preview=mode==='preview',race=mode==='race',flat=mode==='plan'
    const used=new Set<string>()
    const small=Math.min(w,h)<510
    const top=race?132:preview?Math.min(73,h*.22):86,bottom=race?118:preview?28:75
    const origin=project({x:0,y:0}),extent=this.town.radius*scale
    const collision=(x:number,y:number,bw:number,bh:number)=>{
      if(x-bw<6||x+bw>w-6||y-bh<top||y+bh>h-bottom)return true
      if(flat&&(Math.abs(x-origin.x)+bw>extent-2||Math.abs(y-origin.y)+bh>extent-2))return true
      if(occupied.some(o=>Math.abs(o.x-x)<o.w+bw+7&&Math.abs(o.y-y)<o.h+bh+6))return true
      occupied.push({x,y,w:bw,h:bh})
      return false
    }
    ctx.save()
    const centre=origin
    if(!race)occupied.push({x:centre.x,y:centre.y-16,w:14,h:19})
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.lineJoin='round'
    if(!race){
      if(!preview)occupied.push({x:w-35,y:h-119,w:38,h:114})
      const size=small?11.5:preview?12:14
      ctx.font='900 '+size+'px Nunito, sans-serif'
      let count=0
      // Give central landmarks priority over features at the clipped edge.
      const priority=(p:Point)=>Math.hypot(p.x,p.y)/this.town.radius
      const places=(this.town.landmarks||[]).map((p,i)=>({p,rank:i+priority(p)*13}))
      for(const {p:m} of places.sort((a,b)=>a.rank-b.rank)){
        const pt=project(m),width=ctx.measureText(m.name).width+18
        if(width>Math.min(w*.67,242)||pt.x<0||pt.x>w||pt.y<top||pt.y>h-bottom)continue
        if(priority(m)>.93&&(preview||scale<3))continue
        const offset=flat?19:Math.min(72,scale*10)+14
        const y=Math.abs(pt.x-centre.x)<width/2+22&&Math.abs(pt.y-centre.y)<48?
          Math.min(centre.y-54,pt.y-offset):pt.y-offset
        const x=Math.min(w-width/2-10,Math.max(width/2+10,pt.x))
        if(collision(x,y,width/2,11))continue
        ctx.lineWidth=2.4;ctx.strokeStyle='#ffffff';ctx.fillStyle='#493886'
        ctx.beginPath();ctx.moveTo(x,y+8);ctx.lineTo(pt.x,pt.y);ctx.stroke()
        ctx.beginPath();ctx.arc(pt.x,pt.y,3,0,Math.PI*2);ctx.fill();ctx.stroke()
        ctx.beginPath();ctx.roundRect(x-width/2,y-11,width,22,9);ctx.fill();ctx.stroke()
        ctx.fillStyle='white';ctx.fillText(m.name,x,y+.7)
        used.add(m.name)
        if(++count>=(preview?(small?1:3):Math.min(13,Math.ceil(scale*2))))break
      }
    }
    const size=preview?(small?10.8:12):race?Math.min(13,Math.max(10,scale*2.4)):small?12:13.5
    ctx.font='900 '+size+'px Nunito, sans-serif'
    let count=0
    for(const c of this.candidates){
      if(used.has(c.name)||c.length<4)continue
      const a=project(c.a),b=project(c.b)
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2
      if(x<0||x>w||y<top||y>h-bottom)continue
      const width=ctx.measureText(c.name).width
      if(width>Math.min(w*.45,200)||width>Math.max(c.length*scale*2.45,50))continue
      let angle=Math.atan2(b.y-a.y,b.x-a.x)
      if(angle>Math.PI/2)angle-=Math.PI
      if(angle< -Math.PI/2)angle+=Math.PI
      const cs=Math.abs(Math.cos(angle)),sn=Math.abs(Math.sin(angle))
      if(collision(x,y,(width*cs+size*sn)/2+5,(width*sn+size*cs)/2+4))continue
      ctx.save();ctx.translate(x,y);ctx.rotate(angle)
      ctx.strokeStyle=flat?'#fffcf5':'#fff9e8';ctx.lineWidth=3.4
      ctx.strokeText(c.name,0,0)
      ctx.fillStyle=ink;ctx.fillText(c.name,0,0);ctx.restore()
      used.add(c.name)
      if(++count>=(race?(small?3:7):preview?(small?3:8):42))break
    }
    if(!race){
      const {x,y}=centre
      ctx.strokeStyle=ink;ctx.fillStyle='#fb496b';ctx.lineWidth=2.2
      ctx.beginPath();ctx.arc(x,y-20,11,Math.PI*.81,Math.PI*2.19);ctx.lineTo(x,y);ctx.closePath();ctx.fill();ctx.stroke()
      ctx.beginPath();ctx.arc(x,y-20,4,0,Math.PI*2);ctx.fillStyle='white';ctx.fill()
    }
    if(flat){
      const metres=[1,2,5,10,20,50,100,200,500].filter(m=>m*scale<=Math.min(126,w*.29)).pop()||1
      const x=23,y=h-102
      ctx.lineWidth=3
      ctx.font='900 12px Nunito, sans-serif'
      ctx.fillStyle=ink;ctx.strokeStyle='white'
      ctx.strokeText(metres+' m',x+metres*scale/2,y-13)
      ctx.fillText(metres+' m',x+metres*scale/2,y-13)
      ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x,y);ctx.lineTo(x+metres*scale,y);ctx.lineTo(x+metres*scale,y-5)
      ctx.lineWidth=5;ctx.stroke();ctx.lineWidth=2.5;ctx.strokeStyle=ink;ctx.stroke()
    }
    ctx.restore()
  }
}

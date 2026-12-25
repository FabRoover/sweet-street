import type {Town,Point} from '../shared/types'
import {deadEnds, type DeadEnd} from '../shared/dead-ends'
import {architecture,landmarkHeight} from './architecture'
import {distance} from '../shared/roads'
import {contains} from '../shared/outlines'
import {sightlines} from './sightlines'
import {pantheonPlan} from './pantheon'
import {laneWidth} from './streets'

type Pen=CanvasRenderingContext2D
type Project=(p:Point,h?:number)=>Point
function showSigns(scale:number){return scale>=3.25}
type Box={x:number;y:number;w:number;h:number}
type Candidate={name:string;a:Point;b:Point;weight:number;width:number;length:number}
const ink='#35284f'

// Prefer a long visible stretch of a named street over its first tile vertex.
// Collision checks run in screen pixels so small screens simply get fewer labels.
export class Atlas {
  private candidates:Candidate[]=[]
  private signs:DeadEnd[]
  private places
  private backdrop?:ReturnType<typeof sightlines>
  private course?:ReturnType<typeof sightlines>
  covered(p:Point,race=true){
    const mask=race?(this.course??=sightlines(this.town,true)):(this.backdrop??=sightlines(this.town,false))
    return mask(p)
  }
  constructor(private town:Town){
    this.signs=deadEnds(town)
    const temple=pantheonPlan(town)
    const marks=town.landmarks??[]
    const complexes=marks.filter(m=>m.building!=null&&m.footprint?.length)
    this.places=marks.map((p,i)=>{
      // Point to the far side of the dome, leaving the opening visible.
      if(temple&&p.building===temple.index)return {p:{...p,x:temple.x-5,y:temple.y-11},alt:44,rank:-19}
      if(p===temple?.fountain)return {p,alt:13,rank:6}
      // A viewpoint or indoor venue can sit directly over the main roof.
      // Keep its label available if the building label is off screen.
      const parent=p.building==null?complexes.find(m=>contains({
        ring:m.footprint!,holes:town.buildingInfo?.[m.building!]?.holes
      },p,0))?.name:undefined
      return {p,alt:landmarkHeight(town,p),parent,
        rank:i+Math.hypot(p.x,p.y)/town.radius*9+(parent?marks.length+12:
          p.building==null?12:architecture(town,p.building).site?-19:0)}
    }).sort((a,b)=>a.rank-b.rank)
    const totals=new Map<string,number>()
    const add=(name:string|undefined,a:Point,b:Point,width:number)=>{
      if(!name||name.length>54)return
      const length=distance(a,b)
      this.candidates.push({name,a,b,length,width,weight:0})
      totals.set(name,length+(totals.get(name)||0))
    }
    for(const e of town.edges)add(e.name,town.nodes[e.a],town.nodes[e.b],e.width||4)
    for(const c of this.candidates)c.weight=c.length+Math.min(180,totals.get(c.name)!)*.5+c.width*17
    this.candidates.sort((a,b)=>b.weight-a.weight)
  }
  private trafficSigns(ctx:Pen,project:Project,scale:number,w:number,h:number,race:boolean,occupied:Box[]){
    // The foot of each post sits on the verge, a few metres after the fork.
    // Face the player, even for a street running away from the camera.
    const size=race?Math.max(19,Math.min(29,scale*5)):Math.min(23,scale*5)
    const firstSign=occupied.length
    for(const {from,point:p,direction:d,width} of this.signs){
      if(!race&&this.covered(p,false))continue
      const a=project(p)
      const verge=laneWidth(width)*.5
      const side=project({x:p.x+d.y*verge,y:p.y-d.x*verge})
      const away=side.y<a.y?1:-1
      // Choose a side away from the junction so adjacent warnings remain distinct.
      const turn=project(this.town.nodes[from])
      const other=away*(side.x-a.x)*(a.x-turn.x)<0&&Math.abs(side.y-a.y)<scale*1.65
      const sign=other?-away:away
      let x=a.x+sign*(side.x-a.x),y=a.y+sign*(side.y-a.y)-size*.87
      if(x< -size||y< -size||x>w+size||y>h+size)continue
      // Signs draw after the players. Try the opposite verge before hiding
      // a warning behind a runner or their name, even for just one frame.
      const clashes=(px:number,py:number)=>occupied.some((o,i)=>{
        const dx=Math.abs(o.x-px),dy=o.y-py
        if(i>=firstSign)return dx<size*1.08&&Math.abs(dy)<size*1.08
        if(!race)return false
        // Include the outer stroke of the sign and its narrower post.
        return dx<o.w+size*.57&&Math.abs(dy)<o.h+size*.57||
          dx<o.w+size*.21&&dy+o.h>0&&dy-o.h<size*.96
      })
      if(clashes(x,y)){
        const sx=2*a.x-x,sy=2*(a.y-size*.87)-y
        if(!clashes(sx,sy)){x=sx;y=sy}
        else if(race)continue
      }
      const nearby=!race&&occupied.some((o,i)=>i<firstSign&&Math.abs(o.x-x)<o.w+size*.5&&Math.abs(o.y-y)<o.h+size*.5)
      ctx.save()
      if(nearby)ctx.globalAlpha=.47
      ctx.translate(x,y);ctx.scale(size/24,size/24)
      ctx.fillStyle='#2b194a4d';ctx.beginPath();ctx.ellipse(0,21,5,2,0,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='#363748';ctx.fillRect(-2,10,4,11)
      ctx.fillStyle='#d7e2ea';ctx.fillRect(-1.4,10,1.8,10)
      ctx.beginPath();ctx.roundRect(-11.5,-11.5,23,23,3.5)
      ctx.strokeStyle='#242340';ctx.lineWidth=4;ctx.stroke()
      ctx.fillStyle='#1357b8';ctx.fill()
      ctx.lineWidth=1.8;ctx.strokeStyle='white';ctx.stroke()
      ctx.fillStyle='white';ctx.fillRect(-2.25,-2,4.5,10);ctx.fillRect(-8,-8,16,7.5)
      ctx.fillStyle='#f1273c';ctx.fillRect(-6.8,-6.8,13.6,5.1)
      ctx.restore()
      occupied.push({x,y,w:size*.55,h:size*.67})
    }
  }
  annotate(ctx:Pen,project:Project,scale:number,w:number,h:number,mode:'preview'|'race'|'model',occupied:Box[]=[],pin?:Point){
    const preview=mode==='preview',race=mode==='race'
    const used=new Set<string>()
    const small=Math.min(w,h)<510
    const top=race?(h<470?101:132):preview?Math.min(73,h*.22):52,bottom=race?118:preview?28:75
    const origin=project({x:0,y:0})
    const collision=(x:number,y:number,bw:number,bh:number)=>{
      if(x-bw<6||x+bw>w-6||y-bh<top||y+bh>h-bottom)return true
      if(occupied.some(o=>Math.abs(o.x-x)<o.w+bw+7&&Math.abs(o.y-y)<o.h+bh+6))return true
      occupied.push({x,y,w:bw,h:bh})
      return false
    }
    ctx.save()
    const centre=pin||origin
    if(!race)occupied.push({x:centre.x,y:centre.y-16,w:14,h:19})
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.lineJoin='round'
    if(race||!preview&&!pin&&showSigns(scale))this.trafficSigns(ctx,project,scale,w,h,race,occupied)
    {
      if(!preview&&!race)occupied.push({x:w-35,y:h-119,w:38,h:114},{x:68,y:46,w:70,h:40})
      // Leave enough room to see a tall tower from the spire to its feet.
      for(const {p,alt} of this.places)if(alt>65){
        const peak=project(p,alt),foot=project(p),span=foot.y-peak.y
        occupied.push({x:peak.x,y:peak.y+span*.34,w:span*.21,h:span*.33},
          {x:peak.x,y:peak.y+span*.96,w:span*.64,h:span*.33})
      }
      const size=small?11.5:preview||race?12:14
      ctx.font='900 '+size+'px Nunito, sans-serif'
      let count=0
      for(const {p:m,alt,parent} of this.places){
        if(parent&&used.has(parent)||race&&m.building==null&&!alt)continue
        const pt=project(m,alt),width=ctx.measureText(m.name).width+18
        if(width>Math.min(w*.67,242)||pt.x<0||pt.x>w||pt.y<top||pt.y>h-bottom)continue
        if(preview&&m.building==null&&this.places.some(l=>l.alt>65))continue
        if(alt<65&&occupied.some(o=>Math.abs(o.x-pt.x)<o.w&&Math.abs(o.y-pt.y)<o.h&&o.w>15))continue
        const offset=race?22:27
        const y=!race&&Math.abs(pt.x-centre.x)<width/2+22&&Math.abs(pt.y-centre.y)<48?
          Math.min(centre.y-54,pt.y-offset):pt.y-offset
        const cx=Math.min(w-width/2-10,Math.max(width/2+10,pt.x))
        let x=cx
        if(collision(x,y,width/2,11)){
          if(race||!alt)continue
          const sign=pt.x<w/2?-1:1
          const fit=[.37,-.37].map(d=>cx+d*width*sign).find(px=>!collision(px,y,width/2,11))
          if(fit===undefined)continue
          x=fit
        }
        ctx.lineWidth=2.4;ctx.strokeStyle='#ffffff';ctx.fillStyle='#493886'
        ctx.beginPath();ctx.moveTo(Math.min(x+width/2-10,Math.max(x-width/2+10,pt.x)),y+8);ctx.lineTo(pt.x,pt.y);ctx.stroke()
        ctx.beginPath();ctx.arc(pt.x,pt.y,3,0,Math.PI*2);ctx.fill();ctx.stroke()
        ctx.beginPath();ctx.roundRect(x-width/2,y-11,width,22,9);ctx.fill();ctx.stroke()
        ctx.fillStyle='white';ctx.fillText(m.name,x,y+.7)
        used.add(m.name)
        if(++count>=(race?(small?1:3):preview?(small?2:4):Math.min(11,Math.ceil(scale*2)+1)))break
      }
    }
    const size=preview?(small?10.8:12):race?Math.min(13,Math.max(10,scale*2.4)):small?12:13.5
    ctx.font='900 '+size+'px Nunito, sans-serif'
    let count=0
    for(const c of this.candidates){
      if(used.has(c.name)||c.length<4)continue
      const a=project(c.a),b=project(c.b)
      if(this.covered({x:(c.a.x+c.b.x)/2,y:(c.a.y+c.b.y)/2},race))continue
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
      ctx.strokeStyle='#fff9e8';ctx.lineWidth=3.4
      ctx.strokeText(c.name,0,0)
      ctx.fillStyle=ink;ctx.fillText(c.name,0,0);ctx.restore()
      used.add(c.name)
      if(++count>=(race?(small?3:7):preview?(small?3:8):42))break
    }
    if(!race&&!pin&&this.places.some(({p,alt})=>alt>0&&(Math.hypot(p.x,p.y)<10||
        p.footprint?.length&&p.building!=null&&contains({
          ring:p.footprint,holes:this.town.buildingInfo?.[p.building]?.holes
        },{x:0,y:0},0)))){
      // A full pin hides the roof when the pin lies inside the landmark.
      ctx.beginPath();ctx.arc(centre.x,centre.y,4,0,2*Math.PI)
      ctx.fillStyle='#ec345b';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke()
    }else if(!race){
      const {x,y}=centre
      ctx.strokeStyle=ink;ctx.fillStyle='#fb496b';ctx.lineWidth=2.2
      ctx.beginPath();ctx.arc(x,y-20,11,Math.PI*.81,Math.PI*2.19);ctx.lineTo(x,y);ctx.closePath();ctx.fill();ctx.stroke()
      ctx.beginPath();ctx.arc(x,y-20,4,0,Math.PI*2);ctx.fillStyle='white';ctx.fill()
    }
    ctx.restore()
  }
}

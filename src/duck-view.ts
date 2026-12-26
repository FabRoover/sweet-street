import {ANGLE,type Duckling,type Flock,type Frame,type Seat} from '../shared/play'
import {distance,sameRoad,type Roads,type Track} from '../shared/roads'
import type {Point} from '../shared/types'
import type {Box} from './landing'
import {defenceBadge} from './feedback'
import {seatColors} from '../shared/look'
import {duckSize} from './duck-flock'
import type {ActorWindow} from './actor-windows'

type Project=(p:Point,h?:number)=>Point
type Brush=CanvasRenderingContext2D
const edge='#261749',white='#fffef3',gold='#ffdf22',aqua='#39eaf7'
const tau=2*Math.PI
const icons=new Map<string,HTMLImageElement>()
function icon(name:string){
  let img=icons.get(name)
  if(!img){
    img=new Image()
    img.src='./icons/'+name+'.svg'
    icons.set(name,img)
  }
  return img
}
function dot(c:Brush,x:number,y:number,r:number,ink:string,outline?:string,width=1){
  c.beginPath();c.arc(x,y,r,0,tau)
  c.fillStyle=ink;c.fill()
  if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke()}
}
function sparkle(c:Brush,x:number,y:number,r:number){
  c.beginPath();c.moveTo(x,y-r)
  c.quadraticCurveTo(x+r*.13,y-r*.12,x+r,y)
  c.quadraticCurveTo(x+r*.13,y+r*.12,x,y+r)
  c.quadraticCurveTo(x-r*.13,y+r*.12,x-r,y)
  c.quadraticCurveTo(x-r*.13,y-r*.12,x,y-r)
  c.fillStyle='#fffdf0';c.fill()
  c.strokeStyle='#f78b00';c.lineWidth=1.3;c.stroke()
}
export function flockWindows(f:Flock,project:Project,scale:number,zoom:number,w:number,h:number){
  const actors:ActorWindow[]=[]
  const add=(at:Point,radius:number,lift:number)=>{
    const p=project(at)
    const x=p.x,y=p.y-lift
    if(x+radius<0||x-radius>w||y+radius<0||y-radius>h)return
    actors.push({x,y,at,radius,lift})
  }
  for(const p of f.pools)add(p,scale*12.3,scale*1.4)
  const duck=(d:Duckling,loose:boolean)=>{
    const s=duckSize(loose,!!d.gold,zoom)*scale
    add(d,s*1.04,s*.48)
  }
  for(const line of f.lines)for(const d of line)duck(d,false)
  for(const d of f.loose)duck(d,true)
  return actors
}
// In the canvas fallback, actors are layered behind the cutouts, in front
// of the ground. Paint the closest ducks first under destination-over.
export function flatFlock(c:Brush,f:Flock,project:Project,s:number,zoom:number,t:number){
  const cast:{owner?:number;duck:Duckling;at:Point}[]=[]
  for(const [i,line] of f.lines.entries())for(const d of line)cast.push({owner:i,duck:d,at:project(d)})
  for(const d of f.loose)cast.push({duck:d,at:project(d)})
  for(const {duck:d,owner,at} of cast.sort((a,b)=>b.at.y-a.at.y)){
    const size=duckSize(owner===undefined,!!d.gold,zoom)*s
    const img=icon(d.gold?'gold-duck':'duck')
    const wave=t?Math.sin(t*12+d.id):0
    if(img.naturalWidth){
      c.save()
      c.translate(at.x,at.y-size*(.53+.08*Math.abs(wave)))
      c.rotate(.086*wave)
      if(!d.gold&&Math.sin(d.facing-ANGLE)>0)c.scale(-1,1)
      c.drawImage(img,-size*.68,-size*.68,size*1.36,size*1.36)
      c.restore()
    }else dot(c,at.x,at.y-size*.48,size*.54,gold,edge,1.4)
    c.beginPath();c.ellipse(at.x,at.y,size*.56,size*.33,0,0,tau)
    if(owner!==undefined){
      c.strokeStyle=seatColors[owner];c.lineWidth=3;c.stroke()
      c.strokeStyle=edge;c.lineWidth=5;c.stroke()
    }
    c.fillStyle='#471a4766';c.fill()
  }
  for(const p of f.pools){
    const {x,y}=project(p,1),img=icon('pool')
    if(img.naturalWidth)c.drawImage(img,x-s*8.6,y-s*6.7,s*17.2,s*12.7)
    else dot(c,x,y,s*7,aqua,white,3)
  }
}
export function miniFlock(c:Brush,f:Flock,local:Project,seat:Seat){
  for(const d of f.loose){
    const p=local(d)
    if(d.gold){dot(c,p.x,p.y,4.5,gold,edge,1);sparkle(c,p.x,p.y,4.5)}
    else dot(c,p.x,p.y,1.8,'#ffe958',edge,.8)
  }
  for(const [i,line] of f.lines.entries()){
    for(const d of line){
      const p=local(d)
      dot(c,p.x,p.y,1.8,seatColors[i])
    }
  }
  for(const [i,pool] of f.pools.entries()){
    const p=local(pool)
    const bonus=f.poolBonus?.[seat]?.[i]
    dot(c,p.x,p.y,bonus?6:5.25,aqua,edge,2)
    dot(c,p.x,p.y,bonus?4.8:4,bonus?gold:'#1590c9',bonus?aqua:white,1.8)
    if(bonus){
      c.beginPath();c.moveTo(p.x-2.3,p.y);c.lineTo(p.x+2.3,p.y)
      c.moveTo(p.x,p.y-2.3);c.lineTo(p.x,p.y+2.3)
      c.lineWidth=1.8;c.strokeStyle=edge;c.stroke()
    }
  }
}

type Pool={p:Track; distances:Float64Array;index:number}
type Marker=Box & {goal:Point}
export class DuckGuide {
  private poses=new Map<number,{at:Duckling;owner:number}>()
  private drawnAt=-Infinity
  private pools:Pool[]=[]
  private marker?:Marker
  private badges:Marker[]=[]
  private best?:Pool
  private checked=-Infinity
  private score:{at:Point;start:number;pts:number;bonus?:boolean}[]=[]
  private ripples:{at:Point;start:number;ink:string;shield:boolean}[]=[]
  private last=0
  constructor(private roads:Roads){}
  // Room snapshots arrive at 20 Hz. Follow each bird by ID, not by its
  // place in the queue, and use one display pose for the model, cutout,
  // shield and minimap. Leave the race frame and replay samples untouched.
  frame(f:Frame,ms:number):Frame{
    const flock=f.flock
    if(!flock||f.time<this.drawnAt||f.time-this.drawnAt>.3)this.poses.clear()
    this.drawnAt=f.time
    if(!flock)return f
    const move=1-Math.exp(-ms/46),turn=1-Math.exp(-ms/84)
    const pose=(d:Duckling,owner:number)=>{
      const prev=this.poses.get(d.id)
      const at={...d}
      // Delivery, a change of owner, or a new gathering spot can put
      // the same duck on a different street in a single tick.
      if(prev?.owner===owner&&distance(prev.at,d)<=(owner<0?6:20)){
        const p=prev.at,a=d.facing-p.facing
        at.x=p.x+(d.x-p.x)*move
        at.y=p.y+(d.y-p.y)*move
        at.facing=p.facing+Math.atan2(Math.sin(a),Math.cos(a))*turn
      }
      this.poses.set(d.id,{at,owner})
      return at
    }
    return {...f,flock:{...flock,loose:flock.loose.map(d=>pose(d,-1)),
      lines:flock.lines.map((line,i)=>line.map(d=>pose(d,i)))}}
  }
  private visibleDuck(d:Duckling){
    const pose=this.poses.get(d.id)
    return pose?.owner===-1?pose.at:d
  }
  private nearest(f:Flock,p:Point,time:number,seat:Seat){
    // The nearest pool is measured by street length. A pool just over a
    // river might take much longer to reach than one a block down the road.
    if(!this.pools.length){
      this.pools=f.pools.map((at,index)=>{
        const q=this.roads.nearest(at)
        return {p:q,distances:this.roads.distances(q),index}
      })
    }
    if(this.best&&time>=this.checked&&time-this.checked<.23)return this.best
    this.checked=time
    const here=this.roads.nearest(p)
    let best=Infinity,pick:Pool|undefined
    for(const pool of this.pools){
      const length=sameRoad(here,pool.p)?distance(here,pool.p):Math.min(
        distance(here,this.roads.nodes[here.a])+pool.distances[here.a],
        distance(here,this.roads.nodes[here.b])+pool.distances[here.b])
      // A small margin avoids an unstable arrow at equidistant junctions.
      const bonus=f.poolBonus?.[seat]?.[pool.index]
      const cost=length-(this.best===pool?4:0)-(bonus?Math.min(length*.27,24):0)
      if(cost<best){best=cost;pick=pool}
    }
    this.best=pick
    return pick
  }
  tap(tap:Point,flock:Flock,project:Project,mini:boolean,s:number){
    const b=this.marker
    if(b&&!mini&&Math.abs(tap.x-b.x)<=b.w+6&&Math.abs(tap.y-b.y)<=b.h+8)return b.goal
    if(!mini)for(const badge of this.badges){
      if(Math.abs(tap.x-badge.x)<=22&&Math.abs(tap.y-badge.y)<=22)return badge.goal
    }
    let goal:Point|undefined,closest=Infinity
    for(const q of flock.pools){
      const d=distance(project(q,1),tap)
      if(d<= (mini?10:Math.max(24,s*8))&&d<closest){closest=d;goal=q}
    }
    if(mini){
      for(const d of flock.loose){
        if(!d.gold)continue
        const gap=distance(tap,project(this.visibleDuck(d)))
        if(gap<=8&&gap<closest){closest=gap;goal=d}
      }
      return goal
    }
    if(goal)return goal
    for(const q of flock.loose){
      const d=distance(project(this.visibleDuck(q),3),tap)
      if(d<=Math.max(17,s*4.4)&&d<closest){closest=d;goal=q}
    }
    return goal
  }

  point(c:Brush,f:Frame,seat:Seat,project:Project,occupied:Box[],w:number,h:number,scale:number){
    this.marker=undefined
    this.badges=[]
    const flock=f.flock
    if(!flock)return
    const best=flock.lines[seat]?.length?this.nearest(flock,f.players[seat],f.time,seat):undefined
    // A bonus belongs to the local player. Keep a small tappable price
    // tag beside every visible eligible pool except the one with an arrow.
    for(const [i,goal] of flock.pools.entries()){
      if(!flock.poolBonus?.[seat]?.[i]||i===best?.index)continue
      const p=project(goal,1),gap=Math.max(27,scale*6)
      if(p.x<0||p.y<0||p.x>w||p.y>h)continue
      const at=[{x:p.x,y:p.y-gap},{x:p.x,y:p.y+gap},{x:p.x+gap+11,y:p.y},{x:p.x-gap-11,y:p.y}]
        .find(q=>q.x>22&&q.x<w-22&&q.y>22&&q.y<h-22&&
          !occupied.some(b=>Math.abs(q.x-b.x)<22+b.w&&Math.abs(q.y-b.y)<20+b.h))
      if(!at)continue
      const tag={...at,w:20,h:17,goal}
      this.badges.push(tag);occupied.push(tag)
      c.save();c.translate(at.x,at.y)
      c.beginPath();c.roundRect(-17,-12,34,24,12);c.lineWidth=2.5;c.strokeStyle=edge
      c.fillStyle=gold;c.fill();c.stroke()
      c.fillStyle=edge;c.font='17px "Lilita One",sans-serif'
      c.textAlign='center';c.textBaseline='middle';c.fillText('+2',0,1)
      c.restore()
    }
    if(!best)return
    const pool=best.p,bonus=flock.poolBonus?.[seat]?.[best.index]
    const at=project(pool,1),me=project(f.players[seat])
    const dx=at.x-me.x,dy=at.y-me.y
    const clear=(x:number,y:number)=>x>50&&x<w-50&&y>33&&y<h-33&&!(x<w*.42&&y>h*.65)&&
      !occupied.some(b=>Math.abs(b.x-x)<b.w+45&&Math.abs(b.y-y)<b.h+26)
    let x=at.x,y=at.y
    // When the pool is visible, keep the button beside the rim. Otherwise
    // follow the sightline back to the nearest clear spot beside the HUD.
    const reach=Math.max(42,scale*9)
    const candidates:Point[]=[]
    if(x>=0&&x<=w&&y>=0&&y<=h){
      candidates.push({x,y:y-reach-12},{x,y:y+reach+12},{x:x+reach+45,y},{x:x-reach-45,y})
    }
    const k=Math.min(1,dx>0?(w-52-me.x)/dx:(me.x-52)/(-dx||1),
      dy>0?(h-34-me.y)/dy:(me.y-34)/(-dy||1))
    for(let a=k;a>0;a-=13/(Math.hypot(dx,dy)||1)){
      const px=me.x+a*dx,py=me.y+a*dy
      if(Math.hypot(px-me.x,py-me.y)<71)break
      candidates.push({x:px,y:py})
    }
    // On a short landscape phone the scores and minimap can take up a
    // whole quadrant. Check the rest of the viewport for a clear spot.
    let spot=candidates.find(p=>clear(p.x,p.y))
    if(!spot){
      let cost=Infinity
      for(let x=52;x<=w-52;x+=19)for(let y=34;y<=h-34;y+=19){
        const d=distance(at,{x,y})
        if(d<cost&&clear(x,y)){cost=d;spot={x,y}}
      }
    }
    if(!spot)return
    x=spot.x;y=spot.y
    this.marker={x,y,w:39,h:19,goal:pool}
    occupied.push(this.marker)
    c.save();c.translate(x,y)
    c.strokeStyle=edge;c.lineWidth=3.6;c.fillStyle=aqua;c.lineJoin='round'
    const a=Math.atan2(at.y-y,at.x-x)
    c.save();c.translate(21*Math.cos(a),0);c.rotate(a)
    c.beginPath();c.moveTo(12,-11);c.lineTo(33,0);c.lineTo(12,11);c.closePath();c.stroke();c.fill()
    c.restore()
    c.beginPath();c.roundRect(-39,-17,78,34,17);c.stroke();c.fill()
    const img=icon('pool')
    if(bonus){
      dot(c,22,0,14,gold,edge,1.5)
      c.fillStyle=edge;c.textAlign='center';c.textBaseline='middle';c.font='17px "Lilita One",sans-serif'
      c.fillText('Pool',-14,1)
    }else if(img.naturalWidth)c.drawImage(img,-35,-12,26,24)
    c.font='17px "Lilita One",sans-serif';c.fillStyle=edge
    c.textAlign='center';c.textBaseline='middle';c.fillText(bonus?'+2':'Pool',bonus?22:12,1)
    c.restore()
  }

  effects(c:Brush,f:Frame,project:Project,scale:number,zoom:number,flat:boolean,still:boolean){
    if(!f.flock)return
    c.save()
    const t=still?0:f.time
    const decorate=(d:Duckling,owner?:number)=>{
      const g=owner===undefined?undefined:f.players[owner]
      if(!d.gold&&!g?.guard)return
      const size=duckSize(!g,!!d.gold,zoom)*scale
      const at=project(d)
      const x=at.x,y=at.y-size*.51
      if(g?.guard){
        c.save()
        c.globalAlpha=Math.min(.82,.23+.17*g.shield)
        c.lineWidth=2.8;c.strokeStyle='#299bff'
        c.beginPath();c.arc(x,y,size*.67,0,tau);c.stroke()
        c.beginPath();c.arc(x,y,size*.67,0,tau)
        c.strokeStyle='#bdffff';c.lineWidth=1.35;c.stroke()
        c.restore()
      }
      if(d.gold){
        sparkle(c,x-size*.59,y-size*.39,6+1.4*Math.sin(t*5))
        if(!flat){
          const badge=Math.max(8,size*.29)
          dot(c,x+size*.52,y-size*.48,badge,edge,gold,1.8)
          c.textAlign='center';c.textBaseline='middle'
          c.font=(badge*1.64)+'px "Lilita One",sans-serif'
          c.fillStyle=gold;c.fillText('5',x+size*.52,y-size*.48+1)
        }
      }
    }
    for(const d of f.flock.loose)decorate(d)
    for(const [i,line] of f.flock.lines.entries())for(const d of line)decorate(d,i)
    for(const e of f.events){
      if(e.id<=this.last)continue
      this.last=e.id
      const at=e.at??f.players[e.who]
      if(e.what==='deliver')this.score.push({at,start:f.time,pts:e.points??e.count??1,bonus:e.poolBonus})
      else if(!still&&['protect','snatch','scatter','follow'].includes(e.what)){
        const shield=e.what==='protect'
        const ink=shield?aqua:e.what==='scatter'?'#ff6426':e.gold?gold:seatColors[e.who]
        this.ripples.push({at,start:f.time,ink,shield})
      }
    }
    this.ripples=this.ripples.filter(a=>f.time-a.start<.5)
    for(const ripple of this.ripples){
      const {x,y}=project(ripple.at,3)
      const k=(f.time-ripple.start)*2
      c.save()
      c.globalAlpha=1-k*k
      for(let j=0;j<8;j++){
        const a=tau*j/8,d=scale*(4+6*k)
        const dx=x+Math.cos(a)*d,dy=y+Math.sin(a)*d*.74
        if(j%2)dot(c,dx,dy,2.6,ripple.ink,white,1.2)
        else sparkle(c,dx,dy,4)
      }
      if(ripple.shield)defenceBadge(c,x,y-20-20*k,23,0)
      c.restore()
    }
    this.score=this.score.filter(a=>f.time-a.start<.9)
    for(const reward of this.score){
      const {x,y}=project(reward.at,3)
      const k=(f.time-reward.start)/.9
      c.save()
      c.globalAlpha=Math.min(1,4-4*k)
      if(!still)for(let j=0;j<16;j++){
        const a=j*2.4
        dot(c,x+(12+32*k)*Math.cos(a),y+11*Math.sin(a)-Math.sin(k*Math.PI)*((j%4)*9+14),
          (1-k)*3.5,[aqua,white,'#008dff'][j%3])
      }
      c.fillStyle=gold;c.strokeStyle=edge;c.lineWidth=5;c.lineJoin='round'
      c.font='25px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
      // Leave the runner's face and name visible as the line splashes in.
      const by=y+scale*7+25-(still?0:13*k)
      c.strokeText('+'+reward.pts,x,by);c.fillText('+'+reward.pts,x,by)
      if(reward.bonus){
        c.font='15px "Lilita One",sans-serif';c.fillStyle=white
        c.strokeText('New pool!',x,by+21);c.fillText('New pool!',x,by+21)
      }
      c.restore()
    }
    c.restore()
  }
}

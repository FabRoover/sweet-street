import {ANGLE,type Duckling,type Flock,type Frame,type Notice,type Seat} from '../shared/play'
import {distance,sameRoad,type Roads,type Track} from '../shared/roads'
import type {Point} from '../shared/types'
import type {Box} from './landing'
import {defenceBadge} from './feedback'
import {seatColors} from '../shared/look'
import {berryIcon,duckSize} from './duck-flock'
import {escapeTime} from './berry-cues'
import type {ActorWindow} from './actor-windows'

type Project=(p:Point,h?:number)=>Point
type Brush=CanvasRenderingContext2D
const edge='#261749',white='#fffef3',gold='#ffdf22',aqua='#39eaf7'
const tau=2*Math.PI
const danger='#e1214d',ready='#07834f'
type Loss={at:Point;start:number;from:Seat;to:Seat|-1;count:number;ids:number[];cutLine?:boolean}

export function berryCall(e:Notice,seat:Seat,names:readonly string[]){
  const n=e.count??1,berries=n+(n===1?' berry':' berries')
  if(e.who!==seat&&e.target!==seat)return ''
  if(e.what==='snatch'&&e.target!==undefined)return e.who===seat?
    'Your Dash stole '+berries+' from '+names[e.target]+'!':
    names[e.who]+' dashed through your line and stole '+berries+'!'
  if(e.what==='scatter')return (e.cutLine?'A sweet cut your line! ':'A sweet hit you! ')+berries+' scattered. Catch on green!'
  if(e.what==='protect')return e.target===seat?'Their shield blocked your Dash!':
    e.target===undefined?'Shield blocked a sweet!':'Shield stopped '+names[e.target]+' from stealing!'
  return ''
}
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
  for(const p of f.pools)add(p,scale*13.5,scale*5)
  const duck=(d:Duckling,loose:boolean)=>{
    const s=duckSize(loose,!!d.gold,zoom)*scale
    add(d,s*1.04,s*.48)
  }
  for(const line of f.lines)for(const d of line)duck(d,false)
  for(const d of f.loose)duck(d,true)
  return actors
}
// In the canvas fallback, actors are layered behind the cutouts, in front
// of the ground. Paint the closest berries first under destination-over.
export function flatFlock(c:Brush,f:Flock,project:Project,s:number,zoom:number,t:number){
  const cast:{owner?:number;duck:Duckling;at:Point}[]=[]
  for(const [i,line] of f.lines.entries())for(const d of line)cast.push({owner:i,duck:d,at:project(d)})
  for(const d of f.loose)cast.push({duck:d,at:project(d)})
  for(const {duck:d,owner,at} of cast.sort((a,b)=>b.at.y-a.at.y)){
    const size=duckSize(owner===undefined,!!d.gold,zoom)*s
    const img=icon(berryIcon(d))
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
    const {x,y}=project(p,1),img=icon('smoothie')
    if(img.naturalWidth)c.drawImage(img,x-s*7.5,y-s*14.4,s*15,s*15)
    c.beginPath();c.ellipse(x,y,s*7.7,s*5.2,0,0,tau)
    c.strokeStyle=white;c.lineWidth=s*.46;c.stroke()
    c.strokeStyle=edge;c.lineWidth=s*.86;c.stroke()
    c.fillStyle='#79ffeb';c.fill()
  }
}
export function miniFlock(c:Brush,f:Flock,local:Project,seat:Seat){
  for(const d of f.loose){
    const p=local(d)
    if(d.gold){dot(c,p.x,p.y,4.5,gold,edge,1);sparkle(c,p.x,p.y,4.5)}
    else dot(c,p.x,p.y,2.1,'#ff71ad',edge,.8)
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
  private losses:Loss[]=[]
  private last=0
  constructor(private roads:Roads,private displayed?:(i:Seat)=>Point|undefined){}
  // Room snapshots arrive at 20 Hz. Follow each berry by ID, not by its
  // place in the queue, and use one display pose for the model, cutout,
  // shield and minimap. Leave the race frame and replay samples untouched.
  frame(f:Frame,ms:number):Frame{
    const flock=f.flock
    if(!flock||f.time<this.drawnAt){
      this.poses.clear();this.last=0;this.losses=[];this.score=[];this.ripples=[]
    }
    const smooth=f.time-this.drawnAt<=.3
    this.drawnAt=f.time
    if(!flock)return f
    // Match an actual cut or hit to the berries that changed hands on that
    // update. A blender also empties a line, but never counts as a loss.
    const changes:Loss[]=[]
    for(const e of f.events??[]){
      if(e.id<=this.last)continue
      this.last=e.id
      const at=e.at??f.players[e.who],start=e.when??f.time
      if(e.what==='deliver')this.score.push({at,start,pts:e.points??e.count??1,bonus:e.poolBonus})
      else if(e.what==='scatter'||e.what==='snatch'&&e.target!==undefined){
        changes.push({at,start,from:e.target??e.who,to:e.what==='scatter'?-1:e.who,count:e.count??1,ids:[],cutLine:e.cutLine})
      }else if(e.what==='protect'||e.what==='follow'){
        const shield=e.what==='protect'
        this.ripples.push({at,start,ink:shield?aqua:e.gold?gold:seatColors[e.who],shield})
      }
    }
    this.losses=this.losses.filter(a=>f.time-a.start<(a.to<0?escapeTime+1.6:1.5))
    const move=1-Math.exp(-ms/46),turn=1-Math.exp(-ms/84)
    const pose=(d:Duckling,owner:number)=>{
      const prev=this.poses.get(d.id)
      if(prev&&prev.owner!==owner){
        // Stop highlighting immediately on pickup, delivery or another theft.
        for(const a of this.losses)a.ids=a.ids.filter(id=>id!==d.id)
        changes.find(a=>a.from===prev.owner&&a.to===owner)?.ids.push(d.id)
      }
      const at={...d}
      // Delivery, a change of owner, or a new gathering spot can put
      // the same berry on a different street in a single tick.
      if(smooth&&prev?.owner===owner&&distance(prev.at,d)<=(owner<0?6:20)){
        const p=prev.at,a=d.facing-p.facing
        at.x=p.x+(d.x-p.x)*move
        at.y=p.y+(d.y-p.y)*move
        at.facing=p.facing+Math.atan2(Math.sin(a),Math.cos(a))*turn
      }
      this.poses.set(d.id,{at,owner})
      return at
    }
    const loose=flock.loose.map(d=>pose(d,-1)),lines=flock.lines.map((line,i)=>line.map(d=>pose(d,i)))
    this.losses.unshift(...changes)
    return {...f,flock:{...flock,loose,lines}}
  }
  private visibleDuck(d:Duckling){
    const pose=this.poses.get(d.id)
    return pose?.owner===-1?pose.at:d
  }
  private nearest(f:Flock,p:Point,time:number,seat:Seat){
    // The nearest blender is measured by street length. A blender just over a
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
      // The blender jug and lid sit well above the delivery pad. Tapping
      // either goes to the same street, including in the flat renderer.
      const at=project(q,1),pad=distance(at,tap)
      const d=mini?pad:Math.min(pad,Math.hypot(at.x-tap.x,at.y-8*s-tap.y))
      if(d<=(mini?10:Math.max(24,s*8))&&d<closest){closest=d;goal=q}
    }
    if(mini){
      for(const d of flock.loose){
        if(!d.gold)continue
        const gap=distance(tap,project(this.visibleDuck(d)))
        if(gap<=8&&gap<closest){closest=gap;goal=d}
      }
      return goal
    }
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
    // One golden berry counts as one stolen berry, even though it scores five.
    const loss=this.losses.find(a=>a.from===seat||a.to===seat)
    if(loss&&f.time-loss.start<1.5){
      const won=loss.to===seat,me=project(this.displayed?.(seat)??f.players[seat])
      const x=Math.min(w-35,Math.max(35,me.x))
      const size=Math.max(scale,5.4),side=6*size+38
      const spots=[{x:x-side,y:me.y+13},{x:x+side,y:me.y+13},{x,y:me.y+4*size+25}]
      const spot=spots.find(p=>p.x>=33&&p.x<=w-33&&p.y<h-18&&p.y>18&&
        !occupied.some(b=>Math.abs(p.x-b.x)<b.w+32&&Math.abs(p.y-b.y)<b.h+17))
      if(spot){
        occupied.push({...spot,w:32,h:17})
        c.save();c.translate(spot.x,spot.y)
        c.beginPath();c.roundRect(-30,-14,60,28,14)
        c.strokeStyle=edge;c.lineWidth=3;c.stroke()
        c.fillStyle=won?ready:danger;c.fill()
        const img=icon('berry-buddy')
        if(img.naturalWidth)c.drawImage(img,3,-11,22,22)
        c.fillStyle=white;c.font='19px "Lilita One",sans-serif'
        c.textAlign='center';c.textBaseline='middle'
        c.fillText((won?'+':'−')+loss.count,img.naturalWidth?-11:0,1,30)
        c.restore()
      }
    }
    const best=flock.lines[seat]?.length?this.nearest(flock,f.players[seat],f.time,seat):undefined
    // A bonus belongs to the local player. Keep a small tappable price
    // tag beside every visible eligible blender except the one with an arrow.
    for(const [i,goal] of flock.pools.entries()){
      if(!flock.poolBonus?.[seat]?.[i]||i===best?.index)continue
      const p=project(goal,1),gap=Math.max(28,scale*7)
      if(p.x<0||p.y<0||p.x>w||p.y>h)continue
      // Leave the top of the blender clear of the bonus tag.
      const at=[{x:p.x,y:p.y-15*scale-15},{x:p.x,y:p.y+gap+9},{x:p.x+gap+16,y:p.y},{x:p.x-gap-16,y:p.y}]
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
    const clear=(x:number,y:number)=>x>58&&x<w-58&&y>33&&y<h-33&&!(x<w*.42&&y>h*.65)&&
      !occupied.some(b=>Math.abs(b.x-x)<b.w+53&&Math.abs(b.y-y)<b.h+26)
    let x=at.x,y=at.y
    // When the blender is visible, keep the button beside the rim. Otherwise
    // follow the sightline back to the nearest clear spot beside the HUD.
    const reach=Math.max(42,scale*9)
    const candidates:Point[]=[]
    if(x>=0&&x<=w&&y>=0&&y<=h){
      candidates.push({x,y:y-15*scale-30},{x,y:y+reach+12},{x:x+reach+53,y},{x:x-reach-53,y})
    }
    const k=Math.min(1,dx>0?(w-60-me.x)/dx:(me.x-60)/(-dx||1),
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
      for(let x=60;x<=w-60;x+=19)for(let y=34;y<=h-34;y+=19){
        const d=distance(at,{x,y})
        if(d<cost&&clear(x,y)){cost=d;spot={x,y}}
      }
    }
    if(!spot)return
    x=spot.x;y=spot.y
    this.marker={x,y,w:47,h:19,goal:pool}
    occupied.push(this.marker)
    c.save();c.translate(x,y)
    c.strokeStyle=edge;c.lineWidth=3.6;c.fillStyle=aqua;c.lineJoin='round'
    const a=Math.atan2(at.y-y,at.x-x)
    c.save();c.translate(29*Math.cos(a),0);c.rotate(a)
    c.beginPath();c.moveTo(12,-11);c.lineTo(33,0);c.lineTo(12,11);c.closePath();c.stroke();c.fill()
    c.restore()
    c.beginPath();c.roundRect(-47,-17,94,34,17);c.stroke();c.fill()
    const img=icon('smoothie')
    c.font='17px "Lilita One",sans-serif';c.fillStyle=edge
    c.textAlign='center';c.textBaseline='middle'
    if(bonus){
      dot(c,29,0,14,gold,edge,1.5)
      c.fillStyle=edge;c.fillText('+2',29,1,24)
    }else if(img.naturalWidth)c.drawImage(img,-42,-14,28,28)
    c.fillText('Blender',bonus?-14:14,1,55)
    c.restore()
  }

  private separation(c:Brush,f:Frame,project:Project,scale:number,zoom:number,still:boolean,occupied:Box[]){
    for(const {at,to,start,ids,cutLine} of this.losses){
      const age=f.time-start
      c.save()
      c.lineCap='round';c.lineJoin='round'
      if(cutLine&&age<.8){
        // Show the cut on the street, even after the sweet moves on.
        const p=project(at,2),r=still?14:12+7*Math.sin(age/.8*Math.PI)
        occupied.push({...p,w:r,h:r})
        c.beginPath()
        for(let i=0;i<16;i++){
          const a=i*tau/16,d=i%2?r*.72:r
          c.lineTo(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d)
        }
        c.closePath();c.fillStyle=danger;c.fill();c.strokeStyle=white;c.lineWidth=2;c.stroke()
        c.beginPath();c.moveTo(p.x+3,p.y-7);c.lineTo(p.x-3,p.y+1)
        c.lineTo(p.x+3,p.y-1);c.lineTo(p.x-3,p.y+7);c.lineWidth=3;c.stroke()
      }
      if(to!==-1){
        // Keep the exact break in the line on the street. The moving
        // arrow leads to the runner who now owns the highlighted berries.
        const p=project(at,2),q=project(this.displayed?.(to)??f.players[to],2)
        const length=distance(p,q)
        if(length>48){
          c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(q.y-p.y,q.x-p.x))
          const end=length-26
          c.beginPath();c.moveTo(0,0);c.lineTo(end,0)
          c.strokeStyle=edge;c.lineWidth=6;c.stroke()
          c.setLineDash([6,7]);c.lineDashOffset=still?0:-age*42
          c.strokeStyle=seatColors[to];c.lineWidth=4;c.stroke()
          c.setLineDash([])
          c.beginPath();c.moveTo(end-5,-7);c.lineTo(end+8,0);c.lineTo(end-5,7);c.closePath()
          c.fillStyle=seatColors[to];c.fill();c.strokeStyle=edge;c.lineWidth=2;c.stroke()
          c.restore()
        }
        occupied.push({...p,w:14,h:14})
        dot(c,p.x,p.y,10,danger,edge,2)
        c.beginPath()
        for(const side of [-1,1]){c.moveTo(p.x-4,p.y+4*side);c.lineTo(p.x+4,p.y-4*side)}
        c.strokeStyle=white;c.lineWidth=3;c.stroke()
      }
      for(const id of ids){
        const pose=this.poses.get(id)
        if(!pose||pose.owner!==to)continue
        const {x,y}=project(pose.at)
        const size=duckSize(to===-1,!!pose.at.gold,zoom)*scale
        const free=age>=escapeTime,ink=to===-1?(free?ready:danger):seatColors[to]
        c.beginPath();c.ellipse(x,y,size*.68,size*.37,0,0,tau)
        c.strokeStyle=white;c.lineWidth=5;c.stroke()
        c.strokeStyle=ink;c.lineWidth=3;c.stroke()
        if(to!==-1)continue
        // A symbol as well as colour distinguishes escaping from catchable.
        const top=y-size*1.22-5
        // A nearby blender sign or nameplate can otherwise hide the moment
        // the berry becomes catchable, especially at a crowded junction.
        occupied.push({x,y:top,w:12,h:12})
        dot(c,x,top,9,ink,white,2)
        c.strokeStyle=white;c.lineWidth=2.5;c.beginPath()
        if(free){
          c.moveTo(x-4,top);c.lineTo(x-1,top+3);c.lineTo(x+4,top-3)
        }else{
          c.moveTo(x,top-4);c.lineTo(x,top)
          c.moveTo(x,top+4);c.lineTo(x+.1,top+4)
        }
        c.stroke()
      }
      c.restore()
    }
  }

  effects(c:Brush,f:Frame,project:Project,scale:number,zoom:number,flat:boolean,still:boolean,occupied:Box[]=[]){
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
    this.separation(c,f,project,scale,zoom,still,occupied)
    this.ripples=this.ripples.filter(a=>f.time-a.start<.5)
    if(!still)for(const ripple of this.ripples){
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
        // Whirl berry juice up through the jug and over the lid.
        const a=j*2.4+k*6,r=scale*(2.5+7*k)
        dot(c,x+r*Math.cos(a),y+scale*(-4+1.4*Math.sin(a)-Math.sin(k*Math.PI)*(6+j%4)),
          (1-k)*4.5,['#ff4591',white,'#9348ee','#ffce33'][j%4],white,1)
      }
      c.fillStyle=gold;c.strokeStyle=edge;c.lineWidth=5;c.lineJoin='round'
      c.font='25px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
      // Leave the runner's face and name visible as the line splashes in.
      const by=y+scale*7+25-(still?0:13*k)
      c.strokeText('+'+reward.pts,x,by);c.fillText('+'+reward.pts,x,by)
      if(reward.bonus){
        c.font='15px "Lilita One",sans-serif';c.fillStyle=white
        c.strokeText('New blender!',x,by+21);c.fillText('New blender!',x,by+21)
      }
      c.restore()
    }
    c.restore()
  }
}

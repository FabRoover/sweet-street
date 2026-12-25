import {shieldDuration, type Frame, type Notice, type Player} from '../shared/play'
import type {Point} from '../shared/types'

type Brush=CanvasRenderingContext2D
type Project=(p:Point,h?:number)=>Point
const tau=Math.PI*2
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const sweets={candy:new Image(),choco:new Image()}
sweets.candy.src='./icons/candy.png'
sweets.choco.src='./icons/choco.png'

function arc(ctx:Brush,r:number,from:number,to:number,colour:string,width:number){
  ctx.beginPath();ctx.arc(0,0,r,from,to)
  ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.stroke()
}

// The small shield emblem sits at the edge of the runner. The rim drains
// continuously, so it does not need a second countdown above her head.
function shield(ctx:Brush,r:number,left:number){
  const low=left<=2
  const pulse=low&&!reduced.matches?(1+Math.cos(left*tau))/2:0
  const ink=low?'#8b193c':'#11538d',rim=low?'#ffb14f':'#4cf6ff'
  const start=-Math.PI/2, end=start+tau*left/shieldDuration
  ctx.lineCap=ctx.lineJoin='round'
  arc(ctx,r,0,tau,ink+'50',1)
  arc(ctx,r,start,end,ink+'ca',3.2+pulse)
  arc(ctx,r,start,end,rim,1.65+pulse)
  ctx.save()
  ctx.translate(r*.83,r*.5)
  const scale=Math.max(.64,Math.min(.95,r/38))*(1+pulse*.08)
  ctx.scale(scale,scale)
  ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(9,-7)
  ctx.quadraticCurveTo(11,5,0,11);ctx.quadraticCurveTo(-11,5,-9,-7);ctx.closePath()
  ctx.lineWidth=2;ctx.strokeStyle=ink;ctx.fillStyle=rim;ctx.fill();ctx.stroke()
  ctx.beginPath()
  if(low){
    ctx.moveTo(2,-9);ctx.lineTo(-2,-2);ctx.lineTo(2,-1);ctx.lineTo(-1,7)
  }else{
    ctx.moveTo(-4,0);ctx.lineTo(-1,3);ctx.lineTo(4,-3)
  }
  ctx.stroke()
  ctx.restore()
}

// Draw after either 3D or Canvas characters. Return the top of the effect
// so a name or time label can be placed above it.
export function drawPower(ctx:Brush,p:Point,r:number,g:Player,t:number){
  ctx.save();ctx.translate(p.x,p.y)
  const tick=reduced.matches?0:t
  const guarded=g.shield>0
  if(guarded)shield(ctx,r*.78,g.shield)
  if(g.burst>0){
    const radius=r+1
    ctx.lineCap='round'
    for(let i=0;i<3;i++){
      const start=tick*7+tau*i/3
      arc(ctx,radius,start,start+1.26,'#b34513',5.1)
      arc(ctx,radius,start,start+1.26,'#ffce30',3.5)
      arc(ctx,radius,start+.55,start+1.26,'#fffcca',2)
    }
  }else if(!guarded&&g.immune>0){
    // A brief white outline after a hit only lasts through recovery.
    ctx.globalAlpha=Math.min(1,g.immune*2)
    arc(ctx,r,-Math.PI/2,-Math.PI/2+tau*Math.min(1,g.immune/2.2),'#ffffffed',2.4)
  }
  ctx.restore()
  return p.y-(guarded&&!g.burst?r*.78:r+4)
}

type Impact={at:Point;kind:'candy'|'choco';start:number;dir:number}
export class Impacts{
  private hits:Impact[]=[]
  add(e:Notice,f:Frame){
    if(e.what!=='smash'||!e.sweet||!e.at)return
    this.hits.push({at:e.at,kind:e.sweet,start:f.time,dir:e.id%2?1:-1})
  }
  draw(ctx:Brush,project:Project,f:Frame,scale:number){
    if(!this.hits.length)return
    this.hits=this.hits.filter(hit=>f.time-hit.start<.76)
    for(const hit of this.hits){
      // Hold the comic impact for a beat without pausing steering or the clock.
      const age=Math.max(0,f.time-hit.start)
      const u=Math.min(1,(age<.115?age*.22:.0253+age-.115)/.67)
      const pos=project(hit.at,5)
      const size=Math.min(49,Math.max(27,7.4*scale))
      const travel=reduced.matches?0:u
      ctx.save()
      ctx.translate(pos.x,pos.y)
      ctx.globalAlpha=Math.min(1,4*(1-u))
      // The knocked-out sweet tumbles away from its actual street position.
      const image=sweets[hit.kind]
      if(!reduced.matches&&image.naturalWidth){
        ctx.save()
        ctx.translate(hit.dir*size*(.65+1.75*u),-size*(.48+6*u-5.4*u*u))
        ctx.rotate(hit.dir*7*u)
        const side=size*(1-u*.68)
        ctx.drawImage(image,-side/2,-side/2,side,side)
        ctx.restore()
      }
      ctx.lineJoin='round'
      // Keep the runner visible between the flash and the tumbling sweet.
      const lift=Math.min(2.66+.6*travel,Math.max(1,(pos.y-56)/size))
      ctx.translate(-hit.dir*size*.62,-size*lift)
      ctx.rotate(-.13)
      const k=reduced.matches?1:.85+.32*Math.sin(Math.PI*Math.min(1,u*2.4))
      ctx.scale(k,k)
      ctx.beginPath()
      for(let j=0;j<22;j++){
        const radius=(j%2?.59:.93)*size
        ctx.lineTo(Math.cos(j*tau/22)*radius,Math.sin(j*tau/22)*radius*.72)
      }
      ctx.closePath();ctx.fillStyle='#ffda28';ctx.fill()
      ctx.lineWidth=4;ctx.strokeStyle='#421239';ctx.stroke()
      ctx.lineWidth=2;ctx.strokeStyle='#ff7822';ctx.stroke()
      ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.font=size*.52+'px "Lilita One",sans-serif'
      ctx.lineWidth=4;ctx.strokeStyle='#421239';ctx.strokeText('POW!',0,1)
      ctx.fillStyle='white';ctx.fillText('POW!',0,1)
      ctx.restore()
    }
  }
}

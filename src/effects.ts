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

// Leave the middle clear so both runners, the crown and the next junction
// are readable through the bubble. Each outer segment is one second.
function bubble(ctx:Brush,r:number,left:number,t:number){
  const low=left<=3
  const beat=reduced.matches?0:(1+Math.cos(left*tau))/2
  const ink=low?'#971834':'#173578', rim=low?'#ff793f':'#29ecff'
  const light=low?'#fff69a':'#e3ffff'
  const haze=ctx.createRadialGradient(0,0,0,0,0,r)
  haze.addColorStop(0,'#ffffff00')
  haze.addColorStop(.51,'#ffffff05')
  haze.addColorStop(.86,low?'#ff964035':'#4aeaff44')
  haze.addColorStop(1,low?'#ff5d4699':'#26c3ffb5')
  ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fillStyle=haze;ctx.fill()
  ctx.lineCap='round'
  arc(ctx,r,0,tau,ink,3.4)
  arc(ctx,r,0,tau,rim,1.75)
  arc(ctx,r*.87,3.76,4.26,'#ffffffe8',Math.max(2.5,r*.079))
  arc(ctx,r*.87,4.42,4.48,'white',r*.075)
  arc(ctx,r*.90,.48,.95,light,1.6)

  // A narrowing band and visible cracks also communicate the warning
  // without relying on colour or motion.
  if(low){
    ctx.lineJoin='round'
    for(const theta of [0.15,2.75,...(left<2?[-1.17,1.96]:[])]){
      ctx.save();ctx.rotate(theta);ctx.scale(r,r)
      ctx.beginPath();ctx.moveTo(1,0);ctx.lineTo(.8,.05);ctx.lineTo(.82,-.06);ctx.lineTo(.61,.015)
      ctx.moveTo(.8,.05);ctx.lineTo(.71,.16)
      ctx.strokeStyle=ink;ctx.lineWidth=2.8/r;ctx.stroke()
      ctx.strokeStyle=light;ctx.lineWidth=1.25/r;ctx.stroke();ctx.restore()
    }
  }
  const gap=.046,section=tau/shieldDuration
  const energy=r+5+(low?beat*2:0)
  ctx.lineCap='butt'
  for(let i=0;i<shieldDuration;i++){
    const from=-Math.PI/2+i*section+gap
    const part=Math.min(1,Math.max(0,left-i))
    const to=from+section-2*gap
    if(part){
      arc(ctx,energy,from,to,ink,5.5)
      arc(ctx,energy,from,from+(to-from)*part,low?light:rim,3)
    }else arc(ctx,energy,from,to,ink+'61',1.5)
  }
  if(!low){
    for(let i=0;i<3;i++){
      const theta=(reduced.matches?0:t*1.6)+i*tau/3
      ctx.beginPath();ctx.arc(Math.cos(theta)*r*.85,Math.sin(theta)*r*.85,1.8,0,tau)
      ctx.fillStyle='white';ctx.fill()
    }
  }
}

// Draw after either 3D or Canvas characters. Return the top of the effect
// so a name or time label can be placed above it.
export function drawPower(ctx:Brush,p:Point,r:number,g:Player,t:number){
  ctx.save();ctx.translate(p.x,p.y)
  const tick=reduced.matches?0:t
  const guarded=g.shield>0
  if(guarded)bubble(ctx,r,g.shield,t)
  if(g.burst>0){
    const radius=r+(guarded?12:1)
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
  return p.y-r-(guarded?(g.burst>0?14:9):4)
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
      const u=Math.min(1,(f.time-hit.start)/.76)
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

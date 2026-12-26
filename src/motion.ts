import type {Point} from '../shared/types'
import type {Frame} from '../shared/play'
import {outfit,ribbons} from './trophies'
import {floatOf,royal,scaleOf} from './parade'

type Project=(p:Point,height?:number)=>Point
type TrailPoint=Point & {time:number}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const flightSeconds=.46

function trim(points:TrailPoint[],now:number,life:number){
  // A replay can rewind the clock between the final race frame and the highlight.
  if(points.length&&points[points.length-1].time>now)points.length=0
  while(points.length&&now-points[0].time>life)points.shift()
}

export class Motion {
  private flight?:{from:Point;height:number;to:Point;start:number;steal?:number}
  private previous=-1
  private time=Infinity
  private last?:{crown:Point;height:number}
  private tracks:TrailPoint[][]=[]
  private crumbs:TrailPoint[]=[]
  private clouds:TrailPoint[][]=[]
  private shower?:{to:Point;start:number}

  jump(time:number,to?:Point){
    if(reduced.matches||!to)return
    this.shower={to,start:time}
    // It can jump from a street, not just from a runner's head.
    if(this.last)this.flight={...this.shower,from:this.last.crown,height:this.last.height}
  }
  flying(f:Frame,zoom:number){
    const owner=f.players[f.holder]
    if(!reduced.matches&&this.last&&this.previous>=0&&owner&&this.previous!==f.holder&&f.crownLock&&
      f.time>=this.time&&f.time-this.time<.5){
      this.flight={from:this.last.crown,height:this.last.height,to:f.crown,start:f.time,steal:f.holder}
    }
    this.previous=f.holder;this.time=f.time
    this.last={crown:f.crown,height:owner?15*zoom*scaleOf(owner,f)+floatOf(owner,f):5*zoom}
    const a=this.flight
    if(a&&(f.holder!==(a.steal??-1)||f.time<a.start||f.time-a.start>=flightSeconds))this.flight=undefined
    return !!this.flight||!!(f.bounce&&f.bounce.ends>f.time&&!reduced.matches)
  }
  trails(ctx:CanvasRenderingContext2D,project:Project,f:Frame,scale:number,inks:string[],seat:number){
    if(reduced.matches)return
    const boss=f.bosses?.find(b=>b.escaping)
    trim(this.crumbs,f.time,.65)
    if(boss&&(!this.crumbs.length||f.time-this.crumbs.at(-1)!.time>=.055)){
      this.crumbs.push({x:boss.x,y:boss.y,road:boss.road,time:f.time})
    }
    if(this.crumbs.length){
      ctx.save()
      for(const step of this.crumbs){
        const age=(f.time-step.time)/.65
        const q=project(step,1+age*5),offset=Math.sin(step.time*29)*scale*age*6
        ctx.globalAlpha=.83*(1-age)
        ctx.beginPath();ctx.arc(q.x+offset,q.y,scale*(1.4+age*2.3),0,Math.PI*2)
        ctx.fillStyle='#fff0b8';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#8b3659';ctx.stroke()
        ctx.fillStyle='#ff3780';ctx.fillRect(q.x-offset-3,q.y+6,7,4)
      }
      ctx.restore()
    }
    for(const [i,g] of f.players.entries()){
      const trail=this.tracks[i]??=[]
      const reward=seat===i?outfit():-1
      const life=reward===-1?.4:.52
      trim(trail,f.time,life)
      if(g.burst>0&&trail.at(-1)?.time!==f.time)trail.push({x:g.x,y:g.y,road:g.road,time:f.time})
      if(trail.length<2)continue
      // Store positions in the town so the trail follows turns as the camera pans.
      ctx.save()
      ctx.lineCap='round'
      let p=project(trail[0],1)
      for(const step of trail.slice(1)){
        const q=project(step,1),k=1-(f.time-step.time)/life
        ctx.globalAlpha=.85*k
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y)
        ctx.strokeStyle=reward===7?'hsl('+Math.floor(step.time*530)%360+',95%,63%)':ribbons[reward]??inks[i]
        ctx.lineWidth=Math.max(1,5.6*scale*k);ctx.stroke()
        if(reward>=0&&Math.floor(step.time*30)%3===0){
          ctx.fillStyle=ctx.strokeStyle
          ctx.font=Math.max(9,scale*3.3*k)+'px sans-serif'
          ctx.fillText(['◆','♣','✦','✧','♥','ϟ','✈','✦'][reward],q.x+Math.sin(step.time*44)*12,q.y-(1-k)*23)
        }
        ctx.strokeStyle='#fffdec';ctx.lineWidth=Math.max(1,1.8*scale*k);ctx.stroke()
        p=q
      }
      ctx.restore()
    }
  }
  party(ctx:CanvasRenderingContext2D,project:Project,f:Frame,scale:number,zoom:number){
    if(!f.mode||f.mode==='classic')return
    const t=reduced.matches?0:f.time,tau=2*Math.PI
    for(const [i,g] of f.players.entries()){
      const e=g.effects,z=zoom*scaleOf(g,f),s=scale*z
      const lift=floatOf(g,f)
      const cloud=this.clouds[i]??=[]
      trim(cloud,f.time,.67)
      if(e?.toot&&(!cloud.length||f.time-cloud[cloud.length-1].time>=.055))
        cloud.push({time:f.time,road:g.road,x:g.x-5*Math.sin(g.facing),y:g.y-5*Math.cos(g.facing)})
      if(cloud.length){
        const face=project(g,6.2*z+lift)
        ctx.save()
        for(const [j,q] of cloud.entries()){
          const a=(f.time-q.time)/.67,at=project(q,2+7*a)
          const clearance=Math.hypot(at.x-face.x,at.y-face.y)
          ctx.globalAlpha=.75*(1-a*a)*Math.min(1,clearance/(11*s))
          const r=s*(1.15+2.85*a)
          ctx.fillStyle=j%2?'#a5e633':'#cfff51';ctx.lineWidth=1.5;ctx.strokeStyle='#51972d'
          ctx.beginPath();ctx.arc(at.x+r*Math.sin(37*q.time),at.y,r,0,tau);ctx.fill();ctx.stroke()
        }
        ctx.restore()
      }
      if(e?.bubble||e?.vacuum){
        const q=project(g,5.9*z+lift),r=7.25*s
        ctx.save();ctx.translate(q.x,q.y)
        ctx.lineCap='round'
        if(e.bubble){
          const tint=ctx.createRadialGradient(0,0,0,0,0,r)
          tint.addColorStop(0,'#a9faff11');tint.addColorStop(.75,'#5fafff49');tint.addColorStop(1,'#d4fdffdc')
          ctx.lineWidth=2.2;ctx.strokeStyle='#448fee';ctx.fillStyle=tint
          ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();ctx.stroke()
          for(const a of [3.58,.56]){
            ctx.beginPath();ctx.arc(0,0,.83*r,a,a+.43)
            ctx.strokeStyle='white';ctx.lineWidth=r*.111;ctx.stroke()
          }
        }
        if(e.vacuum)for(let j=0;j<7;j++){
          const a=t*5+j*tau/7,k=1.52-((t+j/7)%1)*.96
          ctx.beginPath();ctx.arc(0,0,r*k,a,a+.29)
          ctx.strokeStyle=j%2?'#ffbd41':'#fffcd4';ctx.lineWidth=2.9;ctx.stroke()
        }
        ctx.restore()
      }
      const stage=royal(f,i)
      if(stage>=1){
        const hat=project(g,15.6*z+lift)
        ctx.save()
        ctx.translate(hat.x,hat.y)
        ctx.fillStyle='#fff7a7';ctx.strokeStyle='#f9930c';ctx.lineWidth=1
        for(let j=0;j<(stage>=5?13:5);j++){
          const a=j*2.51+t,reach=s*(4.8+.8*Math.sin(5*t+j)),r=s*(1.06+.68*Math.sin(9*t+j))
          ctx.save();ctx.translate(Math.cos(a)*reach,Math.sin(a)*reach*.8)
          ctx.beginPath()
          for(let k=0;k<8;k++){
            const l=k%2===0?r:r*.29
            ctx.lineTo(l*Math.cos(k*tau/8),l*Math.sin(k*tau/8))
          }
          ctx.closePath();ctx.stroke();ctx.fill();ctx.restore()
        }
        ctx.restore()
      }
    }
    if(this.shower&&f.mode==='chaos'){
      const {start,to}=this.shower
      const k=(f.time-start-flightSeconds)/1.12
      if(k<0)return
      if(k>1){this.shower=undefined;return}
      const q=project(to,5*zoom)
      for(let n=0;n<28;n++){
        const dx=Math.sin(n*2.39)*k,dy=k*(k*2.85-2.4+Math.cos(18*n)*1.05)
        ctx.save()
        ctx.translate(q.x+dx*76,q.y+dy*61);ctx.rotate(k*n)
        ctx.globalAlpha=Math.min(1,3*(1-k))
        ctx.fillStyle=['#fff393','#ff318a','#a9ff8a','#5be2ff'][n%4]
        ctx.fillRect(-2,-4,4,8);ctx.restore()
      }
    }
  }
  crown(ctx:CanvasRenderingContext2D,project:Project,f:Frame,img:HTMLImageElement,actorScale:number,w:number,h:number){
    if(f.bounce&&!reduced.matches&&img.naturalWidth){
      const {path,starts,ends}=f.bounce
      const u=Math.max(0,Math.min(1,(f.time-starts)/(ends-starts)))
      const legs=path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.y-path[i].y))
      let left=u*legs.reduce((a,b)=>a+b,0),at=path[0]
      for(const [i,length] of legs.entries()){
        const q=path[i+1]
        if(left<=length&&length>0){
          at={road:q.road,x:at.x+(q.x-at.x)*left/length,y:at.y+(q.y-at.y)*left/length}
          break
        }
        left-=length;at=q
      }
      const p=project(at,actorScale*(15-10*u))
      ctx.save();ctx.translate(p.x,p.y-54*Math.sin(Math.PI*u))
      ctx.rotate(u*Math.PI*2);ctx.drawImage(img,-23,-23,46,46);ctx.restore()
      return
    }
    if(!this.flight||!img.naturalWidth)return
    const {from,height,to,start}=this.flight
    const u=Math.max(0,Math.min(1,(f.time-start)/flightSeconds))
    const source=project(from,height)
    const a={x:Math.max(25,Math.min(w-25,source.x)),y:Math.max(h*.25,Math.min(h-48,source.y))}
    const b=this.flight.steal!==undefined&&this.last?project(f.crown,this.last.height):project(to,5*actorScale)
    const lift=Math.min(h*.19,Math.max(42,Math.min(a.y,b.y)-Math.min(h*.21,145)),155)
    const point=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t-4*t*(1-t)*lift})
    ctx.save()
    ctx.lineCap='round'
    // Draw from the visible edge when the old position was off screen.
    for(let i=0;i<18;i++){
      const t=u-(18-i)/55
      if(t<0)continue
      const p=point(t),q=point(t+1/55)
      ctx.globalAlpha=(i+1)/19
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y)
      ctx.lineWidth=2+i*.45;ctx.strokeStyle='#ffb42b';ctx.stroke()
      ctx.lineWidth=1+i*.2;ctx.strokeStyle='#fffcd5';ctx.stroke()
    }
    ctx.globalAlpha=1
    const p=point(u),size=Math.min(54,Math.max(34,h*.062))*(1+.32*Math.sin(Math.PI*u))
    ctx.translate(p.x,p.y);ctx.rotate(-.26*Math.sin(2*Math.PI*u))
    ctx.shadowColor='#fff18a';ctx.shadowBlur=15
    ctx.drawImage(img,-size/2,-size/2,size,size)
    ctx.restore()
  }
}

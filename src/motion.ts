import type {Point} from '../shared/types'
import type {Frame} from '../shared/play'

type Project=(p:Point,height?:number)=>Point
type TrailPoint=Point & {time:number}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const flightSeconds=1.05

export class Motion {
  private flight?:{to:number;start:number}
  private tracks:TrailPoint[][]=[]

  jump(to:number,time:number){
    if(!reduced.matches)this.flight={to,start:time}
  }
  flying(f:Frame){
    const a=this.flight
    if(a&&(f.holder!==a.to||f.time-a.start>=flightSeconds))this.flight=undefined
    return !!this.flight
  }
  trails(ctx:CanvasRenderingContext2D,project:Project,f:Frame,scale:number,inks:string[]){
    if(reduced.matches)return
    for(const [i,g] of f.players.entries()){
      const trail=this.tracks[i]??=[]
      while(trail.length&&f.time-trail[0].time>.32)trail.shift()
      if(g.burst>0&&trail.at(-1)?.time!==f.time)trail.push({x:g.x,y:g.y,time:f.time})
      if(trail.length<2)continue
      // Store positions in the town so the trail follows turns as the camera pans.
      ctx.save()
      ctx.lineCap='round'
      let p=project(trail[0],1)
      for(const step of trail.slice(1)){
        const q=project(step,1),k=1-(f.time-step.time)/.32
        ctx.globalAlpha=.85*k
        ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y)
        ctx.strokeStyle=inks[i];ctx.lineWidth=Math.max(1,4.4*scale*k);ctx.stroke()
        ctx.strokeStyle='#fffdec';ctx.lineWidth=Math.max(1,1.8*scale*k);ctx.stroke()
        p=q
      }
      ctx.restore()
    }
  }
  crown(ctx:CanvasRenderingContext2D,project:Project,f:Frame,img:HTMLImageElement,actorScale:number,w:number,h:number){
    if(!this.flight||!img.naturalWidth)return
    const {to,start}=this.flight
    const u=Math.max(0,Math.min(1,(f.time-start)/flightSeconds))
    const anchor=(i:number)=>{
      const head=project(f.players[i],13*actorScale)
      return {x:Math.max(25,Math.min(w-25,head.x)),y:Math.max(h*.25,Math.min(h-48,head.y))}
    }
    const a=anchor((to+f.players.length-1)%f.players.length),b=anchor(to)
    const lift=Math.min(h*.19,Math.max(42,Math.min(a.y,b.y)-Math.min(h*.21,145)),155)
    const point=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t-4*t*(1-t)*lift})
    ctx.save()
    ctx.lineCap='round'
    // The arc remains visible when one runner is beyond the viewport.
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

import type {Frame} from '../shared/play'
import type {Point} from '../shared/types'
import {distance,Roads} from '../shared/roads'
import {starTrail} from '../shared/stars'

type Project=(p:Point, height?:number)=>Point
type Tail=Point&{time:number;power:boolean}
const star=new Path2D()
for(let i=0;i<10;i++){
  const angle=i*Math.PI/5-Math.PI/2,r=i%2?.53:1
  star.lineTo(r*Math.cos(angle),r*Math.sin(angle))
}
star.closePath()
const rainbow=['#ff427c','#ffb52d','#fff57d','#57edf0','#9266f9']

export class Sparkles{
  private stars:Point[]
  private tails:Tail[][]=[[],[]]
  constructor(roads:Roads){this.stars=starTrail(roads)}
  reset(){this.tails=[[],[]]}
  draw(ctx:CanvasRenderingContext2D,f:Frame,project:Project,scale:number,w:number,h:number){
    const hidden=new Set(f.emptyStars||[])
    const figures=[...f.players,...f.pieces.filter(p=>!p.hidden),f.crown].map(p=>project(p,4.5))
    const radius=Math.max(5.6,Math.min(10,scale*1.5))
    ctx.save()
    ctx.lineJoin='round'
    const t=f.time
    for(let id=0;id<this.stars.length;id++){
      if(hidden.has(id))continue
      const {x,y}=project(this.stars[id],.62)
      if(x< -15||x>w+15||y< -15||y>h+15)continue
      if(figures.some(p=>Math.abs(p.x-x)<scale*5.2&&Math.abs(p.y-y)<scale*6.7))continue
      const pulse=Math.sin(t*3+id*.74)
      const size=radius*(f.starCrown?1.4+.14*pulse:1+.055*pulse)
      ctx.save()
      ctx.translate(x,y);ctx.scale(size,size);ctx.rotate(.15*pulse)
      ctx.lineWidth=.48;ctx.strokeStyle='#fffdf3';ctx.stroke(star)
      ctx.lineWidth=.26;ctx.strokeStyle=f.starCrown?'#a14611':'#235397';ctx.stroke(star)
      ctx.fillStyle=f.starCrown?'#fff11a':'#16bdfd';ctx.fill(star)
      ctx.fillStyle=f.starCrown?'#fffce9':'#a2ffff'
      ctx.beginPath();ctx.moveTo(0,-.94);ctx.lineTo(.19,-.3);ctx.lineTo(-.38,.03);ctx.fill()
      ctx.restore()
    }
    for(const [i,g] of f.players.entries()){
      const power=g.superTime>0
      const tail=this.tails[i].filter(p=>t-p.time<(p.power?.37:.22))
      if(g.burst>0||g.boost>0){
        if(!tail.length||distance(g,tail[tail.length-1])>.45)tail.push({x:g.x,y:g.y,time:t,power})
      }
      this.tails[i]=tail
      for(const [j,p] of tail.entries()){
        const a=project(p,1.1),age=(t-p.time)/(p.power?.37:.22)
        if(distance(p,g)<4)continue
        const s=scale*(1-age)*(p.power?3.3:1.75)
        ctx.globalAlpha=(1-age)*.95
        ctx.fillStyle=p.power?rainbow[j%rainbow.length]:i?'#27ecfc':'#ff5592'
        ctx.beginPath();ctx.arc(a.x,a.y,s,0,Math.PI*2);ctx.fill()
        ctx.lineWidth=1.4;ctx.strokeStyle='white';ctx.stroke()
      }
      ctx.globalAlpha=1
      if(power){
        const c=project(g,3.7)
        for(let k=0;k<5;k++){
          const a=k*Math.PI*.4+t*8
          ctx.save();ctx.translate(c.x+Math.sin(a)*7*scale,c.y+Math.cos(a)*5*scale)
          ctx.scale(scale*1.2,scale*1.2);ctx.fillStyle=rainbow[k];ctx.strokeStyle='white'
          ctx.lineWidth=.45;ctx.stroke(star);ctx.fill(star);ctx.restore()
        }
      }
    }
    ctx.restore()
  }
}

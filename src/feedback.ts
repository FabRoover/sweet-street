import type {Frame,Seat} from '../shared/play'
import type {Point} from '../shared/types'
import {outfit} from './trophies'

type Brush=CanvasRenderingContext2D
type Project=(p:Point,h?:number)=>Point
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ink='#2b1953',gold='#ffeb58',tau=Math.PI*2
export function defenceBadge(c:Brush,x:number,y:number,s:number,lock:number){
  c.save();c.translate(x,y);c.scale(s/16,s/16)
  c.textAlign='center';c.textBaseline='middle'
  c.lineWidth=2;c.strokeStyle=ink
  if(lock){
    c.beginPath();c.arc(0,-4,5,Math.PI,2*Math.PI);c.lineWidth=4;c.stroke()
    c.strokeStyle=gold;c.lineWidth=2;c.stroke()
    c.fillStyle=gold;c.strokeStyle=ink
    c.beginPath();c.roundRect(-8,-5,16,14,4);c.fill();c.stroke()
    c.fillStyle=ink;c.font='13px "Lilita One",sans-serif';c.fillText(String(Math.ceil(lock)),0,3)
  }else{
    c.beginPath();c.moveTo(0,-9);c.lineTo(8,-6);c.quadraticCurveTo(8,6,0,10)
    c.quadraticCurveTo(-8,6,-8,-6);c.closePath()
    c.fillStyle='#68faff';c.fill();c.stroke()
    c.beginPath();c.moveTo(-4,-1);c.lineTo(-1,3);c.lineTo(4,-3);c.stroke()
  }
  c.restore()
}

// Marks are measured in screen pixels along the chosen street, including
// very short map segments. Show the first turn and a small way beyond it.
export function footsteps(c:Brush,project:Project,player:Point,turn:Point[],colour:string,time:number,s:number){
  const gap=Math.max(13,Math.min(20,s*4.7))
  let from=project(player),d=gap*1.65+(reduced.matches?0:time*2%1)*gap,step=0
  c.save();c.lineJoin='round';c.fillStyle=colour;c.strokeStyle='white';c.lineWidth=1.7
  for(const [i,point] of turn.entries()){
    const to=project(point)
    const a=Math.atan2(to.y-from.y,to.x-from.x)
    const length=Math.hypot(to.x-from.x,to.y-from.y)
    const end=i===turn.length-1&&i>0?Math.min(gap*3,length):length
    while(d<=end&&step<16){
      c.save();c.translate(from.x+d*Math.cos(a),from.y+d*Math.sin(a));c.rotate(a)
      c.translate(0,step++%2?3.2:-3.2)
      c.beginPath();c.ellipse(1,0,4.3,2.65,0,0,tau);c.stroke();c.fill()
      c.beginPath();c.arc(-5.1,0,1.9,0,tau);c.stroke();c.fill()
      d+=gap;c.restore()
    }
    if(i===turn.length-1){
      c.translate(from.x+end*Math.cos(a),from.y+end*Math.sin(a));c.rotate(a)
      c.beginPath();c.moveTo(7,0);c.lineTo(-5,6);c.lineTo(-2,0);c.lineTo(-5,-6)
      c.closePath();c.stroke();c.fill()
    }
    d-=length;from=to
  }
  c.restore()
}

export function raceEffects(c:Brush,project:Project,f:Frame,s:number,seat:Seat){
  c.save();c.lineCap='round';c.lineJoin='round'
  const t=reduced.matches?0:f.time
  const r=Math.min(42,Math.max(18,s*6.8))
  for(const [i,g] of f.players.entries()){
    const at=project(g,6)
    c.save();c.translate(at.x,at.y)
    if(g.stun>0&&!g.effects?.bubble&&f.team?.jelly?.seat!==i){
      // Three little dizzy birds orbit above the runner without replacing her name.
      for(let j=0;j<3;j++){
        const a=t*10+j*tau/3
        c.save();c.translate(Math.cos(a)*r*.8,-r*.77+Math.sin(a)*5)
        c.beginPath();c.moveTo(-6,-4);c.quadraticCurveTo(-2,-4,0,1)
        c.quadraticCurveTo(2,-4,6,-4);c.strokeStyle=ink;c.lineWidth=5;c.stroke()
        c.strokeStyle=gold;c.lineWidth=2.6;c.stroke();c.restore()
      }
    }
    const impact=(f.time-(g.blocked??-9))/.55
    if(impact>=0&&impact<1){
      c.save();c.globalAlpha=1-impact**2
      const bounce=reduced.matches?0:Math.sin(impact*Math.PI)
      c.translate(0,-r*.55-r*.8*bounce)
      defenceBadge(c,0,0,29+9*bounce,f.crownLock||1)
      c.restore()
    }
    if(seat===i&&outfit()>=0){
      const reward=outfit()
      // A cosmetic pin beside the runner, away from the crown and shield.
      const x=-.9*r,y=.38*r
      c.beginPath();c.arc(x,y,8.8,0,tau);c.fillStyle='#fff8bd';c.fill()
      c.strokeStyle=ink;c.lineWidth=1.6;c.stroke()
      c.fillStyle=['#de3029','#09a94d','#f64991','#ffb914','#ff4c67','#8966ff','#23ace2','#ff7a12'][reward]
      c.font='bold 14px sans-serif';c.textAlign='center';c.textBaseline='middle'
      c.fillText(['◆','♣','♛','☂','♥','♜','✈','ϟ'][reward],x,y+.5)
    }
    c.restore()
  }
  c.restore()
}

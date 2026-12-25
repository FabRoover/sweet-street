import type {Frame, Seat} from '../shared/play'
import type {Point} from '../shared/types'
import {floatOf,scaleOf,reducedMotion} from './parade'
import {art} from './mayhem-art'

type Project=(p:Point,h?:number)=>Point
// Cosmetic bursts use the simulation timestamp, including when rewound for a replay.
// They never slow a race down or interrupt local controls.
export function chaosEffects(c:CanvasRenderingContext2D,project:Project,f:Frame,seat:Seat,scale:number,zoom:number,replay:boolean){
  if(f.mode!=='chaos')return
  const t=reducedMotion.matches?0:f.time,tau=2*Math.PI
  const me=f.players[seat],target=me?.bubbleTarget
  c.save();c.lineJoin='round';c.lineCap='round'
  if(!replay&&target!==undefined&&me.queue?.[0]==='bubble'&&!me.stun&&f.time>=0){
    const p=f.players[target],z=zoom*scaleOf(p,f)
    const a=project(p,5.9*z+floatOf(p,f))
    c.save();c.translate(a.x,a.y)
    const r=Math.max(22,8*z*scale)+2*Math.sin(5*t)
    for(let j=0;j<4;j++){
      c.rotate(tau/4);c.beginPath();c.arc(0,0,r,.38,1.19)
      c.lineWidth=6;c.strokeStyle='#352160';c.stroke()
      c.lineWidth=3;c.strokeStyle='#55faff';c.stroke()
      c.drawImage(art('bubble'),r-6,-6,12,12)
    }
    c.restore()
  }
  for(const d of f.fakes??[]){
    const p=project(d,8+Math.sin(4*t+d.x)*.8),s=Math.max(29,Math.min(scale*14,64))
    const laugh=Math.max(0,Math.sin(5.8*t+d.x))
    c.save();c.translate(p.x,p.y);c.scale(s/100,s/100)
    c.beginPath();c.moveTo(-6,12);c.bezierCurveTo(2,24+9*laugh,11,26+12*laugh,12,11);c.closePath()
    c.fillStyle='#ff4379';c.fill();c.strokeStyle='#3d1749';c.lineWidth=2.7;c.stroke()
    if(laugh>.69){
      c.fillStyle='#fff';c.lineWidth=5;c.font='bold 25px Nunito'
      c.strokeText('Hee!',23,-28);c.fillText('Hee!',23,-28)
    }
    c.restore()
  }
  if(t)for(const e of f.events){
    if(e.when===undefined||!e.at)continue
    const pop=e.combo==='pop',fake=e.what==='fake',blast=e.combo==='blast'
    const u=(f.time-e.when)/(pop?1.1:.82)
    if(u<0||u>=1)continue
    const a=project(e.at,(pop?9:5)*zoom)
    c.save();c.translate(a.x,a.y)
    c.globalAlpha=1-u*u
    const spread=Math.min(65,Math.max(37,12*scale))*Math.pow(u,.57)
    if(pop){
      c.beginPath();c.arc(0,0,spread+11,0,tau)
      c.strokeStyle='#82ffff';c.lineWidth=5*(1-u);c.stroke()
    }
    for(let j=0;j<17;j++){
      const k=(j*13+e.id)*.53,dist=spread*(1+(j%4)*.18)
      const x=Math.cos(k)*dist,y=Math.sin(k)*dist+30*u*u-18*u
      c.save();c.translate(x,y);c.rotate(4*u+k)
      if(blast&&j%3===0)c.drawImage(art('peel'),-10,-10,20,20)
      else if(pop){
        c.beginPath();c.arc(0,0,2+j%5,0,tau);c.fillStyle='#60f6ff88';c.fill()
        c.strokeStyle=j%2?'#fff':'#94edff';c.lineWidth=1.8;c.stroke()
      }else{
        c.fillStyle=['#f9346d','#ffed65','#64fff1','#fff'][j%4]
        c.fillRect(-2,-4,4,8)
      }
      c.restore()
    }
    if(fake||pop){
      c.font='20px "Lilita One",sans-serif';c.textAlign='center'
      c.lineWidth=5;c.strokeStyle='#34144b';c.fillStyle=pop?'#89ffff':'#ffea63'
      const msg=pop?'POP!':'Pffft!'
      c.strokeText(msg,0,-34*u);c.fillText(msg,0,-34*u)
    }
    c.restore()
  }
  c.restore()
}

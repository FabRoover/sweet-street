import type {Point} from '../shared/types'
import type {Frame} from '../shared/play'
import {reducedMotion} from './parade'

type Brush=CanvasRenderingContext2D
// Projected centre and half extents, in CSS pixels.
export type Box=Point & {w:number;h:number}
const edge='#28134e',gold='#ffda28',white='#fffce0',tau=2*Math.PI
export const streetTarget=(f:Frame)=>f.landing??(f.holder<0&&!f.team?f.crown:undefined)

// Draw the same bullseye on the street and overview. The street is tilted,
// the overview is viewed from directly overhead.
export function drawTarget(ctx:Brush,at:Point,r:number,seconds:number,mini=false){
  const phase=reducedMotion.matches?0:seconds%1
  ctx.save()
  ctx.translate(at.x,at.y)
  if(!mini)ctx.scale(1,.68)
  ctx.beginPath();ctx.arc(0,0,r*(1.4-phase*.38),0,tau)
  ctx.strokeStyle='#fffde1';ctx.globalAlpha=.8*phase;ctx.lineWidth=mini?1.4:3;ctx.stroke()
  ctx.globalAlpha=1
  ctx.beginPath();ctx.arc(0,0,r,0,tau)
  ctx.fillStyle='#ffb00059';ctx.fill()
  ctx.strokeStyle=edge;ctx.lineWidth=mini?4:8;ctx.stroke()
  ctx.strokeStyle=gold;ctx.lineWidth=mini?2.5:4.5;ctx.stroke()
  ctx.beginPath();ctx.arc(0,0,r*.54,0,tau)
  if(!mini){ctx.fillStyle='#ff9c16';ctx.fill()}
  ctx.strokeStyle=white;ctx.lineWidth=mini?1.5:3;ctx.stroke()
  if(!mini){
    ctx.beginPath();ctx.arc(0,0,r*.22,0,tau)
    ctx.fillStyle=edge;ctx.fill()
    ctx.rotate(phase*Math.PI/2)
    for(let i=0;i<4;i++){
      ctx.rotate(Math.PI/2)
      ctx.beginPath();ctx.moveTo(0,r*.8);ctx.lineTo(0,r*1.24)
      ctx.strokeStyle=edge;ctx.lineWidth=7;ctx.stroke()
      ctx.strokeStyle=white;ctx.lineWidth=3.5;ctx.stroke()
    }
  }
  ctx.restore()
}

// Return the badge centre for tap-to-run. An arrow at the screen edge is
// also a destination shortcut, even when the street is underneath a control.
export function crownGuide(ctx:Brush,img:HTMLImageElement,at:Point,w:number,h:number,
  hud:Box[],feet:Point[],pickups:Point[],scale:number,seconds:number):Point|undefined{
  const clear=(x:number,y:number,rx:number,ry:number)=>
    x>rx&&x<w-rx&&y>ry&&y<h-ry&&!hud.some(b=>Math.abs(b.x-x)<b.w+rx&&Math.abs(b.y-y)<b.h+ry)
  const visible=clear(at.x,at.y,15,14)
  if(visible&&!seconds)return
  const r=Math.max(21,Math.min(31,scale*6)),rx=seconds?32:16
  const occupied=(x:number,y:number)=>feet.some(p=>
    Math.abs(x-p.x)<rx+Math.max(26,scale*6)&&y<p.y+18&&y>p.y-Math.max(77,15*scale))
  let x=at.x,y=at.y
  if(visible){
    drawTarget(ctx,at,r,seconds)
    // If someone is waiting at the landing spot, put the timer beside
    // them so it doesn't cover their face.
    let best=Infinity
    for(const [dx,dy] of [[0,-51],[0,51],[-76,-24],[76,-24],[-76,24],[76,24]]){
      const tx=at.x+dx,ty=at.y+dy
      if(!clear(tx,ty,rx+11,29))continue
      const cost=(occupied(tx,ty)?2:0)+Number(pickups.some(p=>Math.abs(p.x-tx)<58&&ty>p.y-78&&ty<p.y+13))
      if(cost<best){x=tx;y=ty;best=cost}
      if(!cost)break
    }
  }
  if(x===at.x&&y===at.y){
    // Step inward from the edge until the marker clears the controls.
    const dx=at.x-w*.5,dy=at.y-h*.53
    const length=Math.hypot(dx,dy)||1
    const factor=Math.max(1,Math.abs(dx)/(w*.5-rx-22),Math.abs(dy)/(h*.44-30))
    for(let k=1/factor;k>=0;k-=10/length){
      x=w*.5+dx*k;y=h*.53+dy*k
      if(clear(x,y,rx+17,32))break
    }
  }
  ctx.save()
  ctx.translate(x,y)
  ctx.lineJoin='round'
  // Anchor the pointer on the curved edge of the capsule.
  const angle=Math.atan2(at.y-y,at.x-x),c=Math.cos(angle),s=Math.sin(angle)
  const end=rx-16
  const offset=(Math.abs(c)*16<=Math.abs(s)*end
    ?16/Math.abs(s)
    :end*Math.abs(c)+Math.sqrt(16*16-end*end*s*s))-5
  ctx.save()
  ctx.rotate(angle)
  ctx.beginPath();ctx.moveTo(offset+(visible?16:21),0);ctx.lineTo(offset-1,-13)
  ctx.lineTo(offset-1,13);ctx.closePath()
  ctx.strokeStyle=edge;ctx.lineWidth=5;ctx.stroke()
  ctx.fillStyle=gold;ctx.fill()
  ctx.restore()
  ctx.beginPath();ctx.roundRect(-rx,-16,2*rx,32,16)
  ctx.fillStyle=seconds&&seconds<=2?'#a60d4c':edge;ctx.fill()
  ctx.strokeStyle=edge;ctx.lineWidth=7;ctx.stroke()
  ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.stroke()
  if(seconds&&seconds<=3&&!reducedMotion.matches&&img.naturalWidth&&clear(x-15,y-54,31,41)&&!occupied(x-15,y-54)){
    // The crown icon descends into its own timer. The real crown is
    // still scoring for its wearer during all five seconds of warning.
    ctx.save()
    const fall=Math.min(1,seconds/2.8)
    ctx.translate(-15+8*Math.sin(seconds*4)*fall,-53*fall)
    ctx.rotate(.14*Math.sin(seconds*4))
    ctx.save();ctx.scale(Math.min(1,seconds*3),Math.min(1,seconds*3))
    ctx.lineWidth=1.7;ctx.strokeStyle=edge
    for(const dx of [-22,-7,7,22]){
      ctx.beginPath();ctx.moveTo(dx,-25);ctx.lineTo(dx*.38,-7);ctx.stroke()
    }
    ctx.beginPath();ctx.moveTo(-24,-24)
    ctx.bezierCurveTo(-24,-52,24,-52,24,-24)
    for(let i=0;i<3;i++)ctx.quadraticCurveTo(16-16*i,-30,8-16*i,-24)
    ctx.fillStyle='#ff5887';ctx.fill();ctx.stroke()
    ctx.beginPath();ctx.moveTo(-8,-24);ctx.bezierCurveTo(-7,-51,7,-51,8,-24)
    ctx.quadraticCurveTo(0,-30,-8,-24);ctx.fillStyle=gold;ctx.fill();ctx.stroke()
    ctx.restore();ctx.drawImage(img,-13,-13,26,26);ctx.restore()
  }else if(img.naturalWidth)ctx.drawImage(img,seconds?-28:-13,-13,26,26)
  if(seconds){
    ctx.fillStyle=white
    ctx.font='19px "Lilita One",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(Math.ceil(seconds)+'s',12,1)
  }
  ctx.restore()
  return {x,y}
}

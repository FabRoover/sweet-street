import type {Town,Point} from '../shared/types'
import {relief,groundPoint} from './relief'
import {laneWidth} from './streets'
import {TILT} from '../shared/play'

// The fixed isometric camera lets the town share a single, projected road
// mask. Only the portion around the local player is opened in a race.
const cache=new WeakMap<Town,{canvas:HTMLCanvasElement;span:number}>()
export const nearLane=34,farLane=65
export function laneMask(town:Town){
  const cached=cache.get(town)
  if(cached)return cached
  const {height}=relief(town)
  const canvas=document.createElement('canvas')
  const span=town.radius*3.4+30
  const pixels=Math.min(1600,Math.ceil(span*1.6))
  canvas.width=canvas.height=pixels
  const ctx=canvas.getContext('2d')!
  ctx.translate(pixels/2,pixels/2)
  ctx.scale(pixels/span,pixels/span)
  ctx.lineCap=ctx.lineJoin='round'
  ctx.strokeStyle='white'
  const paths=town.edges.map((e,road)=>{
    const a=town.nodes[e.a],b=town.nodes[e.b]
    const path=new Path2D(),steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/6))
    for(let i=0;i<=steps;i++){
      const p=groundPoint({road,x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps},height)
      if(i===0)path.moveTo(p.x,p.y)
      else path.lineTo(p.x,p.y)
    }
    return {path,width:laneWidth(e.width)}
  })
  // A soft shoulder makes the opening read as a continuous lane rather
  // than a sharp-edged hole. Use max opacity at intersections.
  for(let i=7;i>=0;i--){
    ctx.globalAlpha=(8-i)/8
    for(const {path,width} of paths){
      ctx.lineWidth=width*Math.sin(TILT)+2+i
      ctx.stroke(path)
    }
  }
  const result={canvas,span}
  cache.set(town,result)
  return result
}

let aperture:HTMLCanvasElement|undefined
export function revealLanes(ctx:CanvasRenderingContext2D,town:Town,centre:Point,pin:Point,scale:number){
  const {canvas,span}=laneMask(town)
  if(!aperture){
    aperture=document.createElement('canvas')
    aperture.width=aperture.height=320
  }
  const mask=aperture.getContext('2d')!
  const w=2*farLane*scale,size=span*scale
  mask.globalCompositeOperation='source-over'
  mask.clearRect(0,0,320,320)
  mask.drawImage(canvas,160+(pin.x-centre.x-size*.5)*320/w,160+(pin.y-centre.y-size*.5)*320/w,size*320/w,size*320/w)
  mask.globalCompositeOperation='destination-in'
  const gradient=mask.createRadialGradient(160,160,160*nearLane/farLane,160,160,160)
  gradient.addColorStop(0,'rgba(0,0,0,.79)');gradient.addColorStop(1,'transparent')
  mask.fillStyle=gradient;mask.fillRect(0,0,320,320)
  ctx.save();ctx.globalCompositeOperation='destination-out'
  ctx.drawImage(aperture,centre.x-w/2,centre.y-w/2,w,w)
  ctx.restore()
}

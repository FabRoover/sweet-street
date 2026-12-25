import {type Frame} from '../shared/play'
import type {Point} from '../shared/types'
import type {Box} from './landing'
import {art,powerColour} from './mayhem-art'

type Prize=NonNullable<Frame['powers']>[number]
type Project=(p:Point)=>Point
export type Pickup=Box & {pin:Point;target:Prize;leader:boolean}
export const pickupSize=(scale:number)=>Math.max(53,Math.min(75,scale*12.5))

// The bottom of the badge sits just above the street. Centre a small
// feathered window between the road and the label. Both renderers use
// this screen-space size, independent of the height of a building.
export const pickupWindow=(scale:number)=>{
  const size=pickupSize(scale)
  return {lift:size*.29,radius:size*.82}
}

export function pickupLayout(f:Frame,project:Project,scale:number,
    width:number,height:number,hud:Box[],reduced:boolean):Pickup[]{
  const size=pickupSize(scale),half=size*.5,out:Pickup[]=[]
  for(const [i,target] of (f.powers??[]).entries()){
    if(target.hidden)continue
    const pin=project(target)
    if(pin.x<0||pin.x>width||pin.y<0||pin.y>height+size)continue
    const bob=reduced?0:1.8*Math.sin(f.time*3.1+i)
    const gap=size*.06
    const centre=Math.max(half+2,Math.min(width-half-2,pin.x))
    let x=centre,y=Math.max(half+2,pin.y-half-gap-bob)
    const occupied=[...hud,...out]
    const clashes=(a:number,b:number)=>occupied.some(o=>Math.abs(a-o.x)<half+o.w&&Math.abs(b-o.y)<half+o.h)
    // Reserve faces, boss health, turn markers and controls before advertising a pickup.
    if(clashes(x,y)||pin.y-y<half){
      place:for(const dy of [-half-18,-half-gap,-size*1.45,0,half+18]){
        for(const a of [centre,centre-size,centre+size]){
          const b=pin.y+dy
          if(a<half||a>width-half||b<half||b>height-half||clashes(a,b))continue
          if(Math.abs(pin.x-a)<half+8&&Math.abs(dy)<half+8)continue
          x=a;y=b;break place
        }
      }
    }
    let radius=half
    if(clashes(x,y)){
      // A crowded junction may have no full-size slot. Move a compact
      // callout to a clear shoulder, never back on top of a player's face.
      radius=18
      let best=Infinity
      for(const dx of [0,-42,42,-78,78])for(const dy of [-24,-54,0,34,68,-86]){
        const a=Math.max(radius+3,Math.min(width-radius-3,pin.x+dx)),b=pin.y+dy
        const cost=Math.hypot(a-pin.x,dy)+Math.max(0,dy)*.3
        if(cost>=best||b<radius+2||b>height-radius-2||
          occupied.some(o=>Math.abs(a-o.x)<radius+o.w+2&&Math.abs(b-o.y)<radius+o.h+2))continue
        best=cost;x=a;y=b
      }
      if(best===Infinity)continue
    }
    const leader=Math.abs(pin.y-y-radius*1.12)>6||Math.abs(x-pin.x)>5
    out.push({x,y,w:radius,h:radius,pin,target,leader})
  }
  return out
}

export function drawPickups(ctx:CanvasRenderingContext2D,icons:Pickup[]){
  if(!icons.length)return
  ctx.save()
  ctx.lineCap='round'
  for(const {x,y,pin,target,leader} of icons){
    if(!leader)continue
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(pin.x,pin.y)
    ctx.strokeStyle='#26153c';ctx.lineWidth=5;ctx.stroke()
    ctx.strokeStyle='white';ctx.lineWidth=2.5;ctx.stroke()
    ctx.beginPath();ctx.ellipse(pin.x,pin.y,6,4,0,0,Math.PI*2)
    ctx.fillStyle=powerColour[target.kind];ctx.fill()
    ctx.strokeStyle='#26153c';ctx.lineWidth=2;ctx.stroke()
  }
  for(const {x,y,w,h,target} of icons)ctx.drawImage(art(target.kind),x-w,y-h,w*2,h*2)
  ctx.restore()
}

export function tappedPickup(icons:Pickup[],f:Frame,tap:Point){
  // A packet can collect or respawn a pickup between paint and pointerdown.
  const hit=icons.find(({x,y,w,h})=>Math.abs(tap.x-x)<=w&&Math.abs(tap.y-y)<=h)
    ??icons.find(({pin})=>Math.hypot(pin.x-tap.x,pin.y-tap.y)<12)
  if(hit)return f.powers?.find(p=>!p.hidden&&p.kind===hit.target.kind&&p.x===hit.target.x&&p.y===hit.target.y)
}

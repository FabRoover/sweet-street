import {TILT,toScreen,type Frame} from '../shared/play'
import type {Point,Town} from '../shared/types'
import {architecture} from './architecture'
import type {Box} from './landing'
import {art,powerColour} from './mayhem-art'
import {streetLayout} from './streets'

type Prize=NonNullable<Frame['powers']>[number]
type Project=(p:Point)=>Point
export type Pickup=Box & {pin:Point;target:Prize;leader:boolean}
export const pickupSize=(scale:number)=>Math.max(53,Math.min(75,scale*12.5))

// Orthographic projection fixes the building silhouettes relative to the
// streets. Cache the outlines once, then account for zoom and Tiny Town
// without reading depth pixels back from the GPU.
function projectRoofs(town:Town){
  town=streetLayout(town)
  return town.buildings.map((ring,i)=>{
    const {top,base}=architecture(town,i)
    const edges=[ring,...(town.buildingInfo?.[i]?.holes??[])].map(r=>r.map(p=>toScreen(p.x,p.y)))
    let left=Infinity,right=-Infinity,front=-Infinity,back=Infinity
    for(const p of edges[0]){
      left=Math.min(left,p.x);right=Math.max(right,p.x)
      front=Math.max(front,p.y);back=Math.min(back,p.y)
    }
    return {edges,left,right,front,back,top,base}
  })
}
const cache=new WeakMap<Town,ReturnType<typeof projectRoofs>>()

function roofRise(town:Town,p:Point,half:number,vertical:number){
  let roofs=cache.get(town)
  if(!roofs){roofs=projectRoofs(town);cache.set(town,roofs)}
  const {x,y}=toScreen(p.x,p.y),left=x-half,right=x+half
  let rise=0
  for(const b of roofs){
    if(b.left>right||b.right<left||b.front<y||b.back-b.top*vertical>=y-rise)continue
    // Clip each edge to the badge's width. A corner can hide the label
    // even when the street directly below the centre is clear.
    for(const ring of b.edges){
      let a=ring[ring.length-1]
      for(const end of ring){
        const start=a
        a=end
        const lo=start.x<end.x?start:end,hi=start.x<end.x?end:start
        if(hi.x<left||lo.x>right)continue
        const slope=(hi.y-lo.y)/(hi.x-lo.x||1)
        const l=lo.y+Math.max(0,left-lo.x)*slope,r=hi.y-Math.max(0,hi.x-right)*slope
        const front=Math.max(l,r)-y
        if(front<0||b.base*vertical-front>half*2.25)continue
        rise=Math.max(rise,b.top*vertical-Math.max(0,Math.min(l,r)-y))
      }
    }
  }
  return rise
}

export function pickupLayout(town:Town,f:Frame,project:Project,scale:number,blockHeight:number,
    width:number,height:number,hud:Box[],reduced:boolean):Pickup[]{
  const size=pickupSize(scale),half=size*.5,out:Pickup[]=[]
  for(const [i,target] of (f.powers??[]).entries()){
    if(target.hidden)continue
    const pin=project(target)
    if(pin.x<0||pin.x>width||pin.y<0||pin.y>height+size)continue
    const bob=reduced?0:1.8*Math.sin(f.time*3.1+i)
    const rise=roofRise(town,target,size*.46/scale,blockHeight*Math.cos(TILT))*scale
    // Keep very tall landmarks from pulling the badge across the screen.
    // The short, outlined pointer still ends exactly on the pickup.
    const gap=rise>size*.06?Math.min(size,Math.max(19,rise+6)):size*.06
    const centre=Math.max(half+2,Math.min(width-half-2,pin.x))
    let x=centre,y=Math.max(half+2,pin.y-half-gap-bob)
    const occupied=[...hud,...out]
    const clashes=(a:number,b:number)=>occupied.some(o=>Math.abs(a-o.x)<half+o.w&&Math.abs(b-o.y)<half+o.h)
    // When a high roof would push the badge under the scoreboard, shorten
    // the leader first. Near the screen edge the pin may sit above its badge.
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
    const leader=Math.abs(pin.y-y-size*.56)>6||Math.abs(x-pin.x)>5
    out.push({x,y,w:half,h:half,pin,target,leader})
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

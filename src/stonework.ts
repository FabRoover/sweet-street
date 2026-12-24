import type {Point} from '../shared/types'
import type {Architecture} from './architecture'
import type {Frame,XYZ} from './town-geometry'

const stone=0xffe7b1,shadow=0x714e42
const middle=(ring:Point[])=>{
  const x=ring.map(a=>a.x),y=ring.map(a=>a.y)
  return {x:(Math.max(...x)+Math.min(...x))*.5,y:(Math.max(...y)+Math.min(...y))*.5}
}

export function stem(f:Frame,ring:Point[],low:number,high:number){
  const {x,y}=middle(ring)
  f.box(0xd7aa5e,x,(low+high)*.5,y,.66,high-low,.66)
}

// Work on the actual faceted contour. Each segment of a stepped spire
// connects two mapped elevations. A single shaft instead narrows from its
// recorded spring line. Leave irregular or clipped outlines to the normal mesh.
export function belfry(f:Frame,ring:Point[],p:Architecture){
  const {x,y}=middle(ring),{wall,roof,base,eave,top,detail}=p
  const step=detail?.taper
  if(ring.length<6||ring.length>48)return false
  let radius=0
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    if((a.x-x)*(b.y-y)-(b.x-x)*(a.y-y)<=.01)return false
    radius+=Math.hypot(a.x-x,a.y-y)/ring.length
  }
  const low=step?.low??eave,h=top-low
  if(radius<.55||h<1.5||low<base)return false
  const trim=Math.min(.48,radius*.08,h*.08)
  const scale=(z:number)=>{
    const u=Math.max(0,Math.min(1,(z-low)/h))
    return step?1-(1-step.scale)*u:1-u**1.56
  }
  // Continuous ribs connect the masonry through the setbacks at phone zoom.
  const bands=step?1:Math.min(8,Math.max(2,Math.round(h/8)))
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length],dx=b.x-a.x,dy=b.y-a.y,w=Math.hypot(dx,dy)
    const nx=dy/w,nz=-dx/w
    const light=f.light(nx,.10,nz)
    const pos=(u:number,z:number,offset=0):XYZ=>{
      const k=scale(z)+offset/radius
      return [x+k*(a.x-x+dx*u),z,y+k*(a.y-y+dy*u)]
    }
    const panel=(ink:number,bottom:number,high:number,left:number,right:number,lift:number,shade=1)=>{
      f.quad(ink,pos(left,bottom,lift),pos(right,bottom,lift),pos(right,high,lift),pos(left,high,lift),
        light*shade*.82,light*shade*1.08)
    }
    function lancet(z:number,end:number,wide:number){
      const border=Math.min((end-z)*.16,w*.32),bar=end-border
      panel(shadow,z,bar,.5-wide,.5+wide,.045)
      panel(0x393747,z+border*.45,bar,.52-wide,.48+wide,.063)
      f.quad(0x433345,pos(.5-wide,bar,.055),pos(.5+wide,bar,.055),pos(.5,end,.055),pos(.5,end,.055),light)
      panel(stone,z-.09,z+.13,.44-wide,.56+wide,.09)
    }
    if(low>base&&!step){
      panel(wall,base,low,0,1,0)
      // A continuous vertical pier with a few tall belfry openings.
      if(w>1.3&&low-base>9){
        const n=Math.min(5,Math.max(1,Math.floor((low-base)/12)))
        const bay=(low-base)/n
        for(let row=0;row<n;row++)lancet(base+bay*(row+.2),base+bay*(row+.86),.205)
        panel(stone,base,low,0,.095,.09)
      }
      panel(stone,low-Math.min(trim,low-base),low,0,1,.13)
    }
    const finish=step?1:.93
    for(let j=0;j<bands;j++){
      const z=low+h*finish*j/bands,t=low+h*finish*(j+1)/bands
      panel(step?wall:roof,z,t,0,1,0)
      panel(stone,z,t,0,.095,.07,1.13)
      if(w>1.1&&t-z>2&&scale(t)>.21&&(!step||t-z>4))
        lancet(z+(t-z)*.14,t-(t-z)*.16,.24)
    }
    if(step){
      panel(stone,top-trim,top,0,1,.09)
      f.quad(wall,pos(0,top),pos(1,top),[x,top,y],[x,top,y],1.13)
    }else{
      // A small faceted gilded terminal stays inside the measured peak.
      const tip=low+h*finish,cap=tip+(top-tip)*.34
      const edge=Math.min(radius*.115,.55)
      f.quad(i%2?0xdf8640:0x659e97,pos(0,tip),pos(1,tip),pos(1,cap,edge),pos(0,cap,edge),light,1.18)
      f.quad(0xffca56,pos(0,cap,edge),pos(1,cap,edge),[x,top,y],[x,top,y],light,1.46)
    }
    if(base>0)f.quad(wall,pos(0,base),pos(1,base),[x,base,y],[x,base,y],.63)
  }
  return true
}

export function lancets(g:Frame,len:number,base:number,top:number,light:number,wall:number){
  const height=top-base,n=Math.max(1,Math.round(len/6.5)),dx=len/n
  const rows=Math.min(4,Math.max(1,Math.round(height/21))),dy=height/rows
  const w=Math.min(3.7,dx*.61)
  for(let i=0;i<n;i++){
    const x=(i+.5-n/2)*dx
    const pier=Math.min(.86,dx*.19)
    for(const side of [-1,1]){
      const col=x+side*(dx-pier)*.5
      g.box(wall,col,base+height*.49,.23,pier,height*.98,.54)
      g.front(stone,col,base+height*.49,.52,pier*.39,height*.98,light*1.13)
    }
    for(let j=0;j<rows;j++){
      const a=base+j*dy+dy*.09,b=a+dy*.56,tip=b+dy*.2
      for(const [width,ink,z] of [[w+.36,stone,.14],[w,0x45394a,.18],[w*.76,0x485568,.2]]){
        const l=x-width*.5,r=x+width*.5
        g.front(ink,x,(a+b)*.5,z,width,b-a,light)
        g.quad(ink,[l,b,z],[r,b,z],[x,tip,z],[x,tip,z],light)
      }
      for(const u of [-.15,.15])g.front(wall,x+u*w,(a+b)*.5,.24,.145,b-a,light)
      g.front(stone,x,a,.26,w+.38,.42,light)
      g.front(wall,x,a+dy*.36,.25,w,.17,light)
      // Small panes in the head of the window, sized to the bay.
      const y=b+dy*.055,d=Math.min(.58,w*.21)
      g.quad((i+j)%2?0xdd8659:0x52b4ae,[x-d,y,.25],[x,y+d,.25],[x+d,y,.25],[x,y-d,.25],light*1.6)
    }
  }
}

// Castle outlines seldom identify individual windows. Keep the mapped
// silhouette and use recessed openings and a heavier stone plinth.
export function keepFace(g:Frame,len:number,base:number,top:number,light:number){
  const h=top-base,n=Math.max(1,Math.round(len/5)),dx=len/n
  const rows=Math.min(5,Math.max(1,Math.floor(h/7)))
  g.front(0x998a7b,0,base+.12*h,.04,len,h*.24,light)
  for(let j=0;j<rows;j++){
    const y=base+h*(.27+.73*(j+.5)/rows)
    for(let i=0;i<n;i++)g.front(0x473f45,dx*(i+.5-n/2),y,.08,Math.min(.95,dx*.24),Math.min(h*.33/rows,2),light)
  }
  g.front(0xffedd3,0,top-.08*h,.12,len,Math.min(.09*h,1),light)
}

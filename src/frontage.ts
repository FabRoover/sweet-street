import type {Town,Point} from '../shared/types'
import type {Frame} from './town-geometry'
import type {Architecture} from './architecture'
import {districtStyle,roofHeight} from './architecture'
import {laneWidth} from './streets'

type Lane={a:Point;c:number;s:number;len:number;radius:number;shops:boolean}
const shops=/^(portobello road|long acre|strand|james street|floral street|neal street|southampton street|tavistock street|catherine street|bow street|maiden lane|wellington street|the piazza|king street)$/i
export function frontages(town:Town){
  const district=districtStyle(town)
  // Bucket streets once. Select a facade only when a parallel street
  // actually runs in front of it, avoiding party walls and garden sheds.
  const buckets=new Map<number,Lane[]>()
  const cell=(x:number)=>Math.floor(x/30)
  for(const e of town.edges){
    if(e.kind==='path'&&!e.name)continue
    const a=town.nodes[e.a],b=town.nodes[e.b],x=b.x-a.x,z=b.y-a.y,len=Math.hypot(x,z)
    if(len<1)continue
    const lane={a,c:x/len,s:z/len,len,radius:laneWidth(e.width)/2,
      shops:district==='london'&&shops.test(e.name??'')}
    for(let u=cell(Math.min(a.x,b.x)-19);u<=cell(Math.max(a.x,b.x)+19);u++){
      for(let v=cell(Math.min(a.y,b.y)-19);v<=cell(Math.max(a.y,b.y)+19);v++){
        const key=128*u+v,arr=buckets.get(key)??[]
        arr.push(lane);buckets.set(key,arr)
      }
    }
  }
  return (g:Frame,len:number,profile:Architecture,kind?:string)=>{
    if(len<4||profile.base>0||profile.site||profile.eave<5)return
    if(profile.style!=='standard'&&!(kind==='museum'&&profile.perimeter))return
    if(district==='paris'&&len>=5&&profile.levels>=3&&profile.levels<=9&&
       !/^(industrial|garage|warehouse|school|tower)$/.test(kind??''))return 'balcony'
    const row=buckets.get(cell(g.x)*128+cell(g.z))
    if(!row)return
    let best=19,street:Lane|undefined
    for(const lane of row){
      if(Math.abs(lane.c*g.c+lane.s*g.s)<.81)continue
      const x=lane.a.x-g.x,z=lane.a.y-g.z
      const t=Math.max(0,Math.min(lane.len,-x*lane.c-z*lane.s))
      const u=x+lane.c*t,v=z+lane.s*t,d=v*g.c-u*g.s
      if(d<lane.radius-.65||d>=best||Math.abs(u*g.c+v*g.s)>Math.min(6,len/2))continue
      street=lane;best=d
    }
    if(!street)return
    if((kind==='retail'||(street.shops&&!kind&&profile.eave>=6))&&len<36)return 'shop'
    if(kind&&!/^(residential|house|detached|terrace|apartments|hotel)$/.test(kind))return
    if((len<=11||len<52&&profile.eave<15)&&profile.eave>=6&&profile.eave<19&&
      (district==='london'||kind==='terrace'))return 'terrace'
    if(profile.levels>=3&&profile.levels<=9&&
      (district==='paris'||district==='barcelona'))return 'balcony'
  }
}

export type Accent=ReturnType<ReturnType<typeof frontages>>
const stone=0xffefcf
export function shop(g:Frame,width:number,dy:number,light:number){
  const ink=[0x237572,0x993e4e,0x334676,0xb34f32][Math.round(width*3)%4]
  const w=width-.4,h=Math.min(3.8,Math.max(2.3,dy))
  g.front(ink,0,h*.49,.09,w,h*.98,light)
  g.front(0x325b6f,0,h*.48,.14,w-.53,h*.68,light)
  g.front(0x8ed6ce,0,h*.6,.16,w-.53,h*.39,light)
  const n=Math.ceil(w/2.4)
  for(let i=1;i<n;i++)g.front(ink,w*(i/n-.5),h*.47,.19,.18,h*.86,light)
  g.front(0x382e43,-w*.26,h*.37,.21,1.45,h*.74,light)
  g.front(0x9ad1d9,-w*.26,h*.47,.23,1.08,h*.46,light)
  // Striped fabric awning and a folded valance.
  const count=Math.min(27,Math.ceil(w/.66)|1)
  for(let i=0;i<count;i++){
    const x=w*(i/count-.5),y=x+w/count,col=i%2?stone:ink
    g.quad(col,[x,h,.04],[y,h,.04],[y,h-.55,1.08],[x,h-.55,1.08],.96,1.25)
    g.front(col,(x+y)*.5,h-.675,1.08,y-x,.27,light)
  }
}

export function terrace(g:Frame,len:number,dy:number,light:number){
  const w=Math.min(3.7,len*.51),x=len*.16,h=dy*.89
  const ink=0x425b69
  // A painted door, fanlight and a projecting three-sided bay.
  const door=-len*.29,d=Math.min(1.4,len*.24)
  g.front(stone,door,h*.5,.05,d+.37,h,light)
  g.front([0x254461,0x8d3f36,0x356961,0x383349][Math.round(2*len)%4],door,h*.46,.08,d,h*.92,light)
  g.front(0xa9e4dd,door,h*.82,.11,d-.2,h*.17,light)
  g.front(0xf7cb75,door+d*.31,h*.39,.12,.15,.15)
  const side=w*.25
  for(const k of [-1,0,1]){
    const panel=g.shift(x+k*.36*w,k?.36:.72,k*-.68)
    const width=k?Math.hypot(.25*w,.72):2*side
    panel.front(stone,0,h*.5,.05,width+.08,h,light)
    panel.front(ink,0,h*.55,.092,width-.21,h*.68,light)
    panel.front(0x99dbdc,0,h*.65,.12,width-.28,h*.36,light)
    panel.front(stone,0,h*.65,.14,.09,h*.52,light)
  }
  g.box(stone,x,h,.34,w+.12,.17,.94)
  g.box(0x64677e,x,h+.14,.34,w+.2,.11,1.02)
}

export function rail(g:Frame,len:number,y:number,light:number){
  g.box(stone,0,y,.56,len,.39,1.4)
  g.front(0x282739,0,y+1.21,1.26,len,.31,light)
  g.front(0x282739,0,y+.36,1.26,len,.19,light)
  const n=Math.min(88,Math.ceil(len/.84))
  for(let i=0;i<=n;i++)g.front(0x373448,len*(i/n-.5),y+.77,1.26,.23,1,light)
}

// Place dormers on real outside edges of the roof box, never floating
// above an inner courtyard or in the middle of a stepped outline.
export function dormers(g:Frame,len:number,p:Architecture){
  if(len<7||p.top-p.eave<2.2)return
  const {axis:{c,s,u0,u1,v0,v1},eave}=p
  const u=g.x*c+g.z*s,v=g.z*c-g.x*s
  const parallel=Math.abs(g.c*c+g.s*s)>.997&&Math.min(v-v0,v1-v)<.35
  const across=Math.abs(g.c*s-g.s*c)>.997&&Math.min(u-u0,u1-u)<.35
  if(!p.perimeter&&!parallel&&!across)return
  const count=Math.min(22,Math.floor(len/4.3)),step=(len-2)/count
  for(let i=0;i<count;i++){
    const x=step*(i+.5-count/2)
    g.box(0xf3e8d0,x,eave+1.07,-.56,1.88,2.16,1.57)
    g.front(0x2c465c,x,eave+1.07,.258,1.24,1.59)
    g.front(0x95cede,x,eave+1.24,.284,1.02,.72)
    g.box(0x394760,x,eave+2.14,-.56,2.18,.25,2.04)
    g.front(0xd0dadf,x,eave+2.25,.49,2.2,.19)
  }
}

export function chimney(f:Frame,p:Architecture,ring:Point[]){
  const {axis:{c,s,u0,u1,v0,v1},steps}=p
  if(steps?.length||u1-u0<7||v1-v0<4||u1-u0>24||v1-v0>12)return
  const u=u0+(u1-u0)*.32,v=v0+1.1
  const x=c*u-s*v,z=u*s+c*v
  // Test the chimney base against the mapped polygon, including L-shaped
  // terraces. Courtyards and overlapping roof parts are excluded upstream.
  let inside=false,a=ring[ring.length-1]
  for(const b of ring){
    if((a.y>z)!==(b.y>z)&&x<a.x+(b.x-a.x)*(z-a.y)/(b.y-a.y))inside=!inside
    a=b
  }
  if(!inside)return
  const top=roofHeight(p,{x,y:z})+1.12,stack=f.shift(x,z,Math.atan2(s,c))
  stack.box(0xb86849,0,top-.94,0,1.52,1.88,.73)
  stack.box(0xebbd8e,0,top,0,1.7,.17,.91)
  for(const t of [-.41,.41])stack.box(0x994f40,t,top+.4,0,.42,.67,.45)
}

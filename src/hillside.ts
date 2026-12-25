import type {Point,Town} from '../shared/types'
import type {XYZ} from './town-geometry'
import {relief,type Relief} from './relief'
import {at,type Strip} from './paving'

export type Face={ink:number;points:[XYZ,XYZ,XYZ,XYZ];light:number;top:number}
type Painter=(face:Face)=>void

// A continuous light field sampled at survey vertices avoids arbitrary
// triangle seams. Concave folds stay a little cooler than exposed ridges.
export function sunlight({height,cells,step}:Relief,r:number){
  const n=cells+1,lights=new Float32Array(n*n)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=i*step-r,z=j*step-r
    const l=height(x-step,z),u=height(x,z-step),rr=height(x+step,z),b=height(x,z+step)
    const dx=(rr-l)/2/step,dz=(b-u)/2/step
    const bowl=(l+rr+u+b-4*height(x,z))/step
    const light=(1+.94*dx-.83*dz)/Math.hypot(1,dx,dz)-.25*bowl
    lights[i+j*n]=Math.min(1.29,Math.max(.52,light))
  }
  return (x:number,z:number)=>{
    const u=Math.max(0,Math.min(cells,(x+r)/step)),v=Math.max(0,Math.min(cells,(z+r)/step))
    const i=Math.min(cells-1,Math.floor(u)),j=Math.min(cells-1,Math.floor(v)),k=j*n+i
    return (lights[k]*(i+1-u)+lights[k+1]*(u-i))*(j+1-v)+
      (lights[k+n]*(i+1-u)+lights[k+n+1]*(u-i))*(v-j)
  }
}

type Datum={x:number;z:number;level:number;exposed:boolean}
const sites=new WeakMap<Town,Map<string,Datum>>()
const siteKey=(x:number,z:number)=>x+','+z
// Use the same anchor as District.anchor, including multipart structures.
// Neighbours on a steep street each get a horizontal foundation. Large
// landmarks retain their shared datum and open archways.
function parcel(town:Town,i:number){
  const key=town.buildingInfo?.[i]?.group??i
  const ring=town.buildings[key]??town.buildings[i]
  let x=0,z=0
  for(const p of ring){x+=p.x;z+=p.y}
  return {x:x/ring.length,z:z/ring.length,ring}
}
export function pads(town:Town){
  let map=sites.get(town)
  if(map)return map
  map=new Map()
  const {height,cells}=relief(town)
  if(cells)for(const [i,part] of (town.buildings??[]).entries()){
    if(part.length<3)continue
    const {x,z,ring}=parcel(town,i),key=siteKey(x,z)
    if(map.has(key))continue
    const original=height(x,z)
    let high=original,low=original,radius=0
    for(const p of ring){
      const y=height(p.x,p.y)
      high=Math.max(high,y);low=Math.min(low,y)
      radius=Math.max(radius,Math.hypot(p.x-x,p.y-z))
    }
    const info=town.buildingInfo?.[i]
    const exposed=radius<45&&high-low>.22&&info?.landmark==null&&
      !/arch|bridge|tower|roof|canopy|entrance|shelter/i.test(info?.kind??'')
    map.set(key,{x,z,exposed,level:exposed?Math.min(high,original+3.2):original})
  }
  sites.set(town,map)
  return map
}
export function padAt(town:Town,x:number,z:number){
  return pads(town).get(siteKey(x,z))
}
export function padFor(town:Town,i:number){
  const {x,z}=parcel(town,i)
  return padAt(town,x,z)
}
const xyz=(p:Point,h:number):XYZ=>[p.x,h,p.y]
const tint=(c:number,s:number)=>.8+.2*(.63*s+.77*c)

// Build only exposed masonry. Every segment follows the actual outline,
// including the downhill side of a courtyard. The thin sill stays level.
function foundations(town:Town,surface:Relief,paint:Painter){
  const {at:h}=surface
  for(const [i,part] of town.buildings.entries()){
    const info=town.buildingInfo?.[i]
    if(part.length<3||info?.base)continue
    const pad=padFor(town,i)
    if(!pad?.exposed)continue
    const {level}=pad
    for(const ring of [part,...info?.holes??[]])for(const [j,p] of ring.entries()){
      const q=ring[(j+1)%ring.length],dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy)
      if(len<.1)continue
      const light=tint(dx/len,dy/len)
      const n=Math.max(1,Math.ceil(len/3.5))
      let a=p,ha=h(a)
      for(let k=1;k<=n;k++){
        const b={x:p.x+dx*k/n,y:p.y+dy*k/n},hb=h(b)
        if(level>Math.min(ha,hb)+.01){
          const ink=k%2?0xb5927b:0xbf9b82
          paint({ink,points:[xyz(a,ha-.16),xyz(b,hb-.16),xyz(b,level),xyz(a,level)],light:light*.64,top:light})
          if(level>Math.min(ha,hb)+.55){
            const c=.045*dy/len,s=-.045*dx/len
            const l={x:a.x+c,y:a.y+s},r={x:b.x+c,y:b.y+s}
            paint({ink:0xffe4af,points:[xyz(l,level-.27),xyz(r,level-.27),xyz(r,level),xyz(l,level)],light:light*.9,top:1})
            if(level>Math.max(ha,hb)+2&&len/n>2.2){
              const pane=(left:number,right:number,base:number,cap:number,ink:number,d:number)=>{
                const post=(t:number)=>({x:a.x+dx*t/n+c*d,y:a.y+dy*t/n+s*d})
                const u=post(left),v=post(right)
                paint({ink,points:[xyz(u,level-base),xyz(v,level-base),xyz(v,level-cap),xyz(u,level-cap)],light,top:1})
              }
              pane(.26,.74,1.68,.6,0xf4d3a6,1)
              pane(.3,.7,1.55,.72,0x40627a,2)
              pane(.48,.52,1.58,.68,0xe2bf9d,3)
            }
          }
        }
        a=b;ha=hb
      }
    }
  }
}

// Retain the playable surface and both outlines. On a hillside the upper
// side cuts into the bank. The lower side gets a short terrace and coping.
// A junction or another lane always takes priority over a retaining wall.
function near(p:Point,q:Strip,pad:number){
  const dx=p.x-q.a.x,dy=p.y-q.a.y,t=Math.min(q.len,Math.max(0,dx*q.c+dy*q.s))
  return (dx-q.c*t)**2+(dy-q.s*t)**2<(q.width*.5+pad)**2
}
function banks(paths:Strip[],surface:Relief,paint:Painter){
  const {at:h}=surface
  for(const path of paths){
    if(path.road!=null||path.len<9)continue
    const n=Math.ceil(path.len/3.35),half=path.width/2+.93
    for(const side of [1,-1]){
      const margin=(u:number,d=0)=>at(path,u,(half+d)*side)
      const profile=(u:number)=>{
        const p=margin(u),a=h(p),b=h(margin(u,3.6))
        return {u,rise:b-a}
      }
      let l=profile(0)
      for(let i=1;i<=n;i++){
        const r=profile(path.len*i/n),a=l
        l=r
        if(a.rise*r.rise<0||Math.min(Math.abs(a.rise),Math.abs(r.rise))<.48)continue
        const uphill=a.rise>0,mid=margin((a.u+r.u)/2,1)
        if(paths.some(q=>q!==path&&q.road==null&&near(mid,q,2.9)))continue
        const wall=(u:number,rise:number)=>{
          const h0=h(margin(u))
          const p=margin(u,uphill?0:2.1),q=margin(u,uphill?2.1:0)
          const low=h(p)-.15,high=h0+(uphill?rise*.83:.21)
          return {low:xyz(p,low),lip:xyz(p,high-.22),high:xyz(p,high),bank:xyz(q,uphill?h(q)+.08:high)}
        }
        const x=wall(a.u,a.rise),y=wall(r.u,r.rise)
        paint({ink:i%2?0xbf9473:0xc79e80,points:[x.low,y.low,y.lip,x.lip],light:.54,top:.89})
        paint({ink:0xfde6b4,points:[x.lip,y.lip,y.high,x.high],light:.85,top:1})
        paint({ink:uphill?0x84c569:0xe8c190,points:[x.high,y.high,y.bank,x.bank],light:1,top:.93})
      }
    }
  }
}

function staircases(paths:Strip[],surface:Relief,paint:Painter){
  for(const p of paths){
    if(p.road!=null||!(p.e.surface==='steps'||p.e.kind==='path'&&p.e.width===1.9))continue
    const length=p.len-1.6
    if(length<1.5)continue
    const n=Math.ceil(length/1.25),w=p.core*.48
    for(let i=0;i<n;i++){
      const u=.8+i*length/n,v=.8+(i+1)*length/n
      const a=surface.at(at(p,u)),b=surface.at(at(p,v))
      if(Math.abs(a-b)<.055)continue
      const centre=at(p,(u+v)*.5)
      if(paths.some(q=>q!==p&&q.road==null&&q.e.kind==='road'&&near(centre,q,1)))continue
      const lo=a<b?u:v,hi=a<b?v:u
      const tread=(side:number)=>{
        const low=at(p,lo,side),high=at(p,hi,side)
        const start=surface.at(low)+.2,end=surface.at(high)+.2
        return {low:xyz(low,start),top:xyz(low,Math.max(start,end)),end:xyz(high,end)}
      }
      const l=tread(-w),r=tread(w)
      paint({ink:0xaa6c43,points:[l.low,r.low,r.top,l.top],light:.68,top:.9})
      paint({ink:i%2?0xffdc74:0xffedaa,points:[l.top,r.top,r.end,l.end],light:1.07,top:.94})
    }
  }
}

export function hillside(town:Town,paths:Strip[],paint:Painter){
  const surface=relief(town)
  if(!surface.cells)return
  banks(paths,surface,paint)
  staircases(paths,surface,paint)
  foundations(town,surface,paint)
}

import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { District, Frame } from './town-geometry'
import { type Architecture, architecture } from './architecture'
import { gable, pitchedRoof } from './roof'
import { monument } from './landmark-models'

const ivory=0xfff7d5

function area(ring:Point[]) {
  let result=0
  for (let i=0; i<ring.length; i++) {
    const a=ring[i], b=ring[(i+1)%ring.length]
    result+=a.x*b.y-b.x*a.y
  }
  return result/2
}

// Make local copies. The walls of a courtyard face into the cut-out.
function contour(points:Point[],hole=false) {
  const ring=points.filter((p,i)=>{
    const q=points[(i+1)%points.length]
    return p.x!==q.x||p.y!==q.y
  })
  if((area(ring)<0)!==hole)ring.reverse()
  return ring
}

function slab(f:Frame,rings:Point[][],y:number,ink:number,profile?:Architecture) {
  const list=rings.map(r=>r.map(p=>new T.Vector2(p.x,p.y)))
  const triangles=T.ShapeUtils.triangulateShape(list[0],list.slice(1))
  if(profile&&profile.form!=='flat')return pitchedRoof(f,rings.flat(),triangles,profile)
  const start=f.batch.position.length/3
  let low=Infinity,high=-Infinity
  for(const p of list[0]){
    low=Math.min(low,p.x-p.y)
    high=Math.max(high,p.x-p.y)
  }
  for(const r of list)for(const p of r){
    f.vertex(p.x,y,p.y,ink,1.14-.27*(p.x-p.y-low)/(high-low||1))
  }
  for(const [i,j,k] of triangles)f.batch.index.push(start+i,start+j,start+k)
}

function shadow(world:District,g:Frame,x:number,top:number) {
  const f=new Frame(world.shade,g.x,g.z,g.c,g.s)
  const reach=Math.min(top*.37,6.5)
  const cast=Math.max(0,(-g.s*.8-g.c*.67)*reach)
  const dx=cast===0 ? 0 : (g.c*.8-g.s*.67)*reach
  const col=0x382c4d
  const i=f.vertex(-x,.082,0,col,1,.39)
  f.vertex(x,.082,0,col,1,.39)
  f.vertex(x+dx,.082,.67+cast,col,1,0)
  f.vertex(-x+dx,.082,.67+cast,col,1,0)
  f.batch.index.push(i,i+1,i+2,i,i+2,i+3)
}

// A small inward bevel follows the actual outline, including stepped roofs
// and courtyards. Limit the mitre on acute turns and very short edges.
function inset(ring:Point[],i:number,width:number) {
  const a=ring[(i+ring.length-1)%ring.length],b=ring[i],c=ring[(i+1)%ring.length]
  const u=b.x-a.x,v=b.y-a.y,w=c.x-b.x,h=c.y-b.y
  const l=Math.hypot(u,v),r=Math.hypot(w,h)
  const k=Math.min(width,l*.3,r*.3)/Math.max(.55,1+(u*w+v*h)/(l*r))
  return {x:b.x-k*(v/l+h/r),y:b.y+k*(u/l+w/r)}
}

function pilaster(g:Frame,x:number,z:number,w:number,y:number,h:number){
  g.box(0xfbedd0,x,y+h*.5,z,w*.73,h,w*.73)
  for(const k of [.04,.96])g.box(0xffefd4,x,y+h*k,z,w,h*.085,w)
}

function portico(f:Frame,{axis:{c,s,u0,u1,v0,v1},site,base}:Architecture) {
  const u=(u0+u1)/2,v=(v0+v1)/2
  const g=new Frame(f.batch,c*u-s*v,s*u+c*v,c,s)
  const church=site==='paul'
  const width=church?u1-u0:v1-v0,depth=church?v1-v0:u1-u0
  const front=church?g:g.shift(0,0,Math.PI/2)
  const count=church?4:6,y=church?.42:6
  if(church)front.box(0xd9c3a1,0,y/2,0,width,y,depth)
  for(let j=0;j<count;j++){
    const x=(width-2.55)*(j/(count-1)-.5)
    pilaster(front,x,1.17-depth*.5,church?2.04:1.81,y,base-y)
  }
}

function arc(g:Frame,x:number,y:number,z:number,w:number,h:number,ink:number,light:number){
  const r=Math.min(w*.5,h*.44),mid=y+h-r
  g.front(ink,x,(y+mid)/2,z,w,mid-y,light)
  const center=g.vertex(x,mid,z,ink,light)
  for(let i=0;i<=8;i++){
    const theta=Math.PI*i/8
    const n=g.vertex(x+w*.5*Math.cos(theta),mid+r*Math.sin(theta),z,ink,light)
    if(i)g.batch.index.push(center,n-1,n)
  }
}

function windows(g:Frame,len:number,profile:Architecture,top:number,light:number,detail:boolean){
  const {base,site,style,levels:floors}=profile
  const rise=top-base
  if(len<2.65||rise<2.28||style==='portico'||style==='vault'||site==='eiffel')return
  if(style==='glass'){
    const n=Math.max(1,Math.round(len/3.6)),dx=len/n
    g.front(0x5086a0,0,base+rise/2,.041,len-.25,rise-.3,light)
    for(let i=0;i<n;i++)g.front(0xd6eade,dx*(i+.5-n*.5),base+rise/2,.074,.19,rise,light)
    for(let i=1;i<floors;i++)g.front(0xe1f4eb,0,base+i*rise/floors,.075,len,.21,light)
    return
  }
  const market=site==='covent'
  if(market&&base>=4){
    if(profile.form==='gabled'&&len<=10){
      arc(g,0,base,.05,len*.5,rise-.14,ivory,light)
      arc(g,0,base+.06,.11,len*.41,rise-.48,0x325a61,light)
      for(const side of [-1,1])g.front(ivory,side*len*.095,base+rise*.39,.16,.23,rise*.73)
    }
    return
  }
  if((market||site==='museum'||site==='paul'||style==='opera')&&len>4.2){
    const church=site==='paul'
    const n=Math.max(1,Math.round(len/(church?6:market?5.35:5)))
    const dx=(len-.45)/n
    const w=dx*(church?.45:market?.8:.62)
    const levels=church?1:Math.max(1,Math.round(rise/6.3))
    const dy=rise/levels
    for(let i=0;i<n;i++){
      const x=dx*(i+.5-n/2)
      for(let j=0;j<levels;j++){
        const h=dy*(market?.85:church?.62:.71),low=base+dy*j+(market?.1:church?.23*dy:.12*dy)
        const glass=market?0x275a51:0x37617b
        arc(g,x,low,.047,w+.46,h+.29,ivory,light*1.29)
        arc(g,x,low+.05,.087,w,h-.05,glass,light)
        g.front(market?0x77a691:0x91bdc9,x,low+h*.37,.11,w*.81,h*.56,light*1.25)
        g.front(ivory,x,low+h*.43,.14,.115,h*.86,light)
        g.front(ivory,x,low+h*.63,.15,w,.15,light)
      }
    }
    if(market&&len>15&&rise<6){
      for(let i=0;i<=n;i++)pilaster(g,dx*(i-n*.5),.25,.81,base,rise)
    }
    return
  }
  const columns=Math.max(1,Math.min(26,Math.floor((len-.3)/(detail?3.72:4.61))))
  const dx=(len-.65)/columns,dy=(rise-.45)/floors
  const w=Math.min(2.06,dx*.53),h=Math.min(2.15,dy*.56)
  const door=base<.15&&columns>=3&&len>=9&&len<33?Math.floor((columns-1)/2):-1
  const tint=g.light(0,.42,1)
  for(let j=0;j<columns;j++){
    const x=dx*(j+.5-columns/2)
    for(let i=0;i<floors;i++){
      const y=base+dy*(i+.55)
      if(j===door&&!i){
        const bh=Math.min(dy*.91,2.85)
        g.front(ivory,x,bh*.5,.042,w+.42,bh,light*1.23)
        g.front(0x426680,x,bh*.45,.064,w,bh*.91,light)
        g.front(0x92d6d7,x,bh*.7,.085,w*.7,bh*.21,tint)
        g.front(0xffc14f,x+w*.28,bh*.39,.101,.21,.18)
      }else{
        g.front(ivory,x,y,.036,w+.36,h+.35,light*1.24)
        g.quad(0x5087a3,[x-w/2,y-h/2,.065],[x+w/2,y-h/2,.065],
          [x+w/2,y+h/2,.065],[x-w/2,y+h/2,.065],tint*1.83,tint*.49)
        if(detail)g.front(0xe1f9ed,x,y+h*.18,.096,w,.14,tint)
      }
    }
  }
}

// The survey stores measured upper decks in the same local coordinates as
// the roof ridge. Low housings get a metal lip, full storeys share the facade.
function upperDecks(f:Frame,profile:Architecture,cornice:number) {
  const {axis:{c,s},roof,wall,steps}=profile
  if(!steps)return
  for(const [u,v,w,d,h] of steps){
    const g=new Frame(f.batch,c*u-s*v,s*u+c*v,c,s)
    const rise=h-cornice,full=rise>=3.7&&w*d>=22
    const lip=Math.min(.21,rise*.18)
    g.box(full?wall:roof,0,cornice+(rise-lip)*.5,0,w,rise-lip,d,.72)
    g.box(roof,0,h-.5*lip,0,w+.15,lip,d+.15)
    const x=w*.5,z=d*.5
    g.quad(roof,[-x,h+.025,-z],[x,h+.025,-z],[x,h+.025,z],[-x,h+.025,z],1.32,1.08)
    if(full){
      const upper={...profile,base:cornice,levels:Math.max(1,Math.round(rise/3.45))}
      for(const face of [g.shift(0,z),g.shift(0,-z,Math.PI),g.shift(x,0,-Math.PI/2),g.shift(-x,0,Math.PI/2)]){
        if(.9*face.c-.44*face.s<=0)continue
        windows(face,Math.abs(face.c*c+face.s*s)>.5?w:d,upper,h-lip,face.light(0,.42,1),false)
      }
    }
  }
}

export function buildings(world:District,town:Town) {
  const r=town.radius
  for(let i=0; i<town.buildings.length; i++) {
    const ring=contour(town.buildings[i])
    if(ring.length<3||area(ring)<.01)continue
    const info=town.buildingInfo?.[i]
    const holes=(info?.holes??[]).map(h=>contour(h,true)).filter(h=>h.length>=3)
    const rings=[ring,...holes]
    const profile=architecture(town,i)
    const {base,top,eave,wall,roof,form}=profile
    if(monument(world,town,i,profile))continue
    const f=world.building(ring[0].x,ring[0].y)
    if(profile.style==='portico')portico(f,profile)
    const bevel=form==='flat'?Math.min(.51,(top-base)*.15):0
    const cornice=eave-bevel
    slab(f,rings,cornice+.024,roof,profile)
    upperDecks(f,profile,cornice)
    if(base>.05)slab(f,rings,base,wall)
    for(const boundary of rings)for(const [j,a] of boundary.entries()){
      const b=boundary[(j+1)%boundary.length]
      // An edge introduced by clipping the map is not a real facade.
      if((a.x===b.x&&Math.abs(a.x)===r)||(a.y===b.y&&Math.abs(a.y)===r)) continue
      const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
      if(len<.001)continue
      const g=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,-dx/len,-dz/len)
      const x=len*.5, light=g.light(0,.24,1)
      g.quad(wall,[-x,base,0],[x,base,0],[x,cornice,0],[-x,cornice,0],light*.65,light*1.21)
      if(form==='flat'){
        const p=inset(boundary,j,.67),q=inset(boundary,(j+1)%boundary.length,.67)
        f.quad(roof,[a.x,top,a.y],[b.x,top,b.y],[q.x,cornice+.03,q.y],[p.x,cornice+.03,p.y],
          1.31,.62)
        g.front(roof,0,top-.5*bevel,0,len,bevel,light)
      }else gable(f,a,b,profile,light)
      if(.44*dz-.9*dx>.01*len){
        const h=Math.min(.36,(cornice-base)*.23)
        g.front(profile.site==='eiffel'?0xd79e73:ivory,0,cornice-h*.5,.034,len,h,light*1.4)
        if(len>=6&&cornice-base>3&&profile.site!=='eiffel'){
          g.front(ivory,0,base+.23,.024,len,.26,light*.84)
          for(const u of [-1,1])g.front(ivory,u*(x-.125),(base+cornice)*.5,.022,.24,cornice-base,light)
        }
        windows(g,len,profile,cornice,light,town.buildings.length<700)
      }
      if(base<.55)shadow(world,g,x,top)
    }
  }
}

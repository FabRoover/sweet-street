import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { District, Frame } from './town-geometry'

const roofs=[0xde8268,0xce7473,0x6899b4,0x7486b3,0x8379a6]
const walls=[0xffeabd,0xffd8bc,0xfff0cc,0xd4eed9,0xe2e1da]
const ivory=0xfff7d5
const elevation=(h:number)=>h<=25 ? h : 25+25*(1-Math.exp(-(h-25)/25))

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

function slab(f:Frame,rings:Point[][],y:number,ink:number) {
  const list=rings.map(r=>r.map(p=>new T.Vector2(p.x,p.y)))
  const triangles=T.ShapeUtils.triangulateShape(list[0],list.slice(1))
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

// Neither tile order nor the search origin influences a building's finish.
// A light stone tint subdues extreme mapped colours while preserving them.
function facade(stone:number,colour:number|undefined) {
  if(colour==null)return stone
  const mix=(shift:number)=>Math.round(.25*((colour>>shift)&255)+.75*((stone>>shift)&255))
  return (mix(16)<<16)|(mix(8)<<8)|mix(0)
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

function windows(g:Frame,len:number,base:number,top:number,light:number,detail:boolean){
  const rise=top-base
  if(len<2.65||rise<2.28)return
  const floors=Math.max(1,Math.min(7,Math.round(rise/3.45)))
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

export function buildings(world:District,town:Town) {
  const r=town.radius
  for(let i=0; i<town.buildings.length; i++) {
    const ring=contour(town.buildings[i])
    if(ring.length<3||area(ring)<.01)continue
    const info=town.buildingInfo?.[i]
    const holes=(info?.holes??[]).map(h=>contour(h,true)).filter(h=>h.length>=3)
    const rings=[ring,...holes]
    const raw=info?.height||2.5
    const top=elevation(Math.max(raw,.5))
    const base=Math.max(0,Math.min(top-.05,elevation(info?.base||0)))
    const tone=raw<=6?0:raw<=12?1:raw<=18?2:raw<=25?3:4
    const wall=facade(walls[tone],info?.colour), roof=roofs[tone]
    const f=world.building(ring[0].x,ring[0].y)
    const bevel=Math.min(.51,(top-base)*.15)
    const cornice=top-bevel
    slab(f,rings,cornice+.024,roof)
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
      const p=inset(boundary,j,.67),q=inset(boundary,(j+1)%boundary.length,.67)
      f.quad(roof,[a.x,top,a.y],[b.x,top,b.y],[q.x,cornice+.03,q.y],[p.x,cornice+.03,p.y],
        1.31,.62)
      g.front(roof,0,top-.5*bevel,0,len,bevel,light)
      if(.44*dz-.9*dx>.01*len){
        const h=Math.min(.36,(cornice-base)*.23)
        g.front(ivory,0,cornice-h*.5,.034,len,h,light*1.4)
        if(len>=6&&cornice-base>3){
          g.front(ivory,0,base+.23,.024,len,.26,light*.84)
          for(const u of [-1,1])g.front(ivory,u*(x-.125),(base+cornice)*.5,.022,.24,cornice-base,light)
        }
        windows(g,len,base,cornice,light,town.buildings.length<700)
      }
      if(base<.55)shadow(world,g,x,top)
    }
  }
}

import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { District, Frame } from './town-geometry'

const stone=0xeadbc4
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
  for(const r of list)for(const p of r)f.vertex(p.x,y,p.y,ink)
  for(const [i,j,k] of triangles)f.batch.index.push(start+i,start+j,start+k)
}

function shadow(world:District,g:Frame,x:number,top:number) {
  const f=new Frame(world.shade,g.x,g.z,g.c,g.s)
  const reach=Math.min(top*.31,5.8)
  const cast=Math.max(0,(-g.s*.8-g.c*.67)*reach)
  const dx=cast===0 ? 0 : (g.c*.8-g.s*.67)*reach
  const col=0x382c4d
  const i=f.vertex(-x,.082,0,col,1,.22)
  f.vertex(x,.082,0,col,1,.22)
  f.vertex(x+dx,.082,.67+cast,col,1,0)
  f.vertex(-x+dx,.082,.67+cast,col,1,0)
  f.batch.index.push(i,i+1,i+2,i,i+2,i+3)
}

// Neither tile order nor the search origin influences a building's finish.
// A light stone tint subdues extreme mapped colours while preserving them.
function facade(colour:number|undefined) {
  if(colour==null)return stone
  const mix=(shift:number)=>Math.round(.62*((colour>>shift)&255)+.38*((stone>>shift)&255))
  return (mix(16)<<16)|(mix(8)<<8)|mix(0)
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
    const wall=facade(info?.colour), roof=raw>15 ? 0xa6aeba : 0xadb4be
    const f=world.building(ring[0].x,ring[0].y)
    slab(f,rings,top,roof)
    if(base>.05)slab(f,rings,base,wall)
    for(const boundary of rings)for(const [j,a] of boundary.entries()){
      const b=boundary[(j+1)%boundary.length]
      // An edge introduced by clipping the map is not a real facade.
      if((a.x===b.x&&Math.abs(a.x)===r)||(a.y===b.y&&Math.abs(a.y)===r)) continue
      const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
      if(len<.001)continue
      const g=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,-dx/len,-dz/len)
      const x=len*.5, light=g.light(0,.24,1)
      g.quad(wall,[-x,base,0],[x,base,0],[x,top,0],[-x,top,0],light*.76,light*1.13)
      if(base<.55)shadow(world,g,x,top)
    }
  }
}

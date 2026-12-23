import * as T from 'three'
import type { Town,Point } from '../shared/types'
import { District, Frame } from './town-geometry'

const tiles = [0xe66a52,0xd98163,0xe29c63,0xab6c78,0x8188ac,0x6597a5,0xcf7378,0x8884af]
const stucco = [0xffe9bf,0xfff8cf,0xffdaa5,0xffefd3,0xfcc9be,0xc3e9de,0xffedb3]
const glass = [0x559ab6,0x608eaf,0x447f99,0x64a2ab,0x6998be]
const ivory = 0xfff6d9
const elevation = (h:number) => h<=10 ? h : 10 + 17*(1-Math.exp(-(h-10)/17))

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
  if((area(ring)<0)!==hole) ring.reverse()
  return ring
}

type Side={a:Point;b:Point;c:number;s:number;len:number}
function sides(ring:Point[]):Side[] {
  return ring.map((a,i)=>{
    const b=ring[(i+1)%ring.length], dx=b.x-a.x, dz=b.y-a.y
    const len=Math.hypot(dx,dz)
    return {a,b,c:dx/len,s:dz/len,len}
  })
}

// The hipped roof of a simple convex building consists of one plane per
// edge. Intersect the planes to find the ridges, keeping the actual eaves.
function hips(ring:Point[],wall:Side[]) {
  if(ring.length>9) return
  const dist=(p:Point,e:Side)=>e.c*(p.y-e.a.y)-e.s*(p.x-e.a.x)
  if(wall.some(e=>ring.some(p=>dist(p,e)<-.001)))return
  let peak=0
  const faces=wall.map(e=>{
    let face=ring
    for(const other of wall) {
      if(e===other||!face.length)continue
      const next:Point[]=[]
      let a=face[face.length-1], da=dist(a,e)-dist(a,other)
      for(const b of face) {
        const db=dist(b,e)-dist(b,other)
        if((da>0)!==(db>0)){
          const t=da/(da-db)
          next.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})
        }
        if(db<=0) next.push(b)
        a=b; da=db
      }
      face=next
    }
    return {e,vertices:face.map(p=>{
      const h=Math.max(0,dist(p,e))
      peak=Math.max(peak,h)
      return {...p,h}
    })}
  })
  return peak>1 ? {faces,peak}:undefined
}

function slab(f:Frame, rings:Point[][], y:number, ink:number) {
  const list=rings.map(r=>r.map(p=>new T.Vector2(p.x,p.y)))
  const triangles=T.ShapeUtils.triangulateShape(list[0],list.slice(1))
  const start=f.batch.position.length/3
  let min=Infinity,max=-Infinity
  for(const p of list[0]){
    min=Math.min(min,p.x-p.y)
    max=Math.max(max,p.x-p.y)
  }
  for(const r of list) for(const p of r) f.vertex(p.x,y,p.y,ink,
    1.1-.23*(p.x-p.y-min)/(max-min||1))
  for(const [i,j,k] of triangles) f.batch.index.push(start+i,start+j,start+k)
}

function shadow(world:District,side:Side,top:number) {
  const {a,b,len,c,s}=side
  const f=new Frame(world.shade,(a.x+b.x)/2,(a.y+b.y)/2,-c,-s)
  const reach=Math.min(top*.32,4.5)
  const cast=Math.max(0,(s*.8+c*.67)*reach)
  const dx=cast===0 ? 0 : (-c*.8+s*.67)*reach
  const x=len*.5, col=0x382c4d
  const i=f.vertex(-x,.082,0,col,1,.33)
  f.vertex(x,.082,0,col,1,.33)
  f.vertex(x+dx,.082,.69+cast,col,1,0)
  f.vertex(-x+dx,.082,.69+cast,col,1,0)
  f.batch.index.push(i,i+1,i+2,i,i+2,i+3)
}

function facade(f:Frame, e:Side, floor:number, top:number, wall:number, roof:number, flat:boolean, detail:number, glazing:number) {
  const {a,b,c,s,len}=e
  const g=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,-c,-s)
  const light=g.light(0,.13,1), rise=top-floor, half=len/2
  const cornice=Math.min(.46,rise*.16)
  g.quad(wall,[-half,floor,0],[half,floor,0],[half,top,0],[-half,top,0],light*.65,light*1.12)
  if(flat) {
    // A low parapet and a sunlit coping follow every exterior and courtyard wall.
    const w=Math.min(.66,len*.16)
    g.quad(roof,[-half,top+.032,0],[half,top+.032,0],[half,top+.032,-w],[-half,top+.032,-w],
      .46,.87)
    g.quad(roof,[-half,top+.061,0],[half,top+.061,0],[half,top+.061,-w*.51],[-half,top+.061,-w*.51],
      1.42,1.19)
  }
  // The fixed isometric view only sees the south-east facing elevations.
  if(.44*s-.9*c<.02)return
  g.front(ivory,0,top-cornice*.5,.023,len,cornice,light*1.24)
  g.front(roof,0,top-cornice*.17,.046,len,Math.min(.18,cornice*.4),light)
  if(len<2.65||rise<2.2)return
  if(len>7){
    g.front(ivory,0,floor+.21,.024,len,.34,light*.83)
    for(const side of [-1,1])g.front(ivory,side*(half-.135),floor+rise*.5,.023,.27,rise,light)
  }
  const floors=Math.min(7,Math.max(1,Math.round((rise-cornice)/3.15)))
  const cols=Math.min(24,Math.max(1,Math.floor((len-.29)/detail)))
  const dy=(rise-cornice)/floors, dx=(len-.35)/cols
  const w=Math.min(2.05,dx*.55),h=dy*.55
  for(let i=0; i<floors; i++)for(let j=0; j<cols; j++){
    const x=-half+.175+(j+.5)*dx, y=floor+dy*(i+.51)
    g.front(ivory,x,y,.037,w+.29,h+.3,light*1.19)
    g.quad(glazing,[x-w/2,y-h/2,.058],[x+w/2,y-h/2,.058],
      [x+w/2,y+h/2,.058],[x-w/2,y+h/2,.058],light*1.93,light*.39)
    if(detail<4.4)g.front(0xd2f2ed,x,y+.21*h,.079,w,.125,light)
  }
}

export function buildings(world:District,town:Town) {
  const spacing=town.buildings.length>650 ? 4.7 : 3.41
  for(let i=0; i<town.buildings.length; i++) {
    const ring=contour(town.buildings[i]),size=area(ring)
    if(ring.length<3||size<.01)continue
    const info=town.buildingInfo?.[i]
    const holes=(info?.holes??[]).map(r=>contour(r,true)).filter(r=>r.length>=3)
    const rings=[ring,...holes], outline=sides(ring)
    const raw=info?.height || (size<45 ? 5.7 : size<160 ? 8.6 : 10.1)
    const height=elevation(Math.max(raw,.5)), base=Math.max(0,Math.min(height-.35,elevation(info?.base||0)))
    const k=i*23+Math.floor(Math.abs(ring[0].x*7+ring[0].y*3))
    const wall=info?.colour??stucco[k%stucco.length], roof=tiles[k%tiles.length]
    const f=world.building(ring[0].x,ring[0].y)
    const hip=!holes.length&&size<550&&height-base>3.8&&raw<17 ? hips(ring,outline) : undefined
    const lift=hip ? Math.min(2.25,(height-base)*.28,hip.peak*.39):0
    const top=height-lift
    if(hip){
      for(const {e,vertices} of hip.faces){
        const start=f.batch.position.length/3
        const light=f.light(e.s*.43,.91,-e.c*.43)
        for(const p of vertices){
          const t=p.h/hip.peak
          f.vertex(p.x,top+t*lift,p.y,roof,light*(.84+t*.28))
        }
        for(let j=2;j<vertices.length;j++) f.batch.index.push(start,start+j-1,start+j)
      }
    } else {
      slab(f,rings,top,roof)
    }
    if(base>.05)slab(f,rings,base,wall)
    for(const e of [...outline,...holes.flatMap(sides)]){
      facade(f,e,base,top,wall,roof,!hip,spacing,glass[k%glass.length])
      if(base<.55)shadow(world,e,top)
    }
  }
}

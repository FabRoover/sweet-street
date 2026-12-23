import * as T from 'three'
import type { Point, Town } from '../shared/types'
import { District, Frame } from './town-geometry'
import { house, tree, shrub, lantern, bench } from './town-details'

const { sin, cos, PI } = Math

function contains(x:number, z:number, ring:Point[]) {
  let odd = false
  for(let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const a=ring[j], b=ring[i]
    if ((a.y>z)!==(b.y>z) && x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x) odd=!odd
  }
  return odd
}

function polygon(f:Frame, ring: Point[], ink:number, y:number) {
  if (ring.length<3) return
  const triangles = T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(p.x,p.y)),[])
  const start = f.batch.position.length/3
  for(const p of ring) f.vertex(p.x,y,p.y,ink)
  for(const [i,j,k] of triangles) f.batch.index.push(start+i,start+j,start+k)
}

// Rounded, layered edges make the whole map look like a toy playset when
// the camera pulls back. Water and park shapes use the actual map contours.
function island(f:Frame, town:Town, radius:number) {
  const ring = (pad:number) => {
    const points: Point[] = []
    for (let i=0; i<4; i++) for (let j=0; j<=9; j++) {
      const a = (i+j/9)*PI/2, size=radius-33
      points.push({x:(i===0||i===3 ? size : -size)+(33+pad)*cos(a),
                   y:(i<2 ? size : -size)+(33+pad)*sin(a)})
    }
    return points
  }
  const rim = ring(0)
  polygon(f,rim,0x98e49f,0)
  // Broad bands of freshly cut lawn, slightly lighter than the verge.
  for (let x=-radius+41;x<radius-41;x+=30)
    f.floor(0xa2e79d,x,.009,0,15,radius*2)
  let last=rim, prev=0
  for (const [size,y,col] of [[2,-2,0x84d773],[2,-7,0x56bc73],[2,-9,0x3d9070],
    [0,-11,0xffecaf],[-1,-18,0xf4ad71],[-2,-21,0xf4d39e],[-2,-26,0xd98a68],[-6,-29,0xad6565]]) {
    const next=ring(size)
    for(let i=0; i<last.length; i++) {
      const j=(i+1)%last.length, a=last[i], b=last[j], c=next[j], d=next[i]
      const l=.87-.19*(b.y-a.y)/Math.hypot(a.x-b.x,a.y-b.y)
      f.quad(col,[a.x,prev,a.y],[b.x,prev,b.y],[c.x,y,c.y],[d.x,y,d.y],l,l*.82)
    }
    prev=y; last=next
  }
  for (const shape of town.parks) polygon(f,shape,0x72d386,.02)
  for (const shape of town.water) {
    polygon(f,shape,0x62d2ef,.045)
    for(let i=0; i<shape.length; i++) {
      const a=shape[i], b=shape[(i+1)%shape.length], dx=b.x-a.x, dz=b.y-a.y
      const len=Math.hypot(dx,dz)
      if (len<.1) continue
      const edge=new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,dx/len,dz/len)
      edge.floor(0xcdf6ec,0,.055,0,len+.46,1.48)
    }
  }
}

function streets(f: Frame, town:Town) {
  const degree=town.nodes.map(()=>0), ranks=town.nodes.map(()=>0)
  const styles = [
    {r:3.73, y:.19, ink:0x78d7c6},
    {r:4.17, y:.20, ink:0xf4ca9e},
    {r:5.54, y:.21, ink:0xe9a389}
  ]
  const edges=town.edges.map(e=>{
    const a=town.nodes[e.a], b=town.nodes[e.b], dx=b.x-a.x, dz=b.y-a.y
    const len=Math.hypot(dx,dz)||.001
    const rank=e.kind==='shortcut'?0:e.kind==='path'?1:2
    for(const i of [e.a,e.b]) { degree[i]++; ranks[i]=Math.max(ranks[i],rank) }
    return {a,b,dx,dz,len,rank,i:e.a,j:e.b,c:dx/len,s:dz/len,r:styles[rank].r}
  })
  const curb = [[2.48,.105,0x80b374],[2.14,.12,0xfff5cf],[.59,.15,0xd39570]]
  for (let i=0; i<town.nodes.length; i++) {
    const p=town.nodes[i], {r,y,ink}=styles[ranks[i]]
    for(const [pad,h,c] of curb) f.disk(c,p.x,h,p.y,r+pad)
    f.disk(ink,p.x,y,p.y,r)
  }
  for(const {a,b,len,rank,r,c,s,i,j} of edges) {
    const road = new Frame(f.batch,(a.x+b.x)/2,(a.y+b.y)/2,c,s)
    for (const [pad,h,col] of curb) road.floor(col,0,h,0,len,2*(r+pad))
    road.floor(styles[rank].ink,0,styles[rank].y,0,len,r*2)
    if (rank===2) {
      const crossA = degree[i]>=3 && len>36 && i%3!==1
      const crossB = degree[j]>=3 && len>56 && j%3===1
      const left=-len/2+(crossA?16:degree[i]===2?3:8)
      const right=len/2-(crossB?16:degree[j]===2?3:8)
      for (let x=left+1; x<right; x+=8.5) road.floor(0xffefd0,x,.25,0,3.85,.49)
      for (const x of [crossA?-len/2+11:null,crossB?len/2-11:null]) {
        if(x!==null) for(let k=-3; k<=3; k++) road.floor(0xfff8df,x,.265,k*1.31,3.57,.76)
      }
      for(let x=-len/2+10; x<len/2-8; x+=5.8)
        for(const dir of [-1,1]) road.floor(0xedd7ac,x,.136,(r+1.22)*dir,.18,1.45)
    } else if(rank===1) {
      for(let x=-len/2+7; x<len/2-5; x+=5.6) road.disk(0xffecd0,x,.25,0,.55,.55,7)
    } else {
      for(let x=-len/2+8; x<len/2-6; x+=5.4) road.disk(0xf2ffee,x,.25,0,.68,.68,7)
    }
  }
  return edges
}

export function makeTownView(town:Town): T.Group {
  const world = new District()
  const radius = town.radius+37
  // Keep scenery identical across devices, including on a rematch.
  let seed = 78137 + Math.floor((town.nodes[0]?.x||0)*231) + town.edges.length
  function rnd() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  island(world.ground,town,radius)
  const edges=streets(world.ground,town)
  function nearest(x:number,z:number) {
    let best=Infinity, ex=0, ez=1, width=5
    for (const e of edges) {
      const u=x-e.a.x, v=z-e.a.y
      const t=Math.min(e.len,Math.max(0,u*e.c+v*e.s))
      const dx=u-t*e.c, dz=v-t*e.s, sq=dx*dx+dz*dz
      if (sq<best) { best=sq; ex=dx; ez=dz; width=e.r }
    }
    const dist=Math.sqrt(best)
    return {d:dist, gap:dist-width, c:-ez/(dist||1), s:ex/(dist||1)}
  }
  const wet=(x:number,z:number)=>town.water.some(p=>contains(x,z,p))
  const park=(x:number,z:number)=>town.parks.some(p=>contains(x,z,p))
  const occupied=new Map<number,number[][]>()
  function reserve(x:number,z:number,r:number) {
    const cell=Math.floor(x/24)*1000+Math.floor(z/24)
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const bucket=occupied.get(cell+i*1000+j)
      if (bucket) for(const item of bucket) {
        if ((x-item[0])**2+(z-item[1])**2 < (r+item[2])**2) return false
      }
    }
    if(!occupied.has(cell)) occupied.set(cell,[])
    occupied.get(cell)!.push([x,z,r])
    return true
  }
  function lot(x:number,z:number) {
    let n=nearest(x,z)
    if(n.d<6) return
    // Preserve a clear strip behind every route for the camera's sight line.
    if(n.d<16.5) {
      x+=n.s*(16.5-n.d)
      z-=n.c*(16.5-n.d)
      n=nearest(x,z)
    }
    if(n.d<15.5 || wet(x,z) || park(x,z)) return
    const w=10+rnd()*3.2, d=7.62+rnd()*2.1
    for(const u of [-w/2,w/2]) for(const v of [-d/2,d/2]) {
      const a=x+n.c*u-n.s*v, b=z+n.s*u+n.c*v
      if(nearest(a,b).d<9.73 || wet(a,b)) return
    }
    // Reserve the entire roof including its corners. Adjacent streets often
    // point houses in different directions on the same city block.
    if(!reserve(x,z,Math.hypot(w/2+.62,d/2+.62))) return
    const f=world.at(x,z,n.c,n.s)
    if(n.d<25) {
      const walk=n.gap-d/2
      f.floor(0xf6dfaa,0,.061,d/2+walk/2,2.41,walk)
    }
    house(world,f,w,d,rnd)
  }
  for (const ring of town.buildings) {
    if(!ring.length) continue
    // Use the signed area centroid rather than weighting each corner equally.
    let x=0,z=0,total=0
    for (let i=0; i<ring.length; i++) {
      const a=ring[i], b=ring[(i+1)%ring.length], m=a.x*b.y-b.x*a.y
      x+=(a.x+b.x)*m; z+=(a.y+b.y)*m; total+=m
    }
    if(Math.abs(total)>1) lot(x/(3*total),z/(3*total))
  }
  // Split large city blocks into individual roadside shops. Smaller props
  // can fill odd-shaped sites but never extend onto the playing lanes.
  for (const e of edges) for(const side of [-1,1]) {
    if(e.rank===0) continue
    for(let t=7+rnd()*6; t<e.len; t+=15+rnd()*5) {
      const off=(16.8+rnd()*3)*side
      const x=e.a.x+e.c*t-e.s*off, z=e.a.y+e.s*t+e.c*off
      if(town.buildings.some(p=>contains(x,z,p)) || rnd()<(e.rank===2 ? .6 : .23)) lot(x,z)
    }
  }
  for(const e of edges) for (const side of [-1,1]) {
    for(let t=6+rnd()*10; t<e.len; t+=13+rnd()*6) {
      const off=(e.r+4.3+rnd()*2.31)*side
      const x=e.a.x+e.c*t-e.s*off, z=e.a.y+e.s*t+e.c*off
      const n=nearest(x,z)
      if(n.gap<3.5 || wet(x,z)) continue
      const f=world.at(x,z,n.c,n.s), choice=rnd()
      if(choice<.12 && reserve(x,z,1.5)) lantern(world,f)
      else if(choice<.21 && reserve(x,z,2.95)) bench(world,f)
      else if(choice<.45 && reserve(x,z,2.51)) shrub(world,f,rnd)
      else if(n.d>9.62 && reserve(x,z,3.04)) tree(world,f,6.07+2.12*rnd(),rnd)
    }
  }
  const span=radius-14
  for(let i=0;i<Math.min(3300,radius*12);i++) {
    const x=(2*rnd()-1)*span, z=(2*rnd()-1)*span
    const f=world.at(x,z)
    if(wet(x,z)) {
      f.floor(0xaaf0ef,0,.065,0,2.8+rnd()*2.1,.34)
      f.floor(0xaaf0ef,1.83,.065,.92,1.95,.34)
      continue
    }
    const n=nearest(x,z)
    if(n.gap<2.5) continue
    const green=park(x,z)
    if(i<1560 && n.d>12 && rnd()<(green ? .87 : .53) && reserve(x,z,4.6)) {
      tree(world,f,6.96+rnd()*3.2,rnd)
    } else if(i<1460 && n.d>8 && rnd()<.38 && reserve(x,z,2.73)) {
      shrub(world,f,rnd)
    } else {
      const hue=green ? 0x5fc988 : 0x87db89
      f.disk(hue,0,.039,0,1.17,.55,7)
      f.disk(hue,1.51,.039,.77,.79,.45,6)
      if(rnd()<.38) {
        const col=rnd()<.76?0xfffbdc:0xffcf58
        f.disk(col,0,.069,0,.53,.51,6)
        f.disk(col,1.48,.069,.77,.41,.41,6)
      }
    }
  }
  return world.finish()
}

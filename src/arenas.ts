import type {Point,Town} from '../shared/types'
import {Frame,type District,type XYZ} from './town-geometry'
import {basis} from '../shared/roof-basis'
import {ShapeUtils,Vector2} from 'three'

type Section={inside:number;outside:number;top:number;base:number}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const turn=Math.PI*2
const allowed=new Set(['stadium','attraction','historic','monument','museum'])

function roundOutline(ring:Point[]){
  let twiceArea=0,perimeter=0,a=ring[ring.length-1]
  for(const b of ring){
    twiceArea+=a.x*b.y-b.x*a.y
    perimeter+=distance(a,b)
    a=b
  }
  // A circle scores 1, a square less than .79, regardless of how many
  // extra vertices the tile has added to a courtyard's straight walls.
  return turn*Math.abs(twiceArea)>.84*perimeter*perimeter
}

// Intersect each surveyed outline with a spoke through the arena. Use
// half-open intervals so a vertex on the spoke counts exactly once.
function intersections(ring:Point[],p:Point,c:number,s:number){
  const hits:number[]=[]
  let a=ring[ring.length-1]
  for(const b of ring){
    const v=c*(a.y-p.y)-s*(a.x-p.x),w=c*(b.y-p.y)-s*(b.x-p.x)
    if((v>0)!==(w>0)){
      const k=v/(v-w)
      const d=c*(a.x-p.x+k*(b.x-a.x))+s*(a.y-p.y+k*(b.y-a.y))
      if(d>0)hits.push(d)
    }
    a=b
  }
  return hits
}

function fit(town:Town,origin:Point,sport:boolean,excluded:ReadonlySet<number>){
  const buildings=town.buildings,info=town.buildingInfo!
  const height=(i:number)=>info[i]?.survey?.height??info[i]?.height??0
  const candidates:number[]=[],loops:number[]=[]
  for(let i=0;i<buildings.length;i++){
    const ring=buildings[i],b=info[i]
    if(!b||excluded.has(i)||ring.length<7||height(i)<6||height(i)>105||
      b.kind&&!allowed.has(b.kind)||distance(origin,ring[0])>235)continue
    if(ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>=town.radius-.2))continue
    const hole=b.holes?.[0]
    if(hole&&hole.length>=10&&ring.length>=14&&intersections(hole,origin,1,0).length%2&&
      intersections(ring,origin,1,0).length%2)loops.push(i)
    if(!b.holes?.length&&ring.every(p=>distance(origin,p)>21))candidates.push(i)
  }
  if(!sport&&loops.length<2)return
  loops.sort((a,b)=>height(b)-height(a))
  if(!sport&&!roundOutline(buildings[loops[0]]))return
  const parts=new Set<number>()
  // A mapped stadium may be four independent grandstands. An ancient
  // arena often has a surviving arc attached to the highest complete tier.
  const vertices:Point[]=[]
  const add=(i:number)=>{parts.add(i);vertices.push(...buildings[i])}
  for(const i of loops)add(i)
  if(sport&&!loops.length){
    for(const i of candidates){
      const ring=buildings[i]
      let area=0
      for(const [j,a] of ring.entries()){
        const b=ring[(j+1)%ring.length]
        area+=a.x*b.y-a.y*b.x
      }
      if(Math.abs(area)>3200&&ring.every(p=>distance(origin,p)<210))add(i)
    }
  }
  if(!parts.size||parts.size>16)return
  const fullHeight=loops.length?height(loops[0]):0
  if(!sport)for(let pass=0;pass<2;pass++)for(const i of candidates){
    // Setbacks can move an original shared vertex by up to 1.5 metres.
    if(!parts.has(i)&&height(i)>=fullHeight&&buildings[i].filter(p=>vertices.some(v=>distance(v,p)<1.8)).length>=2)add(i)
  }
  const middle=(ring:Point[])=>{
    const x=ring.map(p=>p.x),y=ring.map(p=>p.y)
    return {x:(Math.min(...x)+Math.max(...x))/2,y:(Math.min(...y)+Math.max(...y))/2}
  }
  const p=middle(loops.length?buildings[loops[0]]:
    [...parts].flatMap(i=>buildings[i]))
  if(distance(p,origin)>24)return
  const sections:Section[]=[],n=sport?96:80
  for(let j=0;j<n;j++){
    const angle=turn*(j+.17)/n,c=Math.cos(angle),s=Math.sin(angle)
    let inside=Infinity,outside=0,base=Infinity,top=0
    const tiers:{height:number;r:number}[]=[]
    for(const i of parts){
      const hits=intersections(buildings[i],p,c,s)
      if(!hits.length)continue
      const hole=info[i]?.holes?.[0]
      if(hole){
        const opening=intersections(hole,p,c,s)
        if(!opening.length)return
        tiers.push({height:height(i),r:Math.max(...hits)})
        hits.push(...opening)
      }
      if(hits.length<2)continue
      inside=Math.min(inside,...hits);outside=Math.max(outside,...hits)
      top=Math.max(top,height(i));base=Math.min(base,info[i].base??0)
    }
    // The bowl must surround its centre completely. A normal courtyard
    // cannot pass the historical test of outward-rising, nested tiers.
    if(!sport&&(tiers.length<2||tiers[0].height<tiers[1].height+4||
      tiers[0].r<tiers[1].r+1))return
    if(outside<38||outside>230||inside<12||inside>outside-7||top<=base+4)return
    sections.push({inside,outside,top,base})
  }
  const radii=sections.map(q=>q.outside)
  if(Math.max(...radii)>Math.min(...radii)*1.85||
    sections.some((q,j)=>Math.abs(q.outside-radii[(j+1)%n])>q.outside*.33))return
  // Ignore other buildings and keep the central archaeological remains.
  // Small, unlabelled wall fragments between the ring tiers share their
  // surfaces and would otherwise sprout ordinary house windows.
  if(!sport)for(const [i,ring] of buildings.entries()){
    if(parts.has(i)||excluded.has(i)||!ring.length||info[i]?.name||info[i]?.kind||
      height(i)<6||height(i)>fullHeight)continue
    if(ring.every(v=>{
      const a=Math.atan2(v.y-p.y,v.x-p.x)
      const section=sections[(Math.round(a*n/turn)+n)%n],r=distance(p,v)
      return r>=section.inside-5&&r<section.outside-1
    }))parts.add(i)
  }
  return {p,sections,parts}
}

type Bowl=NonNullable<ReturnType<typeof fit>>
const bowls=new WeakMap<District,Bowl[]>()
export function insideArena(world:District,x:number,y:number){
  return bowls.get(world)?.some(({p,sections})=>{
    const n=sections.length,t=Math.atan2(y-p.y,x-p.x)*n/turn-.17+n,j=Math.floor(t)
    const a=sections[j%n].outside,b=sections[(j+1)%n].outside
    return Math.hypot(x-p.x,y-p.y)<a+(b-a)*(t-j)+1
  })??false
}

// Require a centred pitch-sized rectangle inside a mapped sports bowl.
// Keep its direction, and put all paint below even the lowest road layer.
function pitch(world:District,town:Town,{p}:Bowl){
  for(const ring of town.parks??[]){
    if(ring.length!==4||ring.some(v=>distance(v,p)>108))continue
    const {c,s,u0,u1,v0,v1}=basis(ring),l=u1-u0,w=v1-v0
    if(l<92||l>139||w<58||w>97||l/w<1.3||l/w>1.95)continue
    const u=(u0+u1)/2,v=(v0+v1)/2,x=u*c-v*s,z=u*s+v*c
    if(Math.hypot(x-p.x,z-p.y)>10||ring.some(q=>Math.abs(distance(q,{x,y:z})-Math.hypot(l,w)/2)>3))continue
    const g=new Frame(world.ground.batch,x,z,c,s)
    const a=Math.min(52.5,l*.46),b=Math.min(34,w*.46),white=0xfaffea
    for(let i=0;i<12;i++)g.floor(i%2?0x59c978:0x49b96e,l*((i+.5)/12-.5),.058,0,l/12,w)
    const line=(x:number,z:number,w:number,d:number)=>g.floor(white,x,.079,z,w,d)
    line(0,0,.54,b*2)
    g.disk(white,0,.08,0,.72)
    for(let i=0;i<48;i++){
      const t=turn*i/48
      g.shift(9.15*Math.cos(t),9.15*Math.sin(t),t).floor(white,0,.079,0,.54,1.24)
    }
    for(const side of [-1,1]){
      line(0,b*side,2*a,.54);line(a*side,0,.54,b*2)
      g.disk(white,(a-11)*side,.079,0,.62)
      for(const [l,w] of [[16.5,40.32],[5.5,18.32]]){
        line((a-l)*side,0,.54,w)
        for(const end of [-1,1])line((a-l*.5)*side,end*w*.5,l,.54)
      }
    }
    return
  }
}

// Keep low ruins in their original footprints and at their surveyed
// heights. A stone course avoids putting apartment windows in the ruins.
function remains(world:District,town:Town,{p,sections,parts}:Bowl,excluded:ReadonlySet<number>){
  const f=world.building(p.x,p.y)
  for(const [i,ring] of town.buildings.entries()){
    const info=town.buildingInfo![i],h=info?.height
    if(!h||h>16||info.base||info.kind&&info.kind!=='attraction'||ring.length<3||parts.has(i)||excluded.has(i))continue
    if(!ring.every(q=>{
      const j=Math.round(Math.atan2(q.y-p.y,q.x-p.x)*sections.length/turn)
      return distance(q,p)<sections[(j+sections.length)%sections.length].outside-4
    }))continue
    const poly=[ring,...info.holes??[]].map(r=>r.map(v=>new Vector2(v.x,v.y)))
    const tris=ShapeUtils.triangulateShape(poly[0],poly.slice(1))
    const ids=poly.flat().map(v=>f.vertex(v.x,h,v.y,h<2?0xbd805e:0xe1b37f))
    for(const [a,b,c] of tris)f.batch.index.push(ids[a],ids[b],ids[c])
    for(const points of poly)for(let k=0;k<points.length;k++){
      const a=points[k],b=points[(k+1)%points.length]
      f.quad(0xa56a47,[a.x,0,a.y],[b.x,0,b.y],[b.x,h,b.y],[a.x,h,a.y],.52,.94)
    }
    parts.add(i)
  }
}

function draw(world:District,{p,sections,parts}:Bowl,sport:boolean){
  world.anchor([p])
  const f=world.building(p.x,p.y).shift(p.x,p.y)
  const point=(j:number,r:number,h:number):XYZ=>{
    const a=turn*(j+.17)/sections.length
    return [r*Math.cos(a),h,r*Math.sin(a)]
  }
  for(const [j,a] of sections.entries()){
    const b=sections[(j+1)%sections.length]
    const h=a.top,base=a.base,r=a.outside,t=b.outside
    const u=point(j,r,base),v=point(j+1,t,base)
    const dx=v[0]-u[0],dz=v[2]-u[2],w=Math.hypot(dx,dz)
    const g=new Frame(f.batch,p.x+(u[0]+v[0])/2,p.y+(u[2]+v[2])/2,-dx/w,-dz/w)
    const light=g.light(0,.22,1)
    g.front(sport?0x738da4:0xd6a77d,0,(base+h)/2,0,w,h-base,light)
    if(sport){
      for(let i=1;i<4;i++)g.front(0x324861,0,base+(h-base)*i/4,.06,w,1.82,light)
      g.front(0xf0f1e4,0,(base+h)/2,.13,.85,h-base,light)
    }else{
      const rows=Math.max(1,Math.round((h-base)/12))
      for(let i=0;i<rows;i++){
        const dy=(h-base)/rows,y=base+i*dy,cap=dy*.79
        const r=Math.min(3.1,w*.34,cap*.45),spring=y+cap-r
        g.front(0xffdfaf,0,y+dy-.48,.15,w,.88,light)
        g.front(0xeac499,w*.46,y+dy*.47,.13,w*.08,dy*.91,light)
        if(i>=3){if(j%2===0)g.front(0x755038,0,y+dy*.53,.09,w*.29,dy*.42,light);continue}
        g.front(0x583a32,0,(y+spring)/2,.07,r*2,spring-y,light)
        const at=(k:number,d:number):XYZ=>[d*Math.cos(k*Math.PI/8),spring+d*Math.sin(k*Math.PI/8),.07]
        const centre=g.vertex(0,spring,.07,0x583a32,light)
        for(let k=0;k<8;k++){
          g.quad(0xffddac,at(k,r),at(k+1,r),at(k+1,r+.54),at(k,r+.54),light)
          g.batch.index.push(centre,g.vertex(...at(k,r),0x583a32,light),g.vertex(...at(k+1,r),0x583a32,light))
        }
      }
    }
    // Successive inward offsets follow both measured boundaries. The
    // central opening remains genuinely empty, including at street level.
    let x=r,z=t,y=h
    const steps=sport?12:9
    for(let k=1;k<=steps;k++){
      const ratio=k/steps,X=r+(a.inside-r)*ratio,Z=t+(b.inside-t)*ratio
      const end=base+(h-base)*(1-ratio*.85)
      const seat=sport?(k<=3?0xe8ebe6:j%8===0?0xd8d8ce:0x3f94b5):
        j%6===0?0xf1c790:0xdcb387
      f.quad(seat,point(j,x,y),point(j+1,z,y),point(j+1,Z,y),point(j,X,y))
      f.quad(sport?0x446077:0xb98359,point(j,X,y),point(j+1,Z,y),
        point(j+1,Z,end),point(j,X,end),.68)
      if(a.top>b.top)f.quad(0xac7951,point(j+1,z,y),point(j+1,Z,y),point(j+1,Z,base),point(j+1,z,base))
      if(a.top>sections[(j+sections.length-1)%sections.length].top)
        f.quad(0xac7951,point(j,x,y),point(j,X,y),point(j,X,base),point(j,x,base))
      x=X;z=Z;y=end
    }
    f.quad(sport?0x446077:0xb98359,point(j,x,y),point(j+1,z,y),point(j+1,z,base),point(j,x,base))
  }
  return parts
}

export function arenas(world:District,town:Town,excluded:ReadonlySet<number>):Set<number>{
  const used=new Set<number>()
  if(!town.buildingInfo)return used
  for(const m of town.landmarks??[]){
    if(!allowed.has(m.kind)||m.building!=null&&excluded.has(m.building))continue
    const sport=m.kind==='stadium'
    const bowl=fit(town,m,sport,excluded)
    if(!bowl||[...bowl.parts].some(i=>used.has(i)))continue
    bowls.set(world,[...bowls.get(world)??[],bowl])
    world.anchor([bowl.p])
    if(sport)pitch(world,town,bowl)
    else remains(world,town,bowl,excluded)
    for(const i of draw(world,bowl,sport))used.add(i)
  }
  return used
}

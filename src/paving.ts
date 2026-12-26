import type { Point, Street, Town } from '../shared/types'
import { laneBorder, laneWidth } from './streets'
import {contains,measure} from '../shared/outlines'
import {parallelStreets,segmentDistance} from '../shared/parallel'

// Both renderers paint these layers in the same order. Nothing in this
// drawing plan changes a graph node, steering width or travel distance.
type Stroke = {a:Point;b:Point;width:number;road?:number}
type Layer = {level:number;ink:number;round:boolean;lines:Stroke[]}
export type Strip = Stroke & {e:Street;c:number;s:number;len:number;core:number;sections?:Strip[]}

function plan(){
  const layers=new Map<number,Layer>()
  function line(level:number,ink:number,a:Point,b:Point,width:number,round=false,road?:number){
    const id=Math.round(level*1000)*0x1000000+ink
    let layer=layers.get(id)
    if(!layer)layers.set(id,layer={level,ink,round,lines:[]})
    layer.lines.push({a,b,width,road})
  }
  return {line,sorted:()=>[...layers.values()].sort((a,b)=>a.level-b.level)}
}
type Draw=ReturnType<typeof plan>['line']
export const at=({a,c,s}:Strip,u:number,v=0)=>({x:a.x+c*u-s*v,y:a.y+s*u+c*v})

function strip(town:Town,e:Street,index:number):Strip{
  const a=town.nodes[e.a],b=town.nodes[e.b]
  const x=b.x-a.x,y=b.y-a.y,len=Math.hypot(x,y)||.001
  const width=laneWidth(e.width)
  // The light gold shoulders fill out the running envelope even where
  // the estimated physical width is too narrow to read on a phone.
  const core=Math.min(width-.85,Math.max(3.8,(e.width??4)+(e.kind==='path'?1.35:1.7)))
  return {a,b,e,c:x/len,s:y/len,len,width,core,road:e.bridge?index:undefined}
}

// The source street index survives every pass, including the white paint
// and rails. This is essential at a crossing with a road underneath.
const onStrip=(p:Strip,line:Draw):Draw=>p.road==null?line:
  (level,ink,a,b,width,round)=>line(level,ink,a,b,width,round,p.road)

function surface(p:Strip,draw:Draw){
  const {a,b,width,core,e}=p
  const off=e.bridge ? .116 : 0
  // Wide pedestrian squares, narrow footpaths, gravel trails and roads
  // share a kerb. Separate levels let streets run through path junctions.
  const trail=e.surface==='unpaved'
  const foot=e.kind==='path'
  draw(.096+off,0xb88765,a,b,width+laneBorder,!e.bridge)
  draw(.111+off,0xffefcb,a,b,width+1.08,!e.bridge)
  draw(.126+off,0xffdb80,a,b,width,!e.bridge)
  draw(.141+off,0xe7963b,a,b,core+.51,!e.bridge)
  if(trail)draw(.156+off,0xedb366,a,b,core,true)
  else if(foot)draw(.172+off,0xffcf65,a,b,core,true)
  else draw(.188+off,0xffb646,a,b,core,true)
}

function markings(p:Strip,draw:Draw,degree:Strip[][]){
  const {e,len,core}=p
  const steps=e.surface==='steps'||e.kind==='path'&&e.width===1.9
  if(!steps&&(e.kind!=='road'||(e.width??0)<7.4||e.surface==='unpaved'))return
  const level=e.bridge ? .319 : .206
  const padding=(i:number)=>degree[i].length>2?
    Math.max(...degree[i].map(q=>q.width))/2+1.4:steps ? .8 : 2.2
  const start=padding(e.a),span=len-start-padding(e.b)
  const count=Math.floor(span/(steps?1.5:7.4))
  for(let i=0;i<count;i++){
    const u=start+span*(i+.5)/count
    if(steps)draw(level,0xffefba,at(p,u,-core*.44),at(p,u,core*.44),.55)
    else draw(level,0xfff2c5,at(p,u-1.65),at(p,u+1.65),.38)
  }
}

// Mark a pedestrian link across a through road, never a parallel footway
// or a street passing underneath a flyover. These are visual cues at the
// real junctions, not assertions about traffic markings on the ground.
function crossings(town:Town,degree:Strip[][],draw:Draw){
  const used:Point[]=[]
  for(const [i,ways] of degree.entries()){
    if(ways.length<3)continue
    const paths=ways.filter(p=>p.e.kind==='path'&&!p.e.bridge)
    if(!paths.length)continue
    const roads=ways.filter(p=>p.e.kind==='road'&&!p.e.bridge&&p.core>=6)
    if(roads.length!==2)continue
    const [a,b]=roads
    const dot=(p:Strip,q:Strip)=>(p.c*q.c+p.s*q.s)*((p.e.a===i)===(q.e.a===i)?1:-1)
    if(dot(a,b)>-.91)continue
    const p=paths.find(x=>Math.abs(dot(a,x))<.53&&Math.abs(dot(b,x))<.53&&
      (x.e.surface==='crossing'||paths.some(y=>dot(x,y)<-.75)||x.len>=12))
    if(!p)continue
    const o=town.nodes[i]
    if(used.some(u=>(u.x-o.x)**2+(u.y-o.y)**2<13*13))continue
    used.push(o)
    const half=Math.min(a.core,b.core)/2-.35,n=Math.max(4,Math.round(half*1.6))
    const along=a.e.a===i?0:a.len
    for(let j=0;j<n;j++){
      const v=half*(2*(j+.5)/n-1)
      draw(.207,0xffface,at(a,along-1.58,v),at(a,along+1.58,v),half/n*1.14)
    }
  }
}

// The gold running surface can be wider than the gap between map lines.
// Centre a planted divider in the overlap and leave real junctions open.
// Paint strokes, rather than obstacles, so nothing can hide a runner.
function dividers(town:Town,paths:Strip[],degree:Strip[][],draw:Draw){
  const {spans,near}=parallelStreets(town,16)
  for(const {i,j,length,pair} of spans){
    const p=paths[i],q=paths[j]
    const reach=(p.width+q.width)*.5+1.15
    const fraction=p.width/(p.width+q.width)
    const middle=(u:number)=>{
      const {a,b}=pair(u)
      return {x:a.x+(b.x-a.x)*fraction,y:a.y+(b.y-a.y)*fraction}
    }
    // Clip around every third street, including angled entries. Also
    // suppress an outer pair's divider when a third route runs between.
    function open(u:number){
      const {gap}=pair(u)
      if(gap<2.5||gap>reach)return false
      const m=middle(u)
      for(const k of near[i]){
        const r=paths[k]
        if(k===j||r.e.bridge)continue
        const parallel=Math.abs(p.c*r.c+p.s*r.s)>.945
        // A short cul-de-sac can reach the median without connecting to
        // the opposite lane. Keep the divider closed across its blind end.
        if(!parallel&&r.len<=17&&(degree[r.e.a].length===1||degree[r.e.b].length===1))continue
        const limit=parallel?gap*.45:Math.max(2.85,r.core*.5+.8)
        if(segmentDistance(m,r.a,r.b)<limit)return false
      }
      return true
    }
    const n=Math.ceil(length),step=length/n
    let first=-1
    for(let k=0;k<=n;k++){
      if(k<n&&open((k+.5)*step)){
        if(first<0)first=k
      }else if(first>=0){
        if((k-first)*step>=2.8){
          const a=middle(first*step),b=middle(k*step)
          const gap=Math.min(pair(first*step).gap,pair(k*step).gap)
          const width=gap<4.5?1.65:gap<6?2.2:2.8
          draw(.224,0x475965,a,b,width,true)
          draw(.24,0xfff2ce,a,b,width-.63,true)
          if(width>2)draw(.256,0x55ac78,a,b,width-1.32,true)
        }
        first=-1
      }
    }
  }
}

// A walkable link needs a graph junction at BOTH ends. A short dead end
// pointing at the next street must never acquire a crossing by proximity.
function footlinks(paths:Strip[],degree:Strip[][],draw:Draw){
  for(const p of paths){
    if(p.e.bridge||p.len<2.5||p.len>17)continue
    const side=(q:Strip)=>q!==p&&Math.abs(q.c*p.c+q.s*p.s)<.6
    if(!p.e.shortcut&&!degree[p.e.a].some(q=>side(q)&&degree[p.e.b].some(r=>
      side(r)&&Math.abs(q.c*r.c+q.s*r.s)>.945&&p.len<(q.width+r.width)*.5+4)))continue
    const width=Math.max(4.3,Math.min(6,p.core))
    const lo=Math.min(1,p.len*.1),span=p.len-2*lo
    const a=at(p,lo),b=at(p,p.len-lo)
    draw(.272,0x704863,a,b,width)
    draw(.288,0xffad47,a,b,width-.92)
    const steps=Math.max(2,Math.round(span/1.65))
    for(let k=0;k<steps;k++){
      const u=lo+span*(k+.5)/steps,v=width*.5-.58
      draw(.304,0xfff9de,at(p,u,-v),at(p,u,v),span/steps*.64)
    }
  }
}

function parapets(p:Strip,draw:Draw){
  for(const sign of [1,-1]){
    const d=sign*(p.width*.5+.44)
    const a=at(p,0,d),b=at(p,p.len,d)
    draw(.315,0x466782,a,b,1.25,true)
    draw(.332,0x9bd2d4,a,b,.56,true)
  }
}

// Use the same coastline for road decks, wave marks and tree placement.
export function waterTest(town:Town){
  const shapes=town.water.map((ring,i)=>({ring,holes:town.waterHoles?.[i],...measure(ring)}))
  return (p:Point)=>{
    for(const area of shapes){
      if(p.x<area.minX||p.x>area.maxX||p.y<area.minY||p.y>area.maxY)continue
      if(contains(area,p,0))return true
    }
    return false
  }
}

// Saved maps predate the bridge flag. Infer a deck only where the running
// lane actually spans water, not where one kerb overlaps a riverbank.
function spans(town:Town,paths:Strip[]){
  const decks=paths.filter(p=>p.e.bridge)
  if(!town.water.length)return decks
  const wet=waterTest(town)
  for(const p of paths){
    if(p.e.bridge||p.len<7)continue
    const parts=Math.ceil(p.len/3),step=p.len/parts
    let start=-1
    for(let j=0;j<=parts;j++){
      const u=(j+.5)*step
      if(j<parts&&wet(at(p,u))&&wet(at(p,u,-p.core/2))&&wet(at(p,u,p.core/2))){
        if(start<0)start=j
      }else if(start>=0){
        if((j-start)*step>=7){
          const lo=Math.max(0,start*step-1.5),hi=Math.min(p.len,j*step+1.5)
          decks.push({...p,a:at(p,lo),b:at(p,hi),len:hi-lo})
        }
        start=-1
      }
    }
  }
  return decks
}

// Pont d'Iéna was widened to 35 m. Two mapped parallel routes run over
// the same stone deck. Join the paving, never the playable centre lines.
// https://www.paris.fr/pages/lifting-reussi-pour-les-cavaliers-du-pont-d-iena-27479
function iena(decks:Strip[],degree:Strip[][],draw:Draw){
  const approaches:{a:Point;c:number;s:number;end:Point;chain:{end:Point;road?:number}[]}[]=[]
  const members=new Set<Strip>()
  for(const first of decks){
    if(!first.e.bridge||members.has(first))continue
    for(const i of [first.e.a,first.e.b]){
      if(!degree[i].some(p=>!p.e.bridge&&/^Pont d['’]I[ée]na$/i.test(p.e.name||'')))continue
      const a=i===first.e.a?first.a:first.b,sign=i===first.e.a?1:-1
      const c=sign*first.c,s=sign*first.s
      let p:Strip|undefined=first,id=i,end=a
      const chain:{end:Point;road?:number}[]=[]
      while(p&&!members.has(p)&&Math.abs(c*p.c+s*p.s)>.98){
        members.add(p)
        id=p.e.a===id?p.e.b:p.e.a
        end=p.e.a===id?p.a:p.b
        chain.push({end,road:p.road})
        p=degree[id].find(q=>q.e.bridge&&!members.has(q))
      }
      approaches.push({a,c,s,end,chain})
      break
    }
  }
  if(approaches.length!==2)return decks
  const [left,right]=approaches
  const {a,c,s}=left,dx=right.a.x-a.x,dy=right.a.y-a.y
  const gap=Math.abs(dx*s-dy*c)
  if(c*right.c+s*right.s<.99||gap<9||gap>26||Math.abs(dx*c+dy*s)>5)return decks
  const start={x:a.x+dx/2,y:a.y+dy/2}
  const len=Math.max(...approaches.map(p=>(p.end.x-start.x)*c+(p.end.y-start.y)*s))
  const end={x:start.x+c*len,y:start.y+s*len}
  const deck:Strip={...decks[0],a:start,b:end,c,s,len,width:33.8,road:left.chain[0].road}
  const sections:Strip[]=[]
  let from=0
  for(const [i,leg] of left.chain.entries()){
    const to=i===left.chain.length-1?len:(leg.end.x-a.x)*c+(leg.end.y-a.y)*s
    if(to<=from)continue
    const piece={...deck,a:at(deck,from),b:at(deck,to),len:to-from,road:leg.road}
    sections.push(piece)
    draw(.081,0x967664,piece.a,piece.b,35,false,leg.road)
    draw(.089,0xe1c599,piece.a,piece.b,33.8,false,leg.road)
    from=to
  }
  return [...decks.filter(p=>!members.has(p)),{...deck,sections}]
}

// Some surveys also return a bridge's thin roadway as a raised building.
// Paint a stone deck beneath the gold lanes in its place, retaining the
// footprint and every higher walkway, tower or intervening structure.
function bridgeSlabs(town:Town,paths:Strip[],draw:Draw){
  const bridges=paths.filter(p=>p.road!=null&&p.len>4)
  const slabs=new Set<number>()
  if(!bridges.length)return slabs
  for(const [i,ring] of (town.buildings??[]).entries()){
    const info=town.buildingInfo?.[i]
    if(!info?.base||info.base<2||info.base>16||!info.height||info.height-info.base>3||
       info.height<=info.base||info.group!=null||ring.length!==4)continue
    const side=(j:number)=>Math.hypot(ring[j].x-ring[j+1].x,ring[j].y-ring[j+1].y)
    const j=side(0)>side(1)?0:1
    const centre=(k:number)=>({x:(ring[k%4].x+ring[(k+3)%4].x)*.5,y:(ring[k%4].y+ring[(k+3)%4].y)*.5})
    const a=centre(j),b=centre(j+2),length=Math.hypot(b.x-a.x,b.y-a.y)
    const width=side(1-j)
    if(length<20||length<width*1.42||width<3||width>36)continue
    const c=(b.x-a.x)/length,s=(b.y-a.y)/length
    const along=(u:number)=>({x:a.x+u*c,y:a.y+u*s})
    const legs=bridges.filter(p=>Math.abs(p.c*c+p.s*s)>.965)
    const n=Math.ceil(length/2),pieces:{a:Point;b:Point;id:number}[]=[]
    for(let k=0;k<n;k++){
      const pt=along(length*(k+.5)/n)
      let nearest=width*.5+1,id=-1
      for(const p of legs){
        const dx=pt.x-p.a.x,dz=pt.y-p.a.y,u=Math.min(p.len,Math.max(0,dx*p.c+dz*p.s))
        const distance=Math.hypot(dx-u*p.c,dz-u*p.s)
        if(distance<nearest){nearest=distance;id=p.road!}
      }
      if(id<0)continue
      pieces.push({a:along(length*k/n),b:along(length*(k+1)/n),id})
    }
    if(pieces.length<n*.84)continue
    slabs.add(i)
    for(const p of pieces)draw(.082,0xc6b193,p.a,p.b,width,false,p.id)
  }
  return slabs
}

export function roadPlan(town:Town){
  const {line,sorted}=plan()
  const paths=town.edges.map((e,i)=>strip(town,e,i))
  const degree:Strip[][]=town.nodes.map(()=>[])
  for(const p of paths){
    degree[p.e.a].push(p);degree[p.e.b].push(p)
    surface(p,onStrip(p,line))
  }
  const slabs=bridgeSlabs(town,paths,line)
  const decks=iena(spans(town,paths),degree,line)
  const sections=decks.flatMap(d=>d.sections??[d])
  for(const p of sections)parapets(p,onStrip(p,line))
  for(const p of paths)markings(p,onStrip(p,line),degree)
  crossings(town,degree,line)
  dividers(town,paths,degree,line)
  footlinks(paths,degree,line)
  return {paths,decks,sections,slabs,layers:sorted()}
}

// A polygon clipped to a map or vector-tile boundary has no real bank or
// kerb there. In particular, do not draw a line across an open river.
function cut(town:Town,a:Point,b:Point){
  for(const k of ['x','y'] as const){
    if(Math.abs(a[k]-b[k])>.06)continue
    if(Math.abs(Math.abs(a[k])-town.radius)<.06)return true
    if(town.grid){
      const t=town.grid[k]+a[k]/town.grid.width
      if(Math.abs(t-Math.round(t))*town.grid.width<.06)return true
    }
  }
  return false
}

// A paving grid cut to the mapped polygon, aligned to its longest side.
// Use scan-line intervals to respect concave courtyards and narrow necks.
function flagstones(ring:Point[],draw:Draw,limit:number){
  let longest=0,c=1,s=0,count=0
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length],x=b.x-a.x,y=b.y-a.y
    const len=Math.hypot(x,y)
    if(len>longest){longest=len;c=x/len;s=y/len}
  }
  if(longest<4)return 0
  for(const [u,v] of [[c,s],[-s,c]]){
    const local=ring.map(({x,y})=>({x:x*u+y*v,y:y*u-x*v}))
    const min=Math.min(...local.map(p=>p.y)),max=Math.max(...local.map(p=>p.y))
    if(max-min<6)continue
    for(let y=Math.ceil(min/3.4)*3.4;y<max;y+=3.4){
      const x:number[]=[]
      for(const [i,a] of local.entries()){
        const b=local[(i+1)%local.length]
        if((a.y>y)!==(b.y>y))x.push(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y))
      }
      x.sort((a,b)=>a-b)
      const point=(t:number)=>({x:u*t-v*y,y:v*t+u*y})
      for(let i=1;i<x.length;i+=2)if(x[i]-x[i-1]>1){
        draw(.027,0xc9afa1,point(x[i-1]),point(x[i]),.18)
        if(++count>=limit)return count
      }
    }
  }
  return count
}

// The source also uses pedestrian polygons for isolated pavement strips.
// Twice area divided by perimeter approximates their width on long runs.
// Keep only genuine open spaces. The lane art provides continuous kerbs.
export function squares(town:Town){
  return (town.plazas??[]).filter(ring=>{
    let area=0,perimeter=0
    for(const [i,p] of ring.entries()){
      const q=ring[(i+1)%ring.length]
      area+=p.x*q.y-p.y*q.x
      perimeter+=Math.hypot(p.x-q.x,p.y-q.y)
    }
    return Math.abs(area)>6*perimeter
  })
}

export function plazaPlan(town:Town){
  const {line,sorted}=plan()
  let budget=900
  for(const ring of squares(town)){
    if(budget>0)budget-=flagstones(ring,line,budget)
  }
  return sorted()
}

export function bankPlan(town:Town){
  const {line,sorted}=plan()
  const banks=[...town.water,...Object.values(town.waterHoles??{}).flat()]
  for(const ring of banks)for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    if(cut(town,a,b))continue
    line(.059,0x5aa6ae,a,b,2.28,true)
    line(.069,0xa8f6e5,a,b,1.37,true)
  }
  return sorted()
}

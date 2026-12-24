import type {Town,Point,Landmark} from '../shared/types'
import {basis,siteOf} from '../shared/roof-basis'
import {Frame,type District,type XYZ} from './town-geometry'

// A four-pier triumphal arch has two perpendicular passages. Match the
// actual supports, their suspended crosspieces and the upper stone block.
// The label alone cannot distinguish a gate from a statue or a solid tower.
function measure(t:Town,m:Landmark,ids:number[]){
  const ring=m.footprint
  if(!ring||ring.length<4||ring.length>8||ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>=t.radius))return
  const {c,s,u0,u1,v0,v1}=basis(ring)
  const u=(u0+u1)/2,v=(v0+v1)/2,w=u1-u0,d=v1-v0
  const along=(p:Point)=>c*p.x+s*p.y-u,across=(p:Point)=>c*p.y-s*p.x-v
  if(w<12||w>85||d<7||w/d<1.2||w/d>3.5||ring.some(p=>
    Math.abs(along(p))<w*.41||Math.abs(across(p))<d*.41))return
  const parts=ids.map(i=>{
    const b=t.buildingInfo![i],r=t.buildings[i]
    const xs=r.map(along),ys=r.map(across)
    const l=Math.min(...xs),h=Math.max(...xs),a=Math.min(...ys),z=Math.max(...ys)
    return {i,l,h,a,z,x:(h+l)/2,y:(a+z)/2,dx:h-l,dy:z-a,top:b.height??0,base:b.base??0}
  })
  if(parts.some(p=>!p.top||p.dx<=0||p.dy<=0||Math.abs(p.x)+p.dx/2>w*.56||
    Math.abs(p.y)+p.dy/2>d*.56||t.buildingInfo![p.i].holes?.length))return
  const piers=parts.filter(p=>!p.base&&p.top>w*.28)
  if(piers.length!==4||new Set(piers.map(p=>Math.sign(p.x)*2+Math.sign(p.y))).size!==4)return
  const h=piers[0].top
  if(piers.some(p=>p.top!==h||p.dx<w*.19||p.dx>w*.44||p.dy<d*.2||p.dy>d*.45||
    Math.abs(p.x)<w*.2||Math.abs(p.y)<d*.2))return
  const opening=piers.reduce((sum,p)=>sum+Math.abs(p.x)-p.dx/2,0)/2
  const sideGap=piers.reduce((sum,p)=>sum+Math.abs(p.y)-p.dy/2,0)/2
  if(opening<w*.13||opening>w*.44||sideGap<d*.12||sideGap>d*.44)return
  const lintels=parts.filter(p=>p.base>0&&p.top===h)
  const front=lintels.find(p=>Math.abs(p.x)<w*.055&&p.dy>d*.7&&Math.abs(p.dx-opening)<w*.075)
  const sides=lintels.filter(p=>Math.abs(p.x)>w*.2&&Math.abs(p.y)<d*.08&&Math.abs(p.dy-sideGap)<d*.12)
  if(!front||sides.length!==2||sides[0].x*sides[1].x>=0||sides[0].base!==sides[1].base||
    front.base<opening||sides[0].base<sideGap||sides[0].base>=front.base)return
  const attic=parts.find(p=>p.base===h&&p.dx>w*.85&&p.dy>d*.8&&p.top>h*1.1)
  if(!attic||attic.top>2.6*h)return
  const base=parts.filter(p=>p.base<attic.top)
  if(base.some(p=>p.top>attic.top||(!p.base&&p.top<h&&Math.abs(p.x)<opening*.5)))return
  return {c,s,x:c*u-s*v,y:s*u+c*v,w:attic.dx,d:attic.dy,h,top:attic.top,
    opening,sideGap,front:front.base,side:sides[0].base,ids:base.map(p=>p.i)}
}
type Gate=NonNullable<ReturnType<typeof measure>>
const stone=0xf5dbac,ivory=0xfff1ce,shade=0xb88c62,carved=0xeac492

// Fill just the spandrels and the soffit. The space under each semicircle
// remains open all the way through, including at the crossing of the vaults.
function vault(g:Frame,width:number,depth:number,crown:number,top:number){
  const r=width/2,z=depth/2,y=crown-r
  const p=(j:number,offset:number,d:number):XYZ=>{
    const angle=j*Math.PI/20
    return [(r+offset)*Math.cos(angle),y+(r+offset)*Math.sin(angle),d]
  }
  for(let i=0;i<20;i++){
    g.quad(i%2?0xb0876b:0xc59a78,p(i,0,-z),p(i+1,0,-z),p(i+1,0,z),p(i,0,z),.58,.98)
    for(const dir of [-1,1]){
      const a=p(i,0,z*dir),b=p(i+1,0,z*dir)
      g.quad(stone,a,b,[b[0],top,b[2]],[a[0],top,a[2]],g.light(0,0,dir))
      const face=(z+.09)*dir
      g.quad(i%2?ivory:carved,p(i,0,face),p(i+1,0,face),p(i+1,r*.19,face),p(i,r*.19,face))
    }
  }
}

function relief(f:Frame,w:number,h:number){
  // Recessed panel with a winged figure above a cluster of smaller figures.
  f.front(shade,0,h*.48,.34,w*.78,h*.61)
  f.front(carved,0,h*.48,.37,w*.7,h*.57)
  for(const s of [-1,1]){
    const x=w*s
    f.quad(ivory,[0,h*.57,.67],[x*.3,h*.72,.52],[x*.2,h*.55,.6],[0,h*.48,.67])
    f.front(stone,x*.37,h*.49,.4,w*.024,h*.58)
  }
  for(const k of [-1,0,1]){
    const x=k*w*.19,y=k===0?h*.53:h*.35,r=w*(k===0?.09:.074)
    const foot=h*.23
    for(const side of [-1,1]){
      const arm=f.shift(x+r*1.12*side,.76)
      arm.oval(stone,0,y+r*1.25,0,r*.48,r*1.28,r*.4)
      const hem=x+r*1.36*side
      f.quad(ivory,[x,foot,1.04],[hem,foot,.57],[x+r*side*.7,y+r,.76],[x,y+r,1.04],side<0?.81:1)
    }
    f.oval(ivory,x,y+.7*r,.76,r*.96,r*1.28,r*.61)
    f.oval(ivory,x,y+r*2.35,.86,r*.63,r*.72,r*.62)
  }
  f.box(stone,0,h*.095,.32,w*.76,h*.19,.78)
  f.box(ivory,0,h*.194,.38,w*.82,h*.024,.94)
  f.box(ivory,0,h*.79,.35,w*.84,h*.025,.56)
  f.front(shade,0,h*.9,.07,w*.72,h*.12)
  for(let i=-3;i<=3;i++)f.front(ivory,w*i*.095,h*.9,.1,w*.074,h*(i%2?.075:.099))
}

function draw(world:District,p:Gate){
  const {x,y,c,s,w,d,h,top,opening,sideGap}=p
  world.anchor([p])
  const f=new Frame(world.building(x,y).batch,x,y,c,s)
  const col=(w-opening)/2,t=(d-sideGap)/2,u=(w+opening)/4,v=(d+sideGap)/4
  for(const a of [-1,1]){
    for(const b of [-1,1]){
      f.box(stone,a*u,h/2,b*v,col,h,t)
      f.box(carved,a*u,h*.034,b*v,col*1.035,h*.068,t*1.06)
      for(const m of [.44,.68])f.box(ivory,a*u,h*m,b*v,col*1.022,h*.02,t*1.05)
    }
    vault(f.shift(a*u,0,Math.PI/2),sideGap,col,p.side,h)
  }
  vault(f,opening,d,p.front,h)
  const rise=top-h
  f.box(stone,0,h+rise/2,0,w,rise,d)
  for(const k of [0,.41,.58,.96]){
    const lip=k===.58?1.08:1.035
    f.box(ivory,0,h+rise*k,0,w*lip,rise*.07,d*lip)
  }
  for(let i=0;i<4;i++){
    const g=f.shift(0,0,i*Math.PI/2),z=(i%2?w:d)/2,span=i%2?d:w
    if(i%2===0)for(const side of [-1,1])relief(g.shift(side*u,z),col,h)
    const count=i%2?5:9,unit=span/count
    g.front(shade,0,h+rise*.22,z+.04,span*.985,rise*.27)
    for(let j=0;j<count;j++){
      const a=(j-(count-1)/2)*unit
      g.front(carved,a,h+rise*.22,z+.07,unit*.92,rise*.22)
      g.oval(ivory,a,h+rise*.22,z+.13,unit*.24,rise*.09,.24)
      g.front(shade,a,h+rise*.78,z+.04,unit*.82,rise*.24)
      g.front(stone,a,h+rise*.78,z+.07,unit*.72,rise*.2)
      g.box(ivory,a,h+rise*.49,z+.2,unit*.36,rise*.11,.64)
    }
  }
  f.floor(0xaaa5a0,0,top+.01,0,w*.93,d*.88)
}

export function archways(world:District,town:Town,protectedParts:ReadonlySet<number>):Set<number>{
  const used=new Set<number>(),info=town.buildingInfo
  if(!info)return used
  for(const m of town.landmarks??[]){
    if(m.kind!=='monument'||m.building==null||!m.footprint||used.has(m.building))continue
    const root=info[m.building]
    if(!root||siteOf(town,root))continue
    const ids:number[]=[]
    for(const [i,b] of info.entries())if((b.group??i)===m.building)ids.push(i)
    if(ids.length<8||ids.length>46||ids.some(i=>protectedParts.has(i)||used.has(i)))continue
    const gate=measure(town,m,ids)
    if(!gate)continue
    draw(world,gate)
    for(const i of gate.ids)used.add(i)
  }
  return used
}

import type {Frame,XYZ} from './town-geometry'
import type {Architecture} from './architecture'
import type {Point} from '../shared/types'

const {PI,cos,sin,hypot}=Math
// Octagonal drums carry the dome on heavy walls with an opening on
// each wide facet. Keep the trim inside the measured storey.
export function drumFace(g:Frame,width:number,base:number,top:number,light:number){
  const h=top-base,r=Math.min(width*.24,h*.12),y=top-r*1.55
  for(const v of [.07,.4,.65,.97]){
    g.front(0x957454,0,base+v*h,.09,width,.93,light)
    g.front(0xfff1ce,0,base+v*h+.62,.18,width,.64,light)
  }
  for(const s of [-1,1]){
    g.box(0xf3dfbc,s*(width*.5-.51),base+h*.5,.22,1.05,h,.62)
    g.front(0x647174,s*width*.38,base+h*.32,.11,.44,h*.44,light)
  }
  for(const [size,ink] of [[r,0xfef1d2],[r*.83,0x986f51],[r*.73,0x304363]]){
    const z=(1.2-size/r)*.24+.19
    for(let i=0;i<20;i++){
      const at=(j:number):XYZ=>[size*cos(j*PI/10),y+size*sin(j*PI/10),z]
      g.quad(ink,at(i),at(i+1),[0,y,z],[0,y,z],light)
    }
  }
}

export function clockFace(g:Frame,width:number,base:number,top:number){
  const y=(base+top)*.5,r=Math.min(width*.39,(top-base)*.39)
  for(const [radius,ink,depth] of [[r,0x523d33,.09],[r*.92,0xffca56,.13],[r*.82,0xfff7cf,.17]]){
    for(let j=0;j<32;j++){
      const p=(i:number):XYZ=>[radius*cos(i*PI/16),y+radius*sin(i*PI/16),depth]
      g.quad(ink,p(j),p(j+1),[0,y,depth],[0,y,depth])
    }
  }
  for(const s of [-1,1])g.box(0xe2b45d,0,y+s*(top-base)*.45,.16,width,.44,.42)
  function line(t:number,a:number,b:number,w:number){
    const pt=(l:number,v:number):XYZ=>[r*(sin(t)*l+cos(t)*v),y+r*(cos(t)*l-sin(t)*v),.21]
    g.quad(0x303035,pt(a,w),pt(a,-w),pt(b,-w),pt(b,w))
  }
  for(let j=0;j<12;j++)line(j*PI/6,.65,.8,.025)
  line(-PI/3,-.08,.5,.048)
  line(PI/3,-.08,.68,.035)
}

function centre(ring:Point[]){
  const xs=ring.map(p=>p.x),ys=ring.map(p=>p.y)
  return {x:(Math.min(...xs)+Math.max(...xs))*.5,y:(Math.min(...ys)+Math.max(...ys))*.5}
}

// Keep the mapped rim at its exact height. For a convex drum the polygon
// itself gives a better fit than putting a sphere over its bounding box.
// Concave or clipped shapes use the existing triangulated roof renderer.
export function landmarkRoof(f:Frame,ring:Point[],p:Architecture):boolean{
  const {form,top,eave,roof,detail}=p
  const spire=form==='pyramidal'
  if(!detail||(!spire&&form!=='dome')||ring.length>80)return false
  const {x,y}=centre(ring),h=top-eave
  let min=Infinity,max=0
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    if((a.x-x)*(b.y-y)-(a.y-y)*(b.x-x)<.001)return false
    const r=hypot(a.x-x,a.y-y)
    min=Math.min(min,r);max=Math.max(max,r)
  }
  if(max>1.9*min||min<.18)return false
  const pointed=detail.pointed
  const sections=spire?1:8
  // A narrow bell-tower pinnacle needs a visible finial even at map scale.
  if(spire&&detail.use==='sanctuary'&&detail.shaft&&h>max*5&&min<3){
    f.oval(0xffd961,x,top-.94,y,.91,1.02,.91)
    f.box(0xffd961,x,top-1.8,y,.44,3.5,.44)
  }
  const pos=(a:Point,j:number,lift=0):XYZ=>{
    const k=j/sections,t=k*PI/2
    const r=spire?1-k:detail.onion?(1-k**1.22)*(1+.93*sin(k*PI)):pointed?1-k**1.5:cos(t)
    return [x+(a.x-x)*r,Math.min(top,eave+h*(spire||pointed||detail.onion?k:sin(t))+lift),y+(a.y-y)*r]
  }
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length]
    const w=hypot(b.x-a.x,b.y-a.y),nx=(b.y-a.y)/w,nz=(a.x-b.x)/w
    const rib=pointed?Math.min(.98,min*.06,w*.16):Math.min(.48,min*.024,w*.13)
    const trim=detail.gilded&&min>4&&i%2===0?0xf7c463:pointed?0xffdeae:spire?0x8babb9:0xc5d3d1
    const edge={x:a.x+(b.x-a.x)*rib/w,y:a.y+(b.y-a.y)*rib/w}
    for(let j=0;j<sections;j++){
      const A=pos(a,j),B=pos(b,j),C=pos(b,j+1),D=pos(a,j+1)
      const dy=D[1]-A[1],dr=hypot(A[0]-D[0],A[2]-D[2]),length=hypot(dy,dr)
      const light=f.light(nx*dy/length,dr/length,nz*dy/length)*(pointed?1.22:1.02)
      f.quad(roof,A,B,C,D,light*.95,light*1.08)
      if(min>2&&h>1.5)f.quad(trim,pos(a,j,.055),pos(edge,j,.055),pos(edge,j+1,.055),pos(a,j+1,.055),light)
    }
    if(min>3&&h>2){
      const band=Math.min(.62,Math.max(.12,min*.04))
      const pt=(v:Point,k:number):XYZ=>[v.x+.13*nx,eave+k*band,v.y+.13*nz]
      f.quad(0xeed2a5,pt(a,-.45),pt(b,-.45),pt(b,.55),pt(a,.55),.94,1.18)
    }
  }
  return true
}

// A narrow shaft surrounded by many wider, regularly stacked ledges is
// evidence of galleries. Only connect existing levels, never add storeys.
export function arcades(f:Frame,ring:Point[],decks:number[]){
  const c=centre(ring)
  const r=1.34*ring.reduce((s,p)=>s+hypot(p.x-c.x,p.y-c.y),0)/ring.length
  const n=Math.min(32,Math.max(10,Math.round(PI*r)))
  const w=r*PI/n
  for(let row=1;row<decks.length;row++){
    const low=decks[row-1],top=decks[row],h=top-low
    if(h<2||h>12)continue
    for(let i=0;i<n;i++){
      const t=2*PI*i/n
      const g=f.shift(c.x,c.y,t).shift(0,r)
      g.box(0xffedd6,0,low+h*.44,0,w*.44,h*.88,w*.54)
      g.box(0xffdfaf,0,top-h*.17,0,w*.73,.45,w*.69)
      g.box(0xf2d8b9,0,top-h*.076,0,w*2,h*.15,w*.8)
    }
  }
}

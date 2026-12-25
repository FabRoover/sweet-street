import type { Point } from '../shared/types'
import { type Architecture, roofHeight } from './architecture'
import type { Frame, XYZ } from './town-geometry'

type Distance = (p:Point)=>number

// Bisect a polygon in plan. Each face of the final roof is cut from the
// triangulated footprint, so courtyards and stepped facades stay intact.
function clip(poly:Point[],distance:Distance) {
  const out:Point[]=[]
  if(!poly.length)return out
  const snap=(value:number)=>Math.abs(value)<1e-7?0:value
  let a=poly[poly.length-1],d=snap(distance(a))
  for(const b of poly){
    const h=snap(distance(b))
    if(d*h<0){
      const t=d/(d-h)
      out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
    }
    if(h>=0)out.push(b)
    a=b;d=h
  }
  return out
}

function hipPlanes(profile:Architecture):Distance[]{
  const {axis:{c,s,u0,u1,v0,v1},form}=profile
  const u=(p:Point)=>c*p.x+s*p.y, v=(p:Point)=>c*p.y-s*p.x
  const ratio=form==='pyramidal'?(v1-v0)/(u1-u0):1
  return [p=>(u(p)-u0)*ratio,p=>(u1-u(p))*ratio,p=>v(p)-v0,p=>v1-v(p)]
}

const fold=7/22 // intersection of the upper and lower pitches in roofHeight
export function facets(profile:Architecture,triangle:Point[],emit:(p:Point[])=>void){
  const {axis:{c,s,u0,u1,v0,v1},form}=profile
  const u=(p:Point)=>c*p.x+s*p.y, v=(p:Point)=>c*p.y-s*p.x
  if(form==='skillion'){emit(triangle);return}
  if(form==='pyramidal'||form==='hipped'||form==='mansard'){
    const edges=hipPlanes(profile)
    for(const edge of edges){
      let poly=triangle
      for(const other of edges)if(other!==edge)poly=clip(poly,p=>other(p)-edge(p))
      if(poly.length<3)continue
      if(form!=='mansard'){emit(poly);continue}
      for(const sign of [-1,1]){
        const section=clip(poly,p=>sign*(edge(p)-fold*(v1-v0)/2))
        if(section.length>=3)emit(section)
      }
    }
    return
  }
  const count=form==='gabled'?2:form==='gambrel'?4:12
  for(let i=0;i<count;i++){
    const cut=(k:number)=>form==='gambrel'?[0,fold/2,.5,1-fold/2,1][k]:.5-.5*Math.cos(Math.PI*k/count)
    const low=v0+(v1-v0)*cut(i)
    const high=v0+(v1-v0)*cut(i+1)
    const section=clip(clip(triangle,p=>v(p)-low),p=>high-v(p))
    if(section.length<3)continue
    if(form!=='dome'){emit(section);continue}
    for(let j=0;j<count;j++){
      const l=u0+(u1-u0)*j/count,h=u0+(u1-u0)*(j+1)/count
      const piece=clip(clip(section,p=>u(p)-l),p=>h-u(p))
      if(piece.length>=3)emit(piece)
    }
  }
}

function paint(f:Frame,points:Point[],profile:Architecture,ink:number,offset=0) {
  const a=points[0],b=points[1],d=points[2]
  const y=roofHeight(profile,a),h=roofHeight(profile,b)-y,k=roofHeight(profile,d)-y
  const nx=h*(d.y-a.y)-k*(b.y-a.y),ny=(b.y-a.y)*(d.x-a.x)-(b.x-a.x)*(d.y-a.y)
  const nz=(b.x-a.x)*k-(d.x-a.x)*h
  const scale=Math.sign(ny)/(Math.hypot(nx,ny,nz)||1)
  // A subtle sky reflection distinguishes the slopes even on roofs
  // oriented across the direction of the sun.
  const light=f.light(nx*scale,ny*scale,nz*scale)-.26*(nx*.44+nz*.9)*scale
  const first=f.vertex(a.x,y+offset,a.y,ink,light)
  for(let i=1;i<points.length;i++){
    const p=points[i]
    const id=f.vertex(p.x,roofHeight(profile,p)+offset,p.y,ink,light)
    if(i>1)f.batch.index.push(first,id-1,id)
  }
}

// Panel a broad metal roof one plane at a time. Both the standing seams
// and the roof lights are clipped to the same triangles as the surface.
// The ridge and hips meet even when a facade steps back between pavilions.
function roofBays(f:Frame,poly:Point[],profile:Architecture){
  const {c,s,u0,u1,v0,v1}=profile.axis
  const u=(p:Point)=>c*p.x+s*p.y-u0,v=(p:Point)=>c*p.y-s*p.x-v0
  const w=u1-u0,d=v1-v0
  if(Math.min(w,d)<12)return
  const planes=hipPlanes(profile)
  const middle=poly.reduce((m,p)=>({x:m.x+p.x/poly.length,y:m.y+p.y/poly.length}),{x:0,y:0})
  const edge=planes.reduce((a,b)=>a(middle)<b(middle)?a:b)
  const cross=edge===planes[0]||edge===planes[1]
  const along=cross?v:u,length=cross?d:w
  const step=length/Math.min(34,Math.round(length/4.8))
  function panel(a:Distance,l:number,r:number,ink:number,h:number,face=poly){
    const points=clip(clip(face,p=>a(p)-l),p=>r-a(p))
    if(points.length>=3)paint(f,points,profile,ink,h)
  }
  const foldLine=fold*d/2
  const range=poly.map(along)
  const first=Math.floor(Math.min(...range)/step),last=Math.ceil(Math.max(...range)/step)
  const lower=profile.form==='hipped'||edge(middle)<foldLine
  if(lower){
    panel(edge,foldLine-.36,foldLine,0xb8cace,.085)
    panel(edge,.05,.47,0x36475e,.08)
  }
  for(let j=first;j<=last;j++){
    panel(along,j*step-.115,j*step+.115,lower?0x38455b:0x607188,.062)
    if(!lower||j===last||j%2||j*step<foldLine*.65||length-j*step<foldLine*1.3)continue
    const light=clip(clip(poly,p=>edge(p)-foldLine*.27),p=>foldLine*.78-edge(p))
    if(light.length<3)continue
    const x=(j+.5)*step
    panel(along,x-1.26,x+1.26,0xc6d1cd,.084,light)
    panel(along,x-1,x+1,0x34455e,.114,light)
    panel(along,x-.75,x+.75,0x86b5c8,.145,light)
    panel(along,x-.09,x+.09,0xf1dac0,.18,light)
  }
}

export function pitchedRoof(f:Frame,vertices:Point[],triangles:number[][],profile:Architecture){
  const {axis:{c,s,u0,u1,v0,v1},roof,style}=profile
  const n=Math.max(2,Math.min(28,Math.round((u1-u0)/3.6)))
  for(const [i,j,k] of triangles)facets(profile,[vertices[i],vertices[j],vertices[k]],poly=>{
    paint(f,poly,profile,roof)
    if(profile.detail?.hall==='wing'&&(profile.form==='mansard'||profile.form==='hipped'&&profile.detail.form==='hipped'))
      roofBays(f,poly,profile)
    if(profile.detail?.hallHeight||profile.detail?.hall==='ridge'||profile.detail?.hall==='wing'&&profile.form==='dome'){
      // Follow each slope of the hall with ribs, clipped to the actual
      // outline so the trim never bridges an alley or a courtyard.
      const bay=(u1-u0)/n
      const projected=poly.map(p=>c*p.x+s*p.y-u0)
      const first=Math.ceil((Math.min(...projected)-.23)/bay)
      const last=Math.floor((Math.max(...projected)+.23)/bay)
      for(let r=first;r<=last;r++){
        const u=u0+bay*r
        const rib=clip(clip(poly,p=>c*p.x+s*p.y-u+.23),p=>u+.23-c*p.x-s*p.y)
        if(rib.length>=3)paint(f,rib,profile,profile.detail.hall?0x657790:0xfce4b2,.09)
      }
    }
    if(style!=='vault'&&profile.form!=='gabled')return
    // Glass vaults with a cap rail and exposed iron ribs.
    const v=(v1+v0)*.5
    const cap=clip(clip(poly,p=>c*p.y-s*p.x-v+.16),p=>v+.16-c*p.y+s*p.x)
    if(cap.length>=3)paint(f,cap,profile,style==='vault'?0xe5f3e4:0x859fa9,.092)
    if(style!=='vault')return
    const xs=poly.map(p=>c*p.x+s*p.y)
    const lo=Math.min(...xs),hi=Math.max(...xs)
    for(let r=0;r<=n;r++){
      const u=u0+(u1-u0)*r/n
      if(u<lo-.16||u>hi+.16)continue
      const rib=clip(clip(poly,p=>c*p.x+s*p.y-u+.16),p=>u+.16-c*p.x-s*p.y)
      if(rib.length>=3)paint(f,rib,profile,0x4c7982,.065)
    }
  })
}

// Close vertical faces at the gable ends and add a thin coping following
// the silhouette. The fanlights on market halls are part of the end wall.
export function gable(f:Frame,a:Point,b:Point,profile:Architecture,light:number){
  const {axis:{c,s,v0,v1},wall,eave,roof,style,form}=profile
  const trans=(p:Point)=>2*(c*p.y-s*p.x-(v1+v0)/2)/(v1-v0)
  const cuts=[0,1],a0=trans(a),b0=trans(b)
  const count=form==='barrel'||form==='dome'?12:2
  for(let i=0;i<=count;i++){
    const t=(-Math.cos(i*Math.PI/count)-a0)/(b0-a0)
    if(t>.00001&&t<.99999)cuts.push(t)
  }
  // A stepped or skew wall can intersect more than one slope at a hip.
  // Split it at the same plane crossings as the roof to avoid daylight gaps.
  if(form==='gambrel'){
    for(const sign of [-1,1]){
      const t=(sign*(1-fold)-a0)/(b0-a0)
      if(t>.00001&&t<.99999)cuts.push(t)
    }
  }
  if(form==='hipped'||form==='pyramidal'||form==='mansard'){
    const planes=hipPlanes(profile)
    if(form==='mansard')for(const edge of planes){
      const t=(fold*(v1-v0)/2-edge(a))/(edge(b)-edge(a))
      if(t>.00001&&t<.99999&&!cuts.some(c=>Math.abs(t-c)<.00001))cuts.push(t)
    }
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
      const l=planes[i](a)-planes[j](a),r=planes[i](b)-planes[j](b)
      const t=l/(l-r)
      if(t>.00001&&t<.99999&&!cuts.some(c=>Math.abs(t-c)<.00001))cuts.push(t)
    }
  }
  cuts.sort((l,r)=>l-r)
  const glass=style==='vault'
  const point=(t:number)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})
  const start=point(.5)
  const hub:XYZ=[start.x,eave,start.y]
  for(let j=1;j<cuts.length;j++){
    const p=point(cuts[j-1]),q=point(cuts[j])
    const y=roofHeight(profile,p),h=roofHeight(profile,q)
    const u:XYZ=[p.x,y,p.y],v:XYZ=[q.x,h,q.y]
    f.quad(glass?0x417386:wall,[p.x,eave,p.y],[q.x,eave,q.y],v,u,light*.86,light*1.15)
    f.quad(glass?0xe4ebdd:roof,u,v,[q.x,h+.14,q.y],[p.x,y+.14,p.y],light*1.35)
    if(glass&&Math.abs(a0-b0)>1.6){
      const g=f.shift(0,0)
      const d=Math.hypot(b.y-a.y,b.x-a.x)
      g.x+=(b.y-a.y)*.055/d;g.z-=(b.x-a.x)*.055/d
      g.quad(0xd8ebdf,hub,hub,u,[p.x+(q.x-p.x)*.18,y+(h-y)*.18,p.y+(q.y-p.y)*.18])
    }
  }
}

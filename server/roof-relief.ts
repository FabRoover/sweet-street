import { basis, siteOf } from '../shared/roof-basis.js'
import type { BuildingInfo, Point, Town } from '../shared/types.js'

type Survey = NonNullable<BuildingInfo['survey']>
type Grid = ReturnType<typeof basis> & {nu:number;nv:number;du:number;dv:number}
type Sample = {u:number;v:number;h:number}
type Heights = (x:number,y:number)=>number|undefined
const decimetres=(h:number)=>Math.round(h*10)/10
const ascending=(a:number,b:number)=>a-b
const quantile=(sorted:number[],q:number)=>sorted[Math.round((sorted.length-1)*q)]

// Ignore the first mixed pixel along party walls, pavements and courtyards.
function interior(rings:Point[][],x:number,y:number) {
  let inRoof=false
  for(const ring of rings){
    let a=ring[ring.length-1]
    for(const b of ring){
      const dx=b.x-a.x,dy=b.y-a.y
      if((a.y>y)!==(b.y>y)&&x<a.x+(y-a.y)*dx/dy)inRoof=!inRoof
      const t=Math.min(1,Math.max(0,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)))
      if((x-a.x-t*dx)**2+(y-a.y-t*dy)**2<.75**2)return false
      a=b
    }
  }
  return inRoof
}

// Fit the same piecewise planar surfaces used by roofHeight(). Fit in both
// directions: terraced houses often have the ridge along their short side.
function pitch(g:Grid,samples:Sample[],values:number[]):Survey|undefined {
  const w=g.u1-g.u0,d=g.v1-g.v0
  const median=quantile(values,.5)
  let best=quantile(values.map(h=>Math.abs(h-median)).sort(ascending),.7)*.68
  if(best<.14)return
  let result:Survey|undefined
  for(const form of ['gabled','hipped'] as const)for(const cross of [false,true]){
    const span=cross?w:d,run=cross?d:w
    if(span<5.5||form==='hipped'&&span>run)continue
    const factor=samples.map(p=>{
      const u=1-Math.abs(2*p.u-1),v=1-Math.abs(2*p.v-1)
      return form==='hipped'?Math.min(w*u,d*v)/span:cross?u:v
    })
    let eave=median,rise=0,err=Infinity
    // Refit with outliers trimmed so chimneys do not pull up a ridge.
    for(let pass=0;pass<2;pass++){
      let n=0,x=0,y=0,xy=0,xx=0
      for(let i=0;i<samples.length;i++){
        const f=factor[i],h=samples[i].h
        if(pass?Math.abs(h-(eave+rise*f))>Math.max(.55,1.8*err):
          h<quantile(values,.05)-.3||h>quantile(values,.95)+.3)continue
        n++;x+=f;y+=h;xy+=f*h;xx+=f*f
      }
      if(n<samples.length*.63||n*xx-x*x<.01*n*n){err=Infinity;break}
      rise=(n*xy-x*y)/(n*xx-x*x)
      eave=(y-rise*x)/n
      err=quantile(samples.map((p,i)=>Math.abs(p.h-eave-rise*factor[i])).sort(ascending),.7)
    }
    if(err>=best||eave<2||rise<1.2||rise>Math.min(11,.8*span)||
      err>Math.min(.85,rise*.24))continue
    best=err
    result={height:decimetres(eave+rise),rise:decimetres(rise),form,...(cross?{cross}:{})}
  }
  return result
}

// Find the largest completely supported elevated rectangle in the sample
// grid. The row histogram keeps this linear and prevents spans across voids.
function rectangle(cells:Float32Array,nu:number,nv:number) {
  const rows=new Uint16Array(nu+1),stack:number[]=[]
  let area=5,best:{x:number;y:number;w:number;d:number}|undefined
  for(let j=0;j<nv;j++){
    stack.length=0
    for(let i=0;i<=nu;i++){
      rows[i]=i<nu&&cells[j*nu+i]>0?rows[i]+1:0
      while(stack.length&&rows[stack[stack.length-1]]>rows[i]){
        const d=rows[stack.pop()!],x=(stack.at(-1)??-1)+1,w=i-x
        if(d>=2&&w>=2&&w*d>area){area=w*d;best={x,y:j-d+1,w,d}}
      }
      stack.push(i)
    }
  }
  return best
}

function raisedSections(g:Grid,cells:Float32Array,base:number) {
  const {nu,nv,du,dv,u0,v0}=g,steps:NonNullable<Survey['steps']>=[]
  for(let i=0;i<cells.length;i++)if(cells[i]<base+1.35||cells[i]>base+16)cells[i]=0
  for(let k=0;k<6;k++){
    const box=rectangle(cells,nu,nv)
    if(!box)break
    const {x,y,w,d}=box,block:number[]=[]
    for(let j=y;j<y+d;j++)for(let i=x;i<x+w;i++){
      const id=j*nu+i
      block.push(cells[id]);cells[id]=0
    }
    block.sort(ascending)
    const h=quantile(block,.5)
    // Discard rough canopy returns and narrow isolated spikes.
    if(quantile(block,.8)-quantile(block,.2)>2.2||h-base>Math.min(16,.7*w*d))continue
    steps.push([decimetres(u0+du*(x+w/2)),decimetres(v0+dv*(y+d/2)),
      decimetres(w*du-.18),decimetres(d*dv-.18),decimetres(h)])
  }
  return steps.length?steps:undefined
}

function survey(ring:Point[],info:BuildingInfo,radius:number,heights:Heights):Survey|undefined {
  if(ring.length<3||info.group!=null||info.base)return
  const axis=basis(ring)
  const {c,s,u0,u1,v0,v1}=axis,w=u1-u0,d=v1-v0
  if(Math.min(w,d)<3||w*d<16)return
  const nu=Math.min(120,Math.round(w)),nv=Math.min(120,Math.round(d))
  const du=w/nu,dv=d/nv,g={...axis,nu,nv,du,dv}
  const rings=[ring,...(info.holes??[])]
  const cells=new Float32Array(nu*nv),samples:Sample[]=[],values:number[]=[]
  let area=0
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    const u=u0+(i+.5)*du,v=v0+(j+.5)*dv
    const x=c*u-s*v,y=s*u+c*v
    if(!interior(rings,x,y))continue
    area++
    const h=heights(x,y)
    if(h==null||!Number.isFinite(h)||h<2||h>300)continue
    samples.push({u:(i+.5)/nu,v:(j+.5)/nv,h})
    values.push(h)
    cells[j*nu+i]=h
  }
  if(values.length<8||values.length<.72*area)return
  values.sort(ascending)
  const height=decimetres(quantile(values,.5))
  if(quantile(values,.75)-quantile(values,.25)>16)return
  // A cropped footprint has an unreliable centreline. A coarse grid might
  // bridge breaks in a roof, so restrict oversized buildings to height only.
  if(du>1.2||dv>1.2||ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>=radius-.1))return {height}
  if(info.roofShape&&info.roofShape!=='flat')return {height}
  if(!info.roofShape&&rings.length===1&&samples.length>=20&&area>.8*(nu-2)*(nv-2)){
    const model=pitch(g,samples,values)
    if(model)return model
  }
  // A rear extension or a lift housing may occupy a substantial part of
  // the footprint. Anchor the lower deck only when it has broad support.
  const low=quantile(values,.34),deck=values.filter(h=>Math.abs(h-low)<.85)
  if(deck.length<.22*values.length)return {height}
  const floor=decimetres(quantile(deck,.5))
  const steps=raisedSections(g,cells,floor)
  return steps?{height:floor,steps}:{height}
}

// The sampler supplies metres above local ground, not sea-level elevations.
// Keep the original map metadata so the client can still draw custom parts.
export function relief(town:Town,heights:Heights):void {
  const infos:BuildingInfo[]=town.buildingInfo??=town.buildings.map(()=>({}))
  for(const [i,ring] of town.buildings.entries()){
    const info=infos[i]??={}
    if(siteOf(town,info))continue
    const result=survey(ring,info,town.radius,heights)
    if(result)info.survey=result
  }
}

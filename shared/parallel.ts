import type {Point,Town} from './types.js'

type Span={i:number;j:number;length:number;pair:(u:number)=>{a:Point;b:Point;gap:number}}

// Project both segments onto their average heading. At any station along
// that axis the two samples are perpendicular to it, including on bends
// and when the two map ways have opposite directions.
export function parallelStreets(town:Town,reach:number){
  const boxes=town.edges.map((e,i)=>{
    const a=town.nodes[e.a],b=town.nodes[e.b]
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
    return {i,a,b,len,c:dx/len,s:dy/len,x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),
      y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y)}
  }).sort((a,b)=>a.x0-b.x0)
  const spans:Span[]=[],near:number[][]=town.edges.map(()=>[])
  for(const [k,p] of boxes.entries()){
    for(let m=k+1;m<boxes.length;m++){
      const q=boxes[m],i=p.i,j=q.i
      if(q.x0>p.x1+reach)break
      if(p.y0>q.y1+reach||p.y1+reach<q.y0)continue
      near[i].push(j);near[j].push(i)
      const dot=p.c*q.c+p.s*q.s
      if(p.len<1||q.len<1||Math.abs(dot)<.945||town.edges[i].bridge||town.edges[j].bridge)continue
      // A flyover can run beside the street below it. Leave its raised
      // paving and balustrades intact, and never put a ramp between them.
      const sign=Math.sign(dot),factor=Math.sqrt(2+2*Math.abs(dot))
      const c=(p.c+q.c*sign)/factor,s=(p.s+q.s*sign)/factor
      const along=(a:Point)=>c*(a.x-p.a.x)+s*(a.y-p.a.y)
      const v0=along(q.a),v1=along(q.b),end=along(p.b)
      const start=Math.max(0,Math.min(v0,v1)),length=Math.min(end,Math.max(v0,v1))-start
      if(length<1)continue
      function pair(u:number){
        const f=(start+u)/end,g=(start+u-v0)/(v1-v0)
        const a={x:p.a.x+(p.b.x-p.a.x)*f,y:p.a.y+(p.b.y-p.a.y)*f}
        const b={x:q.a.x+(q.b.x-q.a.x)*g,y:q.a.y+(q.b.y-q.a.y)*g}
        return {a,b,gap:Math.hypot(a.x-b.x,a.y-b.y)}
      }
      spans.push({i,j,length,pair})
    }
  }
  return {spans,near}
}

export function segmentDistance(p:Point,a:Point,b:Point){
  const dx=b.x-a.x,dy=b.y-a.y
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)))
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)
}

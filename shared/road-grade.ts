import type {Town} from './types.js'

// Restrict the *same* triangular mesh used by all streets and buildings.
// Maintaining one height per vertex keeps connecting streets joined, even
// when more than two of them meet. Maps and travel distances stay unchanged.
export function gradeRoads(town:Town,h:Float32Array,n:number,step:number,limit:number){
  if(!town.edges?.length||n<3)return
  const east=new Float64Array(h.length).fill(limit)
  const south=new Float64Array(h.length).fill(limit)
  const delta=new Float64Array(h.length),count=new Uint16Array(h.length)
  let used=false
  for(const e of town.edges){
    if(e.bridge||e.surface==='steps'||e.kind==='path'&&e.width===1.9)continue
    const a=town.nodes[e.a],b=town.nodes[e.b]
    if(!a||!b)continue
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)
    if(!length)continue
    used=true
    const c=dx/length,s=dy/length,u=Math.abs(c),v=Math.abs(s)
    // Each triangle has one east-west and one north-south edge. Bound
    // their combined grade in the street direction. A road along a hill's
    // contour can still have a steep hillside just above and below it.
    const grade=(e.kind==='path'?.31:.255)*step
    const excess=(u+v)*limit-grade
    const xLimit=limit-u*excess,yLimit=limit-v*excess
    const reach=.71*step+Math.max(1.5,Math.min(5,(e.width??4)/2))
    const cell=(x:number)=>Math.min(n-2,Math.max(0,Math.floor((x+town.radius)/step)))
    const x0=cell(Math.min(a.x,b.x)-reach),x1=cell(Math.max(a.x,b.x)+reach)
    const y0=cell(Math.min(a.y,b.y)-reach),y1=cell(Math.max(a.y,b.y)+reach)
    const alongX=u>.38?Math.sign(c):0,alongY=v>.38?Math.sign(s):0
    const jump=alongX+n*alongY
    const tolerance=.065*step*Math.hypot(alongX,alongY)
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const px=(x+.5)*step-town.radius-a.x,py=(y+.5)*step-town.radius-a.y
      const t=Math.min(length,Math.max(0,px*c+py*s))
      if((px-t*c)**2+(py-t*s)**2>reach*reach)continue
      const k=y*n+x
      east[k]=Math.min(east[k],xLimit);east[k+n]=Math.min(east[k+n],xLimit)
      south[k]=Math.min(south[k],yLimit);south[k+1]=Math.min(south[k+1],yLimit)
      // A steady climb is left intact. Damp only sharp changes of grade
      // in the travel direction, averaging corrections at junctions.
      for(let j=0;j<2;j++)for(let i=0;i<2;i++){
        if(x+i<1||x+i>=n-1||y+j<1||y+j>=n-1)continue
        const m=k+i+j*n,bend=(h[m-jump]+h[m+jump])*.5-h[m]
        delta[m]+=Math.sign(bend)*Math.max(0,Math.abs(bend)-tolerance)*.55
        count[m]++
      }
    }
  }
  if(!used)return
  for(let i=0;i<h.length;i++)if(count[i])h[i]+=delta[i]/count[i]
  // Propagate the local bounds from both directions. Averaging the upper
  // and lower envelopes shares a correction between cut and fill instead
  // of always dragging the top of a hill down to meet the valley.
  function envelope(sign:number){
    const z=Float64Array.from(h,v=>sign*v)
    let changed=true
    for(let pass=0;changed&&pass<n;pass++){
      changed=false
      for(let k=0;k<z.length;k++){
        const before=z[k]
        if(k%n)z[k]=Math.min(z[k],z[k-1]+east[k-1])
        if(k>=n)z[k]=Math.min(z[k],z[k-n]+south[k-n])
        if(before!==z[k])changed=true
      }
      for(let k=z.length-1;k>=0;k--){
        const before=z[k]
        if(k%n<n-1)z[k]=Math.min(z[k],z[k+1]+east[k])
        if(k<z.length-n)z[k]=Math.min(z[k],z[k+n]+south[k])
        if(before!==z[k])changed=true
      }
    }
    return z
  }
  const low=envelope(1),high=envelope(-1)
  for(let i=0;i<h.length;i++)h[i]=(low[i]-high[i])/2
}

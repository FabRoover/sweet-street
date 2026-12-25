import type {Town,Point} from './types.js'
import type {Ground} from './relief.js'

type Leg={id:number;a:Point;b:Point;start:number;length:number}

// Elevation rasters describe the ground under a bridge. The deck is an
// estimate from its approaches. The street graph already distinguishes
// an intersection from two unrelated routes crossing at different levels.
export function bridgeDecks(town:Town,ground:Ground){
  const decks=new Map<number,Ground>()
  if(!town.edges?.some(e=>e.bridge))return decks
  const links:number[][]=town.nodes.map(()=>[])
  const connected=new Set<number>()
  const lengths=new Map<number,number>()
  for(const [id,e] of town.edges.entries()){
    const a=town.nodes[e.a],b=town.nodes[e.b]
    if(!a||!b)continue
    if(!e.bridge){connected.add(e.a);connected.add(e.b);continue}
    const length=Math.hypot(b.x-a.x,b.y-a.y)
    if(!length)continue
    lengths.set(id,length)
    links[e.a].push(id);links[e.b].push(id)
  }
  function other(id:number,i:number){
    const e=town.edges[id]
    return i===e.a?e.b:e.a
  }
  // An approach or an actual bridge end is at ground level. Through
  // vertices carry a single continuous deck across every short map edge.
  const distance=new Float64Array(links.length).fill(Infinity)
  const queue:number[]=[]
  const terminal=(i:number)=>links[i].length!==2||connected.has(i)
  for(const [i,edges] of links.entries())if(edges.length&&(connected.has(i)||edges.length===1)){
    distance[i]=0
    queue.push(i)
  }
  for(let k=0;k<queue.length;k++){
    const i=queue[k]
    for(const id of links[i]){
      const j=other(id,i),d=distance[i]+lengths.get(id)!
      if(d<distance[j]){distance[j]=d;queue.push(j)}
    }
  }

  const used=new Set<number>()
  function span(first:number,id:number){
    const legs:Leg[]=[]
    let last=first,length=0
    while(!used.has(id)){
      used.add(id)
      const end=other(id,last),len=lengths.get(id)!
      legs.push({id,a:town.nodes[last],b:town.nodes[end],start:length,length:len})
      length+=len;last=end
      if(terminal(last))break
      id=links[last][0]===id?links[last][1]:links[last][0]
    }
    // Use one longitudinal profile for the whole span. A straight chord
    // keeps the deck over a ravine. The clearance above intervening ground
    // protects streets and water below it without lifting either of them.
    const lift=(d:number)=>Math.min(4.8,.29*d)
    const approach=(s:number)=>Math.min(distance[first]+s,distance[last]+length-s)
    const atNode=(i:number)=>ground(town.nodes[i].x,town.nodes[i].y)+lift(distance[i])
    const h0=atNode(first),h1=atNode(last)
    const count=2*Math.max(2,Math.ceil(length/5)),step=length/count
    const h=new Float64Array(count+1)
    h[0]=h0;h[count]=h1
    let leg=0
    for(let i=1;i<count;i++){
      const s=i*step,t=i/count
      while(leg<legs.length-1&&s>legs[leg].start+legs[leg].length)leg++
      const {a,b,start,length:len}=legs[leg]
      const f=(s-start)/len,x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f
      const chord=h0+(h1-h0)*t+4*t*(1-t)*Math.min(1.2,length*.05)
      h[i]=Math.max(chord,ground(x,y)+lift(approach(s)))
    }
    // Smooth low spots without introducing a dip over a road underneath.
    const copy=h.slice()
    for(let pass=0;pass<5;pass++){
      copy.set(h)
      for(let i=1;i<count;i++)h[i]+=Math.max(0,(copy[i-1]+copy[i+1])*.5-copy[i])*.8
    }
    // Monotone cubic interpolation rounds crests and keeps the tangent
    // continuous through internal map vertices, including reversed edges.
    const slope=new Float64Array(count+1)
    slope[0]=h[1]-h[0];slope[count]=h[count]-h[count-1]
    for(let i=1;i<count;i++){
      const a=h[i]-h[i-1],b=h[i+1]-h[i]
      if(a*b>0)slope[i]=2*a*b/(a+b)
    }
    function profile(s:number){
      if(s<=0)return h0
      if(s>=length)return h1
      const i=Math.min(count-1,Math.floor(s/step)),t=s/step-i
      return h[i]+(h[i+1]-h[i])*t*t*(3-2*t)+t*(1-t)*(slope[i]*(1-t)-slope[i+1]*t)
    }
    for(const {id,a,b,start,length:len} of legs){
      const dx=b.x-a.x,dy=b.y-a.y
      decks.set(id,(x,y)=>{
        const f=Math.min(1,Math.max(0,((x-a.x)*dx+(y-a.y)*dy)/(len*len)))
        const s=start+f*len,d=Math.min(1,approach(s)/8)
        const z=ground(x,y)
        // Match the approach across the full width. Away from the banks
        // the two sides of the deck share a level cross section.
        const bank=d<1?(z-ground(a.x+dx*f,a.y+dy*f))*(1-d*d*(3-2*d)):0
        return Math.max(z,profile(s)+bank)
      })
    }
  }
  for(const [i,edges] of links.entries())if(terminal(i))for(const id of edges)if(!used.has(id))span(i,id)
  // A closed elevated loop may have neither approaches nor end vertices.
  for(const id of lengths.keys())if(!used.has(id))span(town.edges[id].a,id)
  return decks
}

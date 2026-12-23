import { Roads, type Track } from './roads.js'

// Walk through bends without resetting the spacing at every map vertex.
// Both browsers derive the same ordered list and only missing IDs travel
// over the network. A junction can be approached from either direction.
export function starTrail(roads:Roads) {
  const stars:Track[]=[]
  const visited=new Set<number>()
  const {exits}=roads
  const key=(a:number,b:number)=>Math.min(a,b)*exits.length+Math.max(a,b)
  function lay(a:number,b:number){
    const chain:{a:number;b:number;length:number}[]=[]
    let total=0
    while(!visited.has(key(a,b))){
      visited.add(key(a,b))
      const length=exits[a].find(e=>e.to===b)!.length
      chain.push({a,b,length})
      total+=length
      if(exits[b].length!==2)break
      const next=exits[b].find(e=>e.to!==a)!.to
      a=b;b=next
    }
    if(total<9)return
    const pitch=total/Math.max(1,Math.round(total/14))
    let mark=pitch/2
    for(const edge of chain){
      while(mark<edge.length){
        const p=roads.point(edge.a,edge.b,mark/edge.length)
        if(!stars.some(q=>(p.x-q.x)**2+(p.y-q.y)**2<7**2))stars.push(p)
        mark+=pitch
      }
      mark-=edge.length
    }
  }
  for(const [a,adjacent] of exits.entries())if(adjacent.length!==2)for(const e of adjacent)lay(a,e.to)
  // A closed loop may have no junctions at all.
  for(const {a,b} of roads.town.edges)if(!visited.has(key(a,b)))lay(a,b)
  return stars
}

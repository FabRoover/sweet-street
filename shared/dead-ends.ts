import { Roads } from './roads.js'
import type { Point, Town } from './types.js'

export type DeadEnd = {
  from:number; to:number
  point:Point; direction:Point
  width:number
}

// Work from the playable graph, including streets clipped at the edge of the
// course. A shape vertex in the middle of a curve is not a choice of turns.
export function deadEnds(town:Town):DeadEnd[] {
  const roads=new Roads(town),{nodes,exits}=roads
  const signs:DeadEnd[]=[]
  const widths=new Map<number,number>()
  const key=(a:number,b:number)=>Math.min(a,b)*nodes.length+Math.max(a,b)
  for(const e of town.edges)widths.set(key(e.a,e.b),e.width??(e.kind==='path'?3:6))

  // Peel the tips to also find the mouth of a whole branching cul-de-sac.
  // A street between two loops survives, even if it is the only link.
  const degree=exits.map(list=>list.length)
  const tips=degree.flatMap((n,i)=>n===1?[i]:[])
  for(const i of tips){
    degree[i]=0
    for(const {to} of exits[i])if(degree[to]>0&&--degree[to]===1)tips.push(to)
  }

  for(const [from,choices] of exits.entries()){
    if(choices.length<3)continue
    for(const first of choices){
      if(degree[first.to]>0)continue
      const path=[first]
      let prev=from,end=first.to,length=first.length
      while(exits[end].length===2){
        const next=exits[end].find(s=>s.to!==prev)
        if(!next||end===from)break
        path.push(next);prev=end;end=next.to;length+=next.length
      }
      // On a tree with no loop, only sign directions leading to actual tips.
      if(exits[end].length!==1&&!degree[from])continue
      let left=Math.min(10,length*.43),a=from
      for(const step of path){
        const b=step.to
        if(left<=step.length){
          const dx=(nodes[b].x-nodes[a].x)/step.length
          const dy=(nodes[b].y-nodes[a].y)/step.length
          signs.push({from,to:first.to,point:roads.position({a,b,x:nodes[a].x+dx*left,y:nodes[a].y+dy*left}),
            direction:{x:dx,y:dy},width:widths.get(key(a,b))!})
          break
        }
        left-=step.length;a=b
      }
    }
  }
  return signs
}

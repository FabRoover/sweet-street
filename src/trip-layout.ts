import type {Point} from '../shared/types'
import type {Frame,Trip} from '../shared/play'
import {distance,type Roads} from '../shared/roads'
import type {Box} from './landing'

export type Project=(p:Point,height?:number)=>Point
export type TripMarker=Box & Pick<Trip,'kind'|'starts'>

// Highlight exactly the part of each street within reach, including both
// directions along the starting road. A bridge above the zone stays clear.
export function streetBand(roads:Roads,centre:Point,radius:number){
  const start=roads.nearest(centre),d=roads.distances(start)
  const paths:Point[][]=[]
  for(const [i,{a,b}] of roads.town.edges.entries()){
    const length=distance(roads.nodes[a],roads.nodes[b])
    if(length<.01)continue
    const span=(lo:number,hi:number)=>{
      lo=Math.max(0,lo);hi=Math.min(length,hi)
      if(hi<=lo)return
      const steps=Math.ceil((hi-lo)/3)
      const path:Point[]=[]
      for(let step=0;step<=steps;step++){
        path.push(roads.position(roads.point(a,b,(lo+(hi-lo)*step/steps)/length)))
      }
      paths.push(path)
    }
    if(i===roads.index(start.a,start.b)){
      const centre=distance(roads.nodes[a],start)
      span(centre-radius,centre+radius)
    }else{
      const left=radius-d[a],right=length-(radius-d[b])
      if(left>=right)span(0,length)
      else{span(0,left);span(right,length)}
    }
  }
  return paths
}

// Try a sign just above the street first. If the goal is off screen, track
// the screen edge in its direction, sliding clear of the steering thumb,
// nameplates, power buttons and the minimap. Fall back to the small badge.
export function tripSpot(at:Point,origin:Point,w:number,h:number,used:Box[],halfWidth:number){
  for(const width of [halfWidth,21]){
    const fits=(x:number,y:number)=>x>=width+14&&x<=w-width-14&&y>=36&&y<=h-36&&
      !(x-width<w*.42&&y+22>h*.68)&&
      !used.some(p=>Math.abs(p.x-x)<width+p.w+10&&Math.abs(p.y-y)<p.h+30)
    if(at.x>=0&&at.x<=w&&at.y>=0&&at.y<=h){
      const x=Math.max(width+14,Math.min(w-width-14,at.x))
      for(const p of [{x,y:at.y-78},{x,y:at.y+56},{x:at.x+width+48,y:at.y-18},
          {x:at.x-width-48,y:at.y-18}]){
        if(fits(p.x,p.y))return {...p,w:width,h:22}
      }
    }
    let score=Infinity,spot:Box|undefined
    const angle=Math.atan2(at.y-origin.y,at.x-origin.x)
    const test=(x:number,y:number)=>{
      if(!fits(x,y))return
      const offset=angle-Math.atan2(y-origin.y,x-origin.x)
      const cost=Math.hypot(at.x-x,at.y-y)+(1-Math.cos(offset))*Math.min(w,h)
      if(cost<score){score=cost;spot={x,y,w:width,h:22}}
    }
    for(let y=37;y<=h-36;y+=13){test(width+15,y);test(w-width-15,y)}
    for(let x=width+15;x<=w-width-14;x+=13){test(x,37);test(x,h-37)}
    if(spot)return spot
  }
}

export function tapTrip(f:Frame,tap:Point,marker:TripMarker|undefined,project:Project,mini:boolean,scale:number){
  const goal=f.trip
  if(!goal||f.time>=goal.ends)return
  if(!mini&&marker?.kind===goal.kind&&marker.starts===goal.starts&&
    Math.abs(tap.x-marker.x)<=marker.w+4&&Math.abs(tap.y-marker.y)<=marker.h+4)return goal
  const at=project(goal)
  if(mini)return distance(at,tap)<=11?goal:undefined
  if(goal.kind==='picnic'){
    const snack=goal.trail?.find(p=>distance(project(p,4),tap)<Math.max(19,scale*5))
    if(snack)return snack
  }
  if(goal.kind==='chest'||goal.kind==='landmark'||goal.kind==='infestation'){
    if(distance(project(goal,5),tap)<Math.max(23,scale*6))return goal
  }
  if(distance(at,tap)<19)return goal
}

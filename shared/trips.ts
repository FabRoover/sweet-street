import {distance,sameRoad,type Roads,type Track} from './roads.js'
import {infestationRadius,type GameMode,type Trip} from './play.js'
import {waveAt,waveSeconds} from './survival.js'
import type {Point} from './types.js'

export type Stop={kind:Trip['kind'];starts:number;ends:number}
// One travel invitation at a time. Leave the opening seconds for controls
// and the end of each delivery race for banking the last duck.
const duckStops:Stop[]=[
  {kind:'gather',starts:10,ends:26},{kind:'gold',starts:30,ends:46},
  {kind:'landmark',starts:50,ends:67},{kind:'gather',starts:71,ends:87},
  {kind:'gold',starts:91,ends:107}
]
const chaosStops:Stop[]=[
  {kind:'chest',starts:13,ends:23},{kind:'zone',starts:34,ends:49},
  {kind:'landmark',starts:103,ends:117}
]
export function invitation(mode:GameMode,time:number):Stop|undefined{
  if(mode==='apocalypse'){
    const wave=waveAt(time),base=(wave-1)*waveSeconds
    // The usual disasters already occupy even waves from six onwards.
    if(wave>=6&&wave%2===0&&wave%5!==0)return
    const kind=wave%5===0?'escape':wave>=7&&wave%4===3?'infestation':
      wave<=4?wave%2?'picnic':'landmark':wave%8===1?'picnic':'landmark'
    const starts=base+(kind==='escape'?8:6),ends=base+24
    if(time>=starts&&time<ends)return {kind,starts,ends}
  }else if(mode!=='classic'){
    return (mode==='ducks'?duckStops:chaosStops).find(p=>time>=p.starts&&time<p.ends)
  }
}

export function alongRoads(roads:Roads,from:Track){
  const d=roads.distances(from),nodes=roads.nodes
  return (q:Track)=>sameRoad(from,q)?distance(from,q):
    Math.min(d[q.a]+distance(q,nodes[q.a]),d[q.b]+distance(q,nodes[q.b]))
}

// Sample back from the finish along the incoming route. Every fruit or
// duck lies on a connected segment, including bends and elevated crossings.
export function trail(roads:Roads,from:Track,to:Track,count:number,spacing:number){
  const route=roads.route(to,from)
  const out=[to]
  let p:Point=to,step=0,previous=route[0]===to.a?to.b:to.a
  for(const b of route){
    const end=roads.nodes[b],d=distance(p,end)
    while(out.length<count&&step+spacing<=d){
      step+=spacing
      const t=step/d
      out.push({a:previous,b,x:p.x+t*(end.x-p.x),y:p.y+t*(end.y-p.y)})
    }
    if(out.length===count)break
    step-=d
    previous=b;p=end
  }
  return out.reverse()
}

// Remember small patches rather than named roads. A single long boulevard
// may be the entire map. This stays bounded even in an endless team run.
const cell=(q:Point)=>Math.round(q.x/35)*1000+Math.round(q.y/35)
export class StreetVisits{
  private visits=new Map<number,{last:number;heat:number}>()
  private next=0
  sample(players:Track[],time:number){
    if(time<this.next)return
    this.next=time+.5
    for(const p of players){
      const key=cell(p)
      this.visits.set(key,{last:time,heat:Math.min(20,this.heat(p,time)+1)})
    }
  }
  heat(p:Point,time:number){
    const visit=this.visits.get(cell(p))
    return visit?Math.max(0,visit.heat-(time-visit.last)*.45):0
  }
  recent(p:Point,time:number){
    const seen=this.visits.get(cell(p))
    return seen?Math.max(0,1-(time-seen.last)/45):0
  }
}

type Destination={target:Track;origin:Track;walk:number;name?:string}
// Compare travel time on streets, using the slowest normal (non-Dash)
// pace for the crown holder. Ignore disconnected visual fragments.
export function destination(roads:Roads,players:Track[],speed:number,visits:StreetVisits,
                            stop:Stop,previous:Point|undefined,pools:Track[]=[],avoid:Point[]=[]){
  const fields=players.map(p=>alongRoads(roads,p))
  const {kind,starts}=stop
  const max=(stop.ends-starts-2)*speed*.93
  const targetDistance=Math.min(170,5.7*speed)
  let result:Destination|undefined,best=Infinity
  const compare=(target:Track,name?:string,priority=0)=>{
    const travel=fields.map(f=>f(target))
    const walk=Math.min(...travel)
    if(walk<16||walk>max||!travel.every(Number.isFinite))return
    // The danger band follows the street. A slower runner can still
    // escape around a bend, provided the target clears the warning icon.
    if(kind==='infestation'&&(walk<infestationRadius+6||walk>speed*5.8||distance(target,players[0])<19))return
    if(kind==='escape'&&(walk<38||walk>speed*6.4))return
    // Leave enough road for picnic snacks and gatherings before the stop.
    if((kind==='picnic'||kind==='gather')&&walk<34)return
    const next=travel.slice().sort((a,b)=>a-b)[1]??walk
    const crowd=kind==='chest'||kind==='landmark'?Math.min(70,(next-walk)*.6)+(next>max?90:0):0
    const near=previous?Math.max(0,85-distance(previous,target))*.65:0
    const byPool=pools.some(p=>distance(p,target)<23)?45:0
    const blocked=avoid.some(p=>distance(p,target)<15)?115:0
    const score=Math.abs(walk-targetDistance)+visits.recent(target,starts)*42+near+crowd+byPool+blocked-priority
    if(score>=best)return
    best=score
    result={target,name,walk,origin:players[travel.indexOf(walk)]}
  }
  if(kind==='landmark'){
    for(const place of (roads.town.landmarks??[]).slice(0,40)){
      if(!place.name?.trim())continue
      const q=roads.nearest(place)
      const prominent=/^(museum|attraction|arts_centre|theatre|monument|marketplace|castle|tower|stadium|garden)$/.test(place.kind)
      if(q&&distance(place,q)<90)compare(q,place.name,prominent?24:0)
    }
    if(result)return result
  }
  for(const {a,b,name} of roads.town.edges){
    if(kind==='landmark'&&!name?.trim())continue
    const length=distance(roads.nodes[a],roads.nodes[b])
    if(length<.01)continue
    const steps=Math.ceil(length/(kind==='infestation'?3:9))
    for(let j=0;j<steps;j++)compare(roads.point(a,b,(j+.5)/steps),kind==='landmark'?name:undefined)
  }
  return result
}

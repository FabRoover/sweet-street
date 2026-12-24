import type {BuildingInfo,Point,Town} from '../shared/types'
import {siteOf} from '../shared/roof-basis'
import type {Architecture} from './architecture'
import type {Frame,XYZ} from './town-geometry'

type Shaft='chimney'|'mast'
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)

function measure(i:number,ring:Point[],info:BuildingInfo){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,area=0,perimeter=0
  let a=ring[ring.length-1]
  for(const b of ring){
    area+=a.x*b.y-a.y*b.x
    perimeter+=distance(a,b)
    x0=Math.min(x0,b.x);x1=Math.max(x1,b.x)
    y0=Math.min(y0,b.y);y1=Math.max(y1,b.y)
    a=b
  }
  const top=info.height!,base=info.base??0,span=Math.max(x1-x0,y1-y0)
  const round=ring.length>=6&&Math.abs(area)*2*Math.PI>.86*perimeter**2
  return {i,info,x:(x0+x1)/2,y:(y0+y1)/2,top,base,h:top-base,span,round}
}
type Part=ReturnType<typeof measure>
const structural=/^(industrial|warehouse|factory|power_station|art_gallery|museum|gallery|tower|attraction|chimney|mast|antenna)$/

// An isolated cylinder might be a minaret or an apartment tower. Require
// matching raised flues on separate wide piers in the same mapped building.
function stacks(parts:Part[],out:Map<number,Shaft>){
  if(parts.length<4||parts.length>96)return
  const pipes=parts.filter(p=>p.round&&p.span>=2&&p.span<16&&p.h>3.5*p.span&&p.h>=18&&p.base>=8&&
    parts.some(q=>!q.round&&q.span>=1.45*p.span&&distance(p,q)<p.span*.55&&
      Math.abs(q.top-p.base)<p.span&&q.h>p.span))
  for(const p of pipes){
    if(pipes.some(q=>distance(p,q)>p.span*1.5&&Math.abs(p.span-q.span)<p.span*.18&&
      Math.abs(p.top-q.top)<2&&Math.abs(p.base-q.base)<2&&p.info.colour===q.info.colour))
      out.set(p.i,'chimney')
  }
}

export function structuralShafts(town:Town):Map<number,Shaft>{
  const out=new Map<number,Shaft>(),groups=new Map<number,Part[]>(),high:Part[]=[]
  const info=town.buildingInfo??[]
  for(const [i,b] of info.entries()){
    const ring=town.buildings[i]
    if(!b?.height||b.height<8||!ring||ring.length<3||ring.length>80||
      b.survey||b.roofShape||b.levels||b.material==='glass'||b.holes?.length||
      ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))>=town.radius))continue
    const root=info[b.group??i]??b
    if((root.kind&&!structural.test(root.kind))||(b.kind&&!structural.test(b.kind))||
      siteOf(town,b)||(root!==b&&siteOf(town,root)))continue
    const kind=b.kind??root.kind
    const p=measure(i,ring,b)
    if(!p.span||p.h<=0||!Number.isFinite(p.h))continue
    if(kind==='chimney'&&p.round&&p.h>p.span*2)out.set(i,'chimney')
    if((kind==='mast'||kind==='antenna')&&p.h>p.span*5)out.set(i,'mast')
    if(b.group!=null&&kind!=='tower'&&kind!=='attraction'){
      if(!groups.has(b.group))groups.set(b.group,[])
      groups.get(b.group)!.push(p)
    }
    if(p.top>=65&&p.span<80&&(!kind||kind==='tower'||kind==='attraction'))high.push(p)
  }
  for(const parts of groups.values())stacks(parts,out)

  // A narrow structural core, a broad raised observation deck and multiple
  // concentric antenna sections. Tile cuts can leave these parts ungrouped.
  const cores=high.filter(p=>!p.base&&p.round&&p.top>120&&p.h>8*p.span)
  if(cores.length>16)return out
  for(const core of cores){
    const near=high.filter(p=>distance(p,core)<core.span*.48&&p.round)
    const deck=near.find(p=>p.span>core.span*1.5&&p.base>core.top*.5&&p.top<=core.top&&p.h<p.span)
    if(!deck)continue
    const aerial=near.filter(p=>p.base>=deck.top&&p.span<core.span*.8&&
      p.top>core.top&&distance(p,core)<core.span*.16)
    if(aerial.length<2||!aerial.some(p=>p.span<core.span*.32&&p.h>p.span*4))continue
    out.set(core.i,'mast')
    for(const p of aerial)out.set(p.i,'mast')
    // Buttresses meet the deck from below and share the core's material.
    if(core.info.colour!=null)for(const p of high){
      if(!p.base&&!p.round&&p.info.colour===core.info.colour&&p.span<core.span*1.5&&
        Math.abs(p.top-deck.base)<1&&distance(p,core)<deck.span*.65)out.set(p.i,'mast')
    }
  }
  return out
}

// Keep the bottom contour and the full measured vertical interval. Render
// coping and a recessed flue, or solid piers and telescoping metal collars.
export function drawShaft(f:Frame,ring:Point[],profile:Architecture,type:Shaft):void{
  const {wall,base,top}=profile
  const x=ring.reduce((a,p)=>a+p.x,0)/ring.length,y=ring.reduce((a,p)=>a+p.y,0)/ring.length
  const chimney=type==='chimney',collar=Math.min((top-base)*.04,chimney?1.2:.65)
  const point=(p:Point,h:number,k:number):XYZ=>[x+k*(p.x-x),h,y+k*(p.y-y)]
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length],w=distance(a,b)
    if(!w)continue
    const light=f.light((b.y-a.y)/w,.08,(a.x-b.x)/w)
    const band=(colour:number,low:number,high:number,r:number,s:number,tone=light)=>
      f.quad(colour,point(a,low,r),point(b,low,r),point(b,high,s),point(a,high,s),tone*.83,tone*1.08)
    if(chimney){
      band(wall,base,top-collar,1,.79)
      band(wall,top-collar,top-collar*.8,.79,.88)
      band(wall,top-collar*.8,top,.88,.88,light*1.1)
      band(wall,top,top,.88,.62,1.14)
      band(0x615164,top,top-2*collar,.62,.58)
      band(0x393348,top-2*collar,top-2*collar,.58,0)
    }else{
      band(wall,base,top-collar,1,1)
      band(0x79889a,top-collar,top,1,1)
      band(wall,top,top,1,0,1.1)
    }
    if(base>0)band(wall,base,base,1,0,.58)
  }
}

import type {BuildingInfo,Point,Town} from '../shared/types'
import {siteOf} from '../shared/roof-basis'
import {measure} from '../shared/outlines'
import {assemble} from './assembly'

type Edge={i:number;group:number;cut:number;from:number;to:number;side:number}
type Pair={a:Edge;b:Edge}
const cache=new WeakMap<Town,Town>()
const landmarkKinds=new Set(['place_of_worship','monument','tower','castle','museum','stadium','attraction','theatre','town_hall'])

// An actual vector tile cut leaves one straight edge and all other points
// strictly to one side. Do not try to stitch courtyards or multiple cuts.
function edge(ring:Point[],i:number,group:number,axis:'x'|'y',seam:number):Edge|undefined {
  const along=axis==='x'?'y':'x'
  let cut=-1,side=0,n=0
  for(let j=0;j<ring.length;j++){
    const d=ring[j][axis]-seam
    if(Math.abs(d)<.06){
      n++
      if(Math.abs(ring[(j+1)%ring.length][axis]-seam)<.06)cut=j
    }else if(side*d<0)return
    else side=Math.sign(d)
  }
  if(n!==2||cut<0||!side)return
  const from=ring[cut][along],to=ring[(cut+1)%ring.length][along]
  if(Math.abs(from-to)<4)return
  return {i,group,cut,from,to,side}
}

function compatible(a:BuildingInfo,b:BuildingInfo){
  return a.height===b.height&&(a.base??0)===(b.base??0)&&a.colour===b.colour&&
    a.material===b.material&&a.roofMaterial===b.roofMaterial&&a.roofShape===b.roofShape&&
    a.roofColour===b.roofColour&&a.roofRise===b.roofRise&&a.levels===b.levels
}

// Both contours have the same winding. Walk around each exterior, dropping
// the reversed seam pair and retaining a single copy of each endpoint.
function stitch(a:Point[],i:number,b:Point[],j:number,tolerance=.12){
  const ring=a.slice(i+1).concat(a.slice(0,i+1))
  for(let k=2;k<b.length;k++)ring.push(b[(j+k)%b.length])
  // Drop a seam vertex only if it falls on the continuation of a wall.
  // Otherwise a square or octagon would gain two artificial sides.
  for(const k of [a.length-1,0]){
    if(ring.length<=3)break
    const p=ring[(k+ring.length-1)%ring.length],q=ring[k],r=ring[(k+1)%ring.length]
    const dx=r.x-p.x,dy=r.y-p.y,len=Math.hypot(dx,dy)
    if(len>1&&Math.abs(dx*(q.y-p.y)-dy*(q.x-p.x))<tolerance*len)ring.splice(k,1)
  }
  return ring
}

// A POI only labels the tile containing its anchor. Require matching pieces
// on multiple levels before transferring that identity to the other half.
// The renderer keeps original indices so stored maps and the graph are intact.
export function joinLandmarkParts(town:Town):Town{
  const prior=cache.get(town)
  if(prior)return prior
  const result=assemble(joinSeams(joinHouses(town)))
  cache.set(town,result)
  cache.set(result,result)
  return result
}

// Two ordinary buildings can touch along a real party wall. Only remove a
// cut when both exterior walls continue straight across the tile boundary.
// Require an oblique crossing too. Rows of aligned rectangular houses are
// indistinguishable from a split terrace without a source building ID.
function throughWalls(r:Point[],i:number,s:Point[],j:number,axis:'x'|'y'){
  const along=axis==='x'?'y':'x'
  let oblique=false
  function straight(a:Point,p:Point,b:Point){
    const x=a.x-p.x,y=a.y-p.y,u=b.x-p.x,v=b.y-p.y
    const l=Math.hypot(x,y),m=Math.hypot(u,v)
    if(Math.min(l,m)<.4||x*u+y*v>-.975*l*m||Math.abs(x*v-y*u)>.33*Math.max(l,m))return false
    if(Math.abs(a[along]-b[along])>.5&&Math.abs(a[along]-b[along])>.1*(l+m))oblique=true
    return true
  }
  return straight(r[(i+r.length-1)%r.length],r[i],s[(j+2)%s.length])&&
    straight(r[(i+2)%r.length],r[(i+1)%r.length],s[(j+s.length-1)%s.length])&&oblique
}

export function houseCuts(town:Town):Pair[]{
  const {grid,buildings,buildingInfo:info}=town
  if(!grid||!info||!(grid.width>town.radius))return []
  const pairs:Pair[]=[]
  const labelled=new Set(town.landmarks?.map(l=>l.building))
  for(const b of info)if(b?.group!=null)labelled.add(b.group)
  const simple=(b:BuildingInfo)=>b?.height&&!b.base&&!b.survey&&!b.holes?.length&&
    b.group==null&&!b.name&&b.landmark==null
  for(const axis of ['x','y'] as const){
    const seam=(Math.round(grid[axis])-grid[axis])*grid.width
    if(Math.abs(seam)>=town.radius-1)continue
    const along=axis==='x'?'y':'x'
    const other=(Math.round(grid[along])-grid[along])*grid.width
    // Exact reversed endpoints, one pair only. Reject cuts through two
    // boundaries, stacked parts and surveyed, named or multi-ring buildings.
    const cuts=new Map<string,Edge[]>()
    for(const [i,ring] of buildings.entries()){
      if(ring.length<3)continue
      const e=edge(ring,i,i,axis,seam)
      if(!e||ring.some(p=>Math.abs(p[along]-other)<.06))continue
      const key=Math.min(e.from,e.to)+','+Math.max(e.from,e.to)
      const group=cuts.get(key)
      if(group)group.push(e)
      else cuts.set(key,[e])
    }
    for(const pair of cuts.values()){
      if(pair.length!==2)continue
      const [a,b]=pair,i=a.i,j=b.i,u=info[i],v=info[j]
      if(a.side===b.side||a.from!==b.to||a.to!==b.from||labelled.has(i)||labelled.has(j)||
        !simple(u)||!simple(v)||u.kind!==v.kind||!compatible(u,v))continue
      const r=buildings[i],s=buildings[j]
      if(r[a.cut][axis]!==s[(b.cut+1)%s.length][axis]||s[b.cut][axis]!==r[(a.cut+1)%r.length][axis]||
        !throughWalls(r,a.cut,s,b.cut,axis))continue
      pairs.push({a,b})
    }
  }
  return pairs
}

function joinHouses(town:Town):Town{
  const pairs=houseCuts(town)
  if(!pairs.length)return town
  const buildings=town.buildings.slice(),buildingInfo=town.buildingInfo!.slice()
  for(const {a,b} of pairs){
    const r=buildings[a.i],s=buildings[b.i],u=buildingInfo[a.i],v=buildingInfo[b.i]
    buildings[a.i]=stitch(r,a.cut,s,b.cut,1e-7)
    buildings[b.i]=[]
    // Image samples are per tile. Prefer the larger patch when both exist.
    if(v.imageColour!=null&&(u.imageColour==null||measure(s).area>measure(r).area))buildingInfo[a.i]=v
    buildingInfo[b.i]={}
  }
  return {...town,buildings,buildingInfo}
}

function joinSeams(town:Town):Town{
  const {grid,buildingInfo:info,landmarks}=town
  if(!grid||!info||!landmarks?.length||!(grid.width>town.radius))return town
  const labelled=new Set(landmarks.map(m=>m.building))
  const named=new Set<number>()
  for(const m of landmarks){
    if(m.building==null||!landmarkKinds.has(m.kind))continue
    const root=info[m.building]
    if(root?.group===m.building&&!siteOf(town,root))named.add(m.building)
  }
  if(!named.size)return town
  const proposals=new Map<number,Map<number,Pair[]>>()
  const blocked=new Set<number>()
  for(const b of info)if(b.group!=null&&(b.name||b.landmark!=null))blocked.add(b.group)
  for(const axis of ['x','y'] as const){
    const seam=(Math.round(grid[axis])-grid[axis])*grid.width
    if(Math.abs(seam)>=town.radius-1)continue
    const left:Edge[]=[],right:Edge[]=[]
    for(const [i,b] of info.entries()){
      if(b.group==null||!b.height||b.survey||b.holes?.length||!town.buildings[i]?.length)continue
      const e=edge(town.buildings[i],i,b.group,axis,seam)
      if(!e)continue
      if(named.has(b.group))left.push(e)
      else if(!labelled.has(b.group)&&!blocked.has(b.group)&&info[b.group]?.group===b.group)right.push(e)
    }
    for(const a of left)for(const b of right){
      // The vector tile grid is quantised, so intersections on the shared
      // line can differ by a few decimetres after clipping and rounding.
      if(a.side===b.side||Math.abs(a.from-b.to)>.31||Math.abs(a.to-b.from)>.31||
          !compatible(info[a.i],info[b.i]))continue
      const groups=proposals.get(a.group)??new Map<number,Pair[]>()
      const pairs=groups.get(b.group)??[]
      pairs.push({a,b})
      groups.set(b.group,pairs)
      proposals.set(a.group,groups)
    }
  }
  const claims=new Set<number>(),ambiguous=new Set<number>()
  for(const groups of proposals.values())for(const id of groups.keys()){
    if(claims.has(id))ambiguous.add(id)
    claims.add(id)
  }
  let result:Town|undefined
  for(const [root,groups] of proposals){
    if(groups.size!==1)continue
    const [[other,pairs]]=groups
    if(ambiguous.has(other)||pairs.length<2||!pairs.some(({a})=>info[a.i].base)||
       new Set(pairs.map(({a})=>info[a.i].height)).size<2||
       new Set(pairs.map(({a})=>a.i)).size!==pairs.length||
       new Set(pairs.map(({b})=>b.i)).size!==pairs.length)continue
    result??={...town,buildings:town.buildings.slice(),buildingInfo:info.slice()}
    const metadata=result.buildingInfo!,owner=info[root]
    for(const [i,b] of info.entries())if(b.group===other)
      metadata[i]={...b,group:root,landmark:owner.landmark,name:owner.name,kind:owner.kind}
    for(const {a,b} of pairs){
      result.buildings[a.i]=stitch(town.buildings[a.i],a.cut,town.buildings[b.i],b.cut)
      result.buildings[b.i]=[]
      metadata[b.i]={}
    }
  }
  return result??town
}

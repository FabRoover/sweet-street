import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {ShapeUtils, Vector2} from 'three'

// Measure the actual display copy, including seam repairs, widened streets,
// inferred bridge decks and roof profiles. Compile the current sources once
// per audit so that a rerun includes local fixes even before building dist.
const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../../',import.meta.url)),contents:`
    export {joinLandmarkParts} from './src/join-landmarks'
    export {edgeFragments} from './src/edge-fragments'
    export {streetLayout} from './src/streets'
    export {architecture} from './src/architecture'
    export {roofTriangles} from './src/roof-triangles'
    export {roadPlan,waterTest,at} from './src/paving'
    export {contains,measure as bounds} from './shared/outlines'
    export {relief} from './shared/relief'
    export {validTerrain} from './shared/terrain'
  `},bundle:true,platform:'node',format:'esm',write:false
})
const {joinLandmarkParts,edgeFragments,streetLayout,architecture,roofTriangles,roadPlan,waterTest,at,contains,bounds,relief,validTerrain}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

// Town coordinates are local metres. Bound the search even if a malformed
// input contains Mercator world coordinates instead of a cropped outline.
const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&Math.max(Math.abs(p.x),Math.abs(p.y))<=2000
const ring=r=>Array.isArray(r)&&r.length>=3&&r.every(point)&&bounds(r).area>0
const index=(list,i)=>Number.isInteger(i)&&i>=0&&i<list.length
const round=n=>Math.round(n*10)/10

function roads({nodes,edges},metrics,error,review){
  const links=nodes.map(()=>[])
  if(!nodes.length||!nodes.every(point)||!edges.length)return error('roads','No usable road graph')
  for(const [i,e] of edges.entries()){
    if(!e||!index(nodes,e.a)||!index(nodes,e.b))return error('roads','Missing endpoint on edge '+i)
    const a=nodes[e.a],b=nodes[e.b]
    if(a.x===b.x&&a.y===b.y)return error('roads','Zero length edge '+i)
    links[e.a].push(e.b)
    links[e.b].push(e.a)
  }
  const seen=new Set([0])
  for(const node of seen)for(const next of links[node])seen.add(next)
  if(seen.size!==nodes.length)return error('disconnected',`${nodes.length-seen.size} road nodes unreachable from node 0`)
  metrics.loops=edges.length-nodes.length+1
  metrics.junctions=links.filter(l=>l.length>2).length
  metrics.bridges=edges.filter(e=>e.bridge).length
  if(nodes.length<8||!metrics.loops&&metrics.junctions<3)
    review('sparse-routes',`Nodes ${nodes.length} · junctions ${metrics.junctions} · independent loops ${metrics.loops}`)
  return true
}

function triangulatedArea(outer,inner,roof){
  const [shell,...gaps]=[outer,...inner].map(r=>r.map(p=>new Vector2(p.x,p.y)))
  if(roof){
    if(ShapeUtils.area(shell)<0)shell.reverse()
    for(const h of gaps)if(ShapeUtils.area(h)>0)h.reverse()
  }
  const original=ShapeUtils.triangulateShape(shell,gaps)
  const points=[shell,...gaps].flat()
  const area=triangles=>{
    let sum=0
    for(const [a,b,c] of triangles)sum+=Math.abs(ShapeUtils.area([points[a],points[b],points[c]]))
    return sum
  }
  const originalArea=area(original)
  if(!roof||Math.abs(roof.area-originalArea)<.01)return originalArea
  const repaired=area(roofTriangles([shell,...gaps]))
  if(Math.abs(roof.area-repaired)<.01){
    roof.metrics.roofRepairs++
    roof.metrics.roofAreaCorrected+=Math.abs(roof.area-originalArea)
  }
  return repaired
}

// Compare dry land subtracted by the coastline with the triangles sent to
// Three.js. Merely checking a ring's winding misses islands filled by earcut.
function shores(town,metrics,error,review){
  const holes=town.waterHoles??{}
  for(const [key,list] of Object.entries(holes)){
    if(!index(town.water,Number(key))||String(Number(key))!==key||!Array.isArray(list)||!list.every(ring))
      return error('coastline','Malformed or orphaned island on water area '+key)
    metrics.waterHoles+=list.length
  }
  let delta=0
  for(const [i,outer] of town.water.entries()){
    const inner=holes[i]??[]
    const expected=bounds(outer).area-inner.reduce((s,h)=>s+bounds(h).area,0)
    if(expected<-.5)return error('coastline','Island area exceeds enclosing water on polygon '+i)
    delta+=Math.abs(triangulatedArea(outer,inner)-expected)
  }
  metrics.waterMeshDelta=round(delta)
  if(delta>5)review('water-mesh',round(delta)+' m² mismatch between water outlines and rendered triangles')
  return true
}

const nonflat=/^(dome|onion|cone|conical|gable|gabled|hip|hipped|half_hipped|pyramid|pyramidal|barrel|round|mansard|gambrel|skillion)$/

function facades(town,plan,wet,metrics,error,review){
  const bins=new Map(),counts=new Map()
  const bucket=(x,y)=>Math.floor(x/25)+1000*Math.floor(y/25)
  let inundated=0,grounded=0,extreme=0,block=0,delta=0
  for(const [i,r] of town.buildings.entries()){
    if(!r.length||plan.slabs.has(i))continue // absorbed seam or bridge slab
    const info=town.buildingInfo?.[i]??{}
    const holes=info.holes??[],box=bounds(r)
    const area=box.area-holes.reduce((s,h)=>s+bounds(h).area,0)
    if(area<-.5)return error('building','Courtyards larger than building '+i)
    const p=architecture(town,i)
    if(!(0<=p.base&&p.base<=p.eave&&p.eave<=p.top&&Number.isFinite(p.top)))
      return error('roof','Invalid base, eaves or peak on building '+i)
    metrics.buildings++
    metrics.maxHeight=Math.max(metrics.maxHeight,p.top)
    if(p.form==='flat')metrics.flatRoofs++
    // buildings.ts uses the ordinary slab for courtyards even on a church.
    // The special spire, shaft and landmark roofs require a solid footprint.
    if(p.site||p.detail?.dialPanel||!holes.length&&(p.detail?.structure||p.detail?.spire||p.detail?.taper))continue
    if((!p.detail||holes.length)&&!p.perimeter)delta+=Math.abs(triangulatedArea(r,holes,{area,metrics})-area)
    if(p.form==='flat'&&nonflat.test(info.roofShape))metrics.missingRoofForms++
    if(info.height>900||info.survey?.height>900)extreme++
    if(p.base>0||area<36)continue
    const {minX,minY,maxX,maxY}=box
    const footprint={ring:r,holes,...box}
    const mid={x:(minX+maxX)/2,y:(minY+maxY)/2}
    if(contains(footprint,mid,0)){
      grounded++
      if(wet(mid))inundated++
    }
    counts.set(p.top,(counts.get(p.top)??0)+1)
    if(p.form==='flat'&&p.top>55&&area>600&&!info.roofShape&&!info.levels&&!info.survey&&
      info.group==null&&/^(church|cathedral|place_of_worship|temple|mosque|monastery|chapel|synagogue)$/.test(info.kind))block++
    // A 25 m index keeps road samples local even in dense city centres.
    for(let x=25*Math.floor(minX/25);x<=maxX;x+=25)for(let y=25*Math.floor(minY/25);y<=maxY;y+=25){
      const k=bucket(x,y)
      if(!bins.has(k))bins.set(k,[])
      bins.get(k).push(footprint)
    }
  }
  metrics.wetBuildings=inundated
  metrics.roofMeshDelta=round(delta)
  metrics.roofAreaCorrected=round(metrics.roofAreaCorrected)
  metrics.commonHeightBuildings=Math.max(0,...counts.values())
  if(!metrics.buildings)review('no-buildings','No building footprints on this map. Check for open land or patchy source coverage.')
  if(delta>10)review('roof-mesh',round(delta)+' m² mismatch between building outlines and roof triangles')
  if(inundated>=4&&inundated>.25*grounded)
    review('wet-buildings',`${inundated} of ${grounded} sampled ground-level building centres stand in water. Mapped bridge segments ${metrics.bridges}.`)
  if(metrics.missingRoofForms)review('roof-form','Pitched or curved roofs with a flat profile · '+metrics.missingRoofForms)
  if(extreme)review('height-limit','Building parts reaching the 900 m height cap · '+extreme)
  if(block)review('flat-sanctuary','Large places of worship with flat roofs above 55 m and no measured roof or storey count · '+block)
  return point=>bins.get(bucket(point.x,point.y))?.some(b=>
    point.x>b.minX&&point.x<b.maxX&&point.y>b.minY&&point.y<b.maxY&&contains(b,point,0))
}

function sample(town,plan,wet,inside,metrics,error,review){
  const ground=relief(town)
  if(ground.cells){
    let min=Infinity,max=-Infinity
    for(let i=0;i<=ground.cells;i++)for(let j=0;j<=ground.cells;j++){
      const z=ground.height(ground.step*i-town.radius,ground.step*j-town.radius)
      min=Math.min(z,min);max=Math.max(z,max)
    }
    metrics.terrainRange=round(max-min)
  }
  let total=0,submerged=0,covered=0,dryLength=0,grade=0
  for(const p of plan.paths){
    total+=p.len
    if(p.e.bridge)continue
    dryLength+=p.len
    const n=Math.ceil(p.len/3),step=p.len/n
    for(let j=0;j<n;j++){
      const q=at(p,(j+.5)*step)
      if(wet(q))submerged+=step
      if(inside(q))covered+=step
      if(ground.cells&&p.e.surface!=='steps'&&p.e.kind!=='path'){
        const dz=ground.at(at(p,(j+1)*step))-ground.at(at(p,j*step))
        grade=Math.max(grade,Math.abs(dz)/step)
      }
    }
  }
  metrics.roadMetres=round(total)
  metrics.wetStreetMetres=round(submerged)
  metrics.coveredStreetMetres=round(covered)
  metrics.inferredDecks=plan.sections.filter(p=>!p.e.bridge).length
  metrics.maxRoadGradePct=round(grade*100)
  if(!Number.isFinite(grade+metrics.terrainRange))return error('terrain','Non-finite draped road or ground height')
  // Piers, covered markets, gateways and unmapped bridges are legitimate.
  // Flag substantial conflicts only and keep these counts out of hard errors.
  if(submerged>Math.max(50,.12*dryLength))
    review('wet-streets',`${round(submerged)} m of ${round(dryLength)} m of unmarked street crosses water, ${metrics.inferredDecks} inferred decks`)
  if(covered>Math.max(50,.05*dryLength))
    review('covered-streets',`${round(covered)} m of ${round(dryLength)} m of non-bridge streets overlap ground-level buildings`)
  if(grade>.3)review('steep-road',`Draped road reaches ${metrics.maxRoadGradePct}% grade`)
}

export async function measure(town){
  const metrics={seamRepairs:0,edgeFragments:0,roofRepairs:0,roofAreaCorrected:0,
    waterMeshDelta:0,roofMeshDelta:0,wetBuildings:0,commonHeightBuildings:0,
    nodes:0,edges:0,loops:0,junctions:0,roadMetres:0,bridges:0,inferredDecks:0,wetStreetMetres:0,
    coveredStreetMetres:0,buildings:0,flatRoofs:0,maxHeight:0,missingRoofForms:0,waterHoles:0,
    terrainRange:0,maxRoadGradePct:0,terrainSamples:0}
  const findings=[],result={metrics,findings}
  const add=level=>(code,detail)=>{findings.push({level,code,detail})}
  const error=add('error'),review=add('review')
  if(!town||!Number.isFinite(town.radius)||town.radius<=0||
    ![town.nodes,town.edges,town.water,town.buildings].every(Array.isArray)){
    error('format','Map missing its bounds, roads, water or buildings arrays')
    return result
  }
  metrics.nodes=town.nodes.length
  metrics.edges=town.edges.length
  if(!roads(town,metrics,error,review))return result
  if(!town.water.every(ring)||!town.buildings.every(ring)||town.buildingInfo!=null&&(
    !Array.isArray(town.buildingInfo)||town.buildingInfo.some(b=>!b||
      b.holes&&(!Array.isArray(b.holes)||!b.holes.every(ring))||b.group!=null&&!index(town.buildings,b.group)))){
    error('outline','Invalid water, building, courtyard or group geometry')
    return result
  }
  const grid=town.scenery?.terrain
  if(grid&&!validTerrain(grid)){
    error('terrain','Elevation grid has invalid dimensions or samples')
    return result
  }
  metrics.terrainSamples=grid?.heights.length??0
  if(!shores(town,metrics,error,review))return result
  const view=streetLayout(joinLandmarkParts(town))
  const fragments=new Set(edgeFragments(town))
  metrics.edgeFragments=[...fragments].filter(i=>!view.buildings[i].length).length
  metrics.seamRepairs=view.buildings.filter((r,i)=>!r.length&&town.buildings[i].length>=3&&
    !fragments.has(i)&&town.buildingInfo?.[i]?.group==null).length
  const plan=roadPlan(view),wet=waterTest(view)
  const inside=facades(view,plan,wet,metrics,error,review)
  if(inside)sample(view,plan,wet,inside,metrics,error,review)
  return result
}

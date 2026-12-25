import test from 'node:test'
import assert from 'node:assert/strict'
import {measure} from './audit/measure.mjs'

const square=(x,y,r)=>[{x:x-r,y:y-r},{x:x+r,y:y-r},{x:x+r,y:y+r},{x:x-r,y:y+r}]
function town(){
  const nodes=[],edges=[]
  for(let i=0;i<9;i++){
    nodes.push({x:(i%3-1)*50,y:(Math.floor(i/3)-1)*50})
    if(i%3)edges.push({a:i-1,b:i})
    if(i>2)edges.push({a:i-3,b:i})
  }
  return {radius:100,nodes,edges,parks:[],water:[square(0,0,100)],
    waterHoles:{0:[square(0,0,75).reverse()]},
    buildings:[square(-25,-25,9),square(25,-25,9),square(-25,25,9),square(25,25,9)],
    buildingInfo:[{height:9},{height:14,roofShape:'gabled'},{height:5},{height:12}]}
}
function has(run,code,level='error'){
  assert.ok(run.findings.some(f=>f.code===code&&f.level===level),JSON.stringify(run.findings))
}

test('the audit detects a swallowed island independently of water triangulation',async()=>{
  const good=town(),original=structuredClone(good)
  const {metrics:m,findings}=await measure(good)
  assert.deepEqual(findings,[])
  assert.deepEqual(good,original)
  assert.ok(Object.values(m).every(Number.isFinite))
  assert.equal(m.loops,4)
  assert.equal(m.junctions,5)
  assert.equal(m.roadMetres,600)
  assert.equal(m.wetStreetMetres,0)
  assert.equal(m.waterHoles,1)
  assert.equal(m.waterMeshDelta,0)
  assert.equal(m.flatRoofs,3)
  delete original.waterHoles
  const bad=await measure(original)
  has(bad,'wet-streets','review')
  has(bad,'wet-buildings','review')
  assert.equal(bad.metrics.wetStreetMetres,600)
  assert.equal(bad.metrics.inferredDecks,12)
  assert.equal(bad.metrics.wetBuildings,4)
})

test('marked bridges and raised structures are distinct from ground-level conflicts',async()=>{
  const a=town()
  a.water=[square(0,0,60)]
  delete a.waterHoles
  for(const e of a.edges)e.bridge=true
  a.buildings=[square(0,0,63)]
  a.buildingInfo=[{height:19,base:7}]
  const deck=await measure(a)
  assert.deepEqual(deck.findings,[])
  assert.equal(deck.metrics.bridges,12)
  assert.equal(deck.metrics.inferredDecks,0)
  const b=structuredClone(a)
  b.water=[]
  for(const e of b.edges)delete e.bridge
  assert.equal((await measure(b)).metrics.coveredStreetMetres,0)
  const c=structuredClone(b)
  delete c.buildingInfo[0].base
  has(await measure(c),'covered-streets','review')
})

test('invalid graph endpoints and unreachable components stop unsafe rendering checks',async()=>{
  const missing=town(),unreachable=town()
  missing.edges[2].a=99
  unreachable.nodes.push({x:88,y:88})
  has(await measure(missing),'roads')
  has(await measure(unreachable),'disconnected')
})

test('bad contours, height profiles and island references are errors',async()=>{
  const shell=town(),orphan=town(),height=town(),giant=town()
  shell.buildings[0][0].x=NaN
  orphan.waterHoles={1:orphan.waterHoles[0]}
  height.buildingInfo[0].survey={height:17,rise:-8,form:'gabled'}
  giant.buildingInfo[0].height=1120
  has(await measure(shell),'outline')
  has(await measure(orphan),'coastline')
  has(await measure(height),'roof')
  has(await measure(giant),'height-limit','review')
})

test('missing optional elevation is distinct from a broken grid or measured slope',async()=>{
  const t=town()
  assert.equal((await measure(t)).metrics.terrainSamples,0)
  const h=town(),heights=[-8,0,8,-8,0,8,-8,0,8]
  h.scenery={sources:['dem'],trees:[],groves:[],lawns:[],terrain:{size:3,heights}}
  const run=await measure(h)
  assert.deepEqual(run.findings,[])
  assert.equal(run.metrics.terrainSamples,9)
  assert.equal(run.metrics.terrainRange,16)
  assert.equal(run.metrics.maxRoadGradePct,8)
  const broken=structuredClone(h)
  broken.scenery.terrain.heights.pop()
  has(await measure(broken),'terrain')
})

test('a notch and a courtyard touching a clipped wall keep their correct roof area after rotation',async()=>{
  const angle=Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
  const rotate=points=>points.map(([x,y])=>({x:x*c-y*s,y:x*s+y*c}))
  const wall=rotate([[0,0],[20,0],[20,20],[0,20]])
  const courtyard=rotate([[20,5],[8,5],[8,12],[20,12]])
  const notch=rotate([[20,20],[15,15],[20,10],[15,5],[7,12],[0,6],[-4,0],[0,-12],[15,-9],[20,-4]])
  const t=town()
  // Keep the road inset away from the already transformed test buildings.
  for(const p of t.nodes){p.x=p.x/4-50;p.y=p.y/4-50}
  t.buildings=[wall,notch]
  t.buildingInfo=[{height:19,holes:[courtyard]},{height:7}]
  const original=structuredClone(t)
  const run=await measure(t)
  assert.deepEqual(run.findings,[])
  assert.equal(run.metrics.roofRepairs,2)
  assert.equal(run.metrics.roofMeshDelta,0)
  assert.deepEqual(t,original)
})

test('a clipped corner can have one exact contact and a second slightly rotated edge',async()=>{
  const t=town()
  for(const p of t.nodes){p.x=p.x/4-50;p.y=p.y/4-50}
  const cut=shift=>[[0,0],[40,0],[40,20+shift],[50,20],[50,10],[49,9],[50,8],[50,20],[0,20]]
    .map(([x,y])=>({x,y}))
  t.buildings=[cut(.0002)]
  t.buildingInfo=[{height:10}]
  const original=structuredClone(t)
  const fixed=await measure(t)
  assert.equal(fixed.metrics.roofRepairs,1)
  assert.equal(fixed.metrics.roofMeshDelta,0)
  assert.deepEqual(t,original)
  // A nearby edge alone is insufficient if the true area still disagrees.
  const other={...t,buildings:[cut(.0005)]}
  const wrong=await measure(other)
  assert.equal(wrong.metrics.roofRepairs,0)
  has(wrong,'roof-mesh','review')
})

test('two courtyards on different walls of a landmark use the ordinary roof mesh',async()=>{
  // Keep the precision of the oblique street inset. Rounding to centimetres
  // hides the near-contact at the second opening.
  const points=ring=>ring.map(([x,y])=>({x,y}))
  const t=town()
  for(const p of t.nodes){p.x=p.x/4-60;p.y=p.y/4-60}
  t.buildings=[points([[18.413501,-36.801555],[30,-18.59663],[30,37.092237],
    [17.478652,44.91579],[-33.117173,-37.577402]])]
  t.buildingInfo=[{height:25,kind:'place_of_worship',holes:[
    points([[19.973192,-17.162531],[30,-1.354881],[30,14.202329],
      [19.959216,21.374861],[2.576368,-5.932525]]),
    points([[-2.472037,-37.116008],[-.671227,-34.116843],[-11.402991,-27.442702],
      [-17.501817,-37.342297]])
  ]}]
  const original=structuredClone(t)
  const {metrics}=await measure(t)
  assert.equal(metrics.roofRepairs,1)
  assert.equal(metrics.roofMeshDelta,0)
  assert.deepEqual(t,original)
})

test('an unrelated invalid courtyard is reported, not silently patched',async()=>{
  const t=town()
  t.buildingInfo[0].holes=[square(15,15,4)]
  const run=await measure(t)
  assert.equal(run.metrics.roofRepairs,0)
  assert.ok(run.metrics.roofMeshDelta>10)
  has(run,'roof-mesh','review')
})

test('a missing building layer prompts review without declaring the real area built up',async()=>{
  const t=town()
  t.buildings=[]
  t.buildingInfo=[]
  has(await measure(t),'no-buildings','review')
})

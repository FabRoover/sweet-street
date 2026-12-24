import assert from 'node:assert/strict'
import test from 'node:test'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/streets.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node',
})
const {laneWidth,laneBorder,streetLayout,roofAxis}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} should equal ${b}`)
const box=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
const block=()=>({
  nodes:[{x:-15,y:0},{x:25,y:0}],edges:[{a:0,b:1,width:6}],radius:50,
  buildings:[box(0,4.925,14,10),box(0,27,14,10)],buildingInfo:[{},{}],
})

test('gold lanes grow sideways by 15% without rescaling the map or the route graph',()=>{
  for(const [metres,previous] of [[2,5.7],[undefined,6.25],[6,8.25],[12,10.2]]){
    near(laneWidth(metres),previous*1.15)
  }
  const town=JSON.parse(readFileSync(new URL('../server/maps-example.json',import.meta.url)))
  const before=structuredClone(town)
  const view=streetLayout(town)
  assert.deepEqual(town,before)
  assert.equal(view.nodes,town.nodes)
  assert.equal(view.edges,town.edges)
  assert.equal(view.radius,town.radius)
  assert.equal(view.landmarks,town.landmarks)
  assert.ok(view.buildings.some((ring,i)=>ring!==town.buildings[i]))
  for(const ring of view.buildings)for(const p of ring)assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<=town.radius)
  assert.equal(streetLayout(town),view)
  assert.equal(streetLayout(view),view)
})

test('only the road-facing side moves, including along a segmented street',()=>{
  const town=block(),view=streetLayout(town)
  const verge=(laneWidth(6)+laneBorder)/2
  near(view.buildings[0][0].y,verge)
  near(view.buildings[0][2].y,town.buildings[0][2].y)
  assert.equal(view.buildings[1],town.buildings[1])
  const segments={...town,nodes:Array.from({length:41},(_,i)=>({x:i-15,y:0})),
    edges:Array.from({length:40},(_,i)=>({a:i,b:i+1,width:6}))}
  assert.deepEqual(streetLayout(segments).buildings,view.buildings)
})

test('adjacent parts and courtyards use a shared inset even on a slope',()=>{
  const rotate=({x,y})=>({x:.8*x-.6*y,y:.6*x+.8*y})
  const town=block()
  town.nodes=town.nodes.map(rotate)
  town.buildings=[box(0,4.925,14,10).map(rotate),box(14,4.925,6,10).map(rotate)]
  town.buildingInfo=[{group:0,holes:[box(3,7,4,4).map(rotate)]},{group:0}]
  const view=streetLayout(town)
  assert.deepEqual(view.buildings[0][1],view.buildings[1][0])
  assert.deepEqual(view.buildings[0][2],view.buildings[1][3])
  const local=p=>.8*p.y-.6*p.x
  const front=(laneWidth(6)+laneBorder)/2
  near(local(view.buildings[0][0]),front)
  near(local(view.buildingInfo[0].holes[0][0]),front+(7-4.925)*(14.925-front)/10)
})

test('surveyed roof decks follow the facade and landmark models retain their original anchors',()=>{
  const town=block()
  town.buildingInfo[0]={survey:{height:10,steps:[[7,9.925,10,5,16]]}}
  town.buildings[1]=box(-9,5,4,4)
  town.buildingInfo[1]={name:'Washington Square Arch'}
  town.scenery={trees:[{x:-12,y:5.2,height:4},{x:-12,y:7,height:8}]}
  const view=streetLayout(town)
  const {v0,v1}=roofAxis(view.buildings[0])
  const [u,v,w,d,h]=view.buildingInfo[0].survey.steps[0]
  near(v,(v0+v1)/2);near(d,(v1-v0)/2)
  assert.deepEqual([u,w,h],[7,10,16])
  assert.equal(view.buildings[1],town.buildings[1])
  assert.deepEqual(view.scenery.trees,[town.scenery.trees[1]])
})

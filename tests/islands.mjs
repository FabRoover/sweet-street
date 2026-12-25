import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {ShapeUtils,Vector2} from 'three'
import {extract} from '../build/server/map-data.js'
import {landscape} from '../build/server/landscape.js'
import {updateBuildings} from '../build/server/building-refresh.js'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/paving.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
})
const {waterTest,bankPlan,roadPlan}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

function town(east=30){
  const ring=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]].map(([x,y])=>({x:x+100,y:y+100}))
  // A single grouped ocean feature. The second outer ring is an inland lake.
  const ocean=ring(-100,-100,100,100),island=ring(-30,-28,east,28),lake=ring(-10,-8,10,8)
  const feature={type:3,properties:{class:'ocean'},bbox:()=>[0,0,200,200],
    loadGeometry:()=>[ocean,island.reverse(),lake]}
  const tile={layers:{water:{length:1,extent:200,feature:()=>feature}}}
  return {...extract([{tile,left:-100,top:-100,width:200}],60),grid:{x:2.5,y:3.5,width:200}}
}

test('a clipped island stays dry inside its own water body and still contains a lake',()=>{
  for(const east of [30,80]){
    const t=town(east),wet=waterTest(t)
    assert.equal(wet({x:20,y:0}),false)
    assert.equal(wet({x:0,y:0}),true)
    assert.equal(wet({x:-45,y:0}),true)
    assert.equal(wet({x:45,y:0}),east===30)
    const [outer,...holes]=[t.water[0],...t.waterHoles[0]].map(r=>r.map(p=>new Vector2(p.x,p.y)))
    const vertices=[outer,...holes].flat()
    const triangles=ShapeUtils.triangulateShape(outer,holes)
    const sea=triangles.reduce((a,v)=>a+Math.abs(ShapeUtils.area(v.map(i=>vertices[i]))),0)
    assert.equal(sea,120*120-(30+Math.min(east,60))*56)
    for(const layer of bankPlan(t)){
      assert.equal(layer.lines.length,east===30?8:7)
      assert.ok(!layer.lines.some(({a,b})=>a.x===60&&b.x===60))
    }
  }
})

test('island streets stay on land but a lake crossing still gets a bridge',()=>{
  const t=town()
  t.nodes=[{x:-24,y:18},{x:24,y:18},{x:-24,y:0},{x:24,y:0}]
  t.edges=[{a:0,b:1,width:6},{a:2,b:3,width:6}]
  const {decks}=roadPlan(t)
  assert.equal(decks.length,1)
  assert.equal(decks[0].a.y,0)
  assert.ok(decks[0].len<30)
})

test('fresh island contours and lost canopy upgrade legacy saves without replacing routes or good surveys',()=>{
  const fresh=town(),saved=town()
  delete saved.waterHoles
  for(const t of [fresh,saved]){
    t.scenery={date:'2026-05-04',trees:[],lawns:[],groves:[],sources:['canopy']}
    landscape(t,{canopy:()=>10},t.scenery)
  }
  assert.equal(saved.scenery.trees.length,0)
  assert.ok(fresh.scenery.trees.length>0)
  assert.ok(!fresh.scenery.trees.some(waterTest(fresh)))
  const updated=updateBuildings(saved,fresh)
  assert.equal(updated.edges,saved.edges)
  assert.equal(updated.nodes,saved.nodes)
  assert.equal(updated.waterHoles,fresh.waterHoles)
  assert.equal(updated.scenery.trees,fresh.scenery.trees)
  assert.equal(saved.scenery.trees.length,0)
  assert.equal(updateBuildings(saved,{...fresh,radius:70}),saved)
  assert.equal(updateBuildings(updated,saved),updated)
})

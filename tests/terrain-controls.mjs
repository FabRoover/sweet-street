import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
const {outputFiles}=await build({stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
export {streetAt,traceStreet} from './street-picking'
export {relief,groundPoint} from './relief'
export {latestBuildings,hasRoofData} from './saved-refresh'
`},write:false,bundle:true,platform:'node',format:'esm'})
const {streetAt,traceStreet,relief,groundPoint,latestBuildings,hasRoofData}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const town={radius:120,grid:{x:3400,y:3400,width:2000},
  nodes:[{x:-80,y:0},{x:80,y:0},{x:0,y:-70},{x:0,y:70}],
  edges:[{a:0,b:1,bridge:true},{a:2,b:3}],
  buildings:[[{x:13,y:14},{x:20,y:14},{x:15,y:18}]],buildingInfo:[{roofShape:'flat'}]}
test('street taps follow the visible deck and the lane leading underneath it',()=>{
  const {height}=relief(town),project=p=>groundPoint(p,height)
  for(const q of [{x:0,y:0,road:0},{x:37,y:0,road:0},{x:0,y:21,road:1},{x:0,y:-31,road:1}]){
    const hit=streetAt(town,project(q),{},project,1)
    assert.equal(hit.road,q.road)
    assert.ok(Math.hypot(hit.x-q.x,hit.y-q.y)<.12)
  }
  const outside={x:100,y:100}
  assert.equal(streetAt(town,project(outside),outside,project,1),outside)
})
test('a dotted route climbs a long span, returns to ground and drops its bridge ID',()=>{
  const samples=[]
  traceStreet(town.nodes[0],[{...town.nodes[1],road:0},{x:90,y:0}],p=>samples.push(p))
  assert.ok(samples.length>54)
  const {at}=relief(town)
  assert.ok(Math.max(...samples.map(at))>=4)
  assert.equal(at(samples.at(-1)),0)
  assert.equal(samples.at(-1).road,undefined)
})
test('a background update cannot replace saved terrain with a poorer survey',async()=>{
  const survey=source=>({...town,scenery:{sources:[source],
    terrain:{source,version:1,size:33,heights:Array(33*33).fill(0)}}})
  const saved=survey('mapterhorn')
  for(const source of ['mapterhorn','ea','dem'])assert.equal(hasRoofData({...survey(source),buildingInfo:[]}),false)
  for(const source of ['ea','dem']){
    const next=await latestBuildings({town:saved,stamp:'saved'},{},async()=>({ok:true,json:async()=>({refreshed:true,town:survey(source),stamp:'updated'})}))
    if(source==='dem')assert.equal(next,undefined)
    else assert.equal(next.town.scenery.terrain.source,'ea')
  }
})

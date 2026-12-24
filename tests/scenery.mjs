import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gridFor} from '../build/shared/mercator.js'
import {windows} from '../build/server/satellite.js'
import {enhance} from '../build/server/scenery.js'
import {landscape,roofColours} from '../build/server/landscape.js'
import {example} from '../build/server/maps.js'

const point=(x,y)=>({x,y})
const square=(x,y,s)=>[point(x,y),point(x+s,y),point(x+s,y+s),point(x,y+s)]
const town=(lat,lon)=>({grid:gridFor(lat,lon),radius:60,water:[],buildings:[],buildingInfo:[],nodes:[],edges:[]})

test('imagery windows use signed south-west corners, wrap the date line and split at the equator',()=>{
  const sw=windows('sentinel',town(-22.91,-43.18))
  assert.equal(sw.length,1)
  assert.match(sw[0].url,/S23W044_S2RGBNIR\.tif$/)
  const equator=windows('sentinel',town(0,179.99995))
  assert.deepEqual(equator.map(w=>w.url.match(/([SN]\d{2}[WE]\d{3})_S2/)[1]),['N00E179','N00W180','S01E179','S01W180'])
  for(const w of equator)assert.ok(w.x0>=0&&w.x0<w.x1&&w.x1<=12000&&w.y0>=0&&w.y0<w.y1&&w.y1<=12000)
  const cover=windows('canopy',town(0,0))
  assert.deepEqual(cover.map(w=>w.url.split('/').at(-1)),['0333333333.tif','1222222222.tif','2111111111.tif','3000000000.tif'])
  assert.equal(cover[0].x1,32768)
  assert.equal(cover[3].y0,0)
})

test('canopies and lawns follow samples with visible gaps at roads, buildings and water',()=>{
  const t=town(10,5)
  t.nodes=[point(-60,0),point(60,0)]
  t.edges=[{a:0,b:1,width:6}]
  t.water=[square(10,12,26)]
  t.buildings=[square(-50,-45,40)]
  t.buildingInfo=[{holes:[square(-40,-35,20)]}]
  const s={trees:[],lawns:[],groves:[]}
  landscape(t,{canopy:x=>x<42?10:0,sentinel:(x,y)=>[660,850,610,y<0?3500:740]},s)
  assert.ok(s.trees.length>60&&s.trees.length<=470)
  assert.ok(s.trees.some(t=>t.x>-40&&t.x< -20&&t.y>-35&&t.y< -15))
  for(const {x,y,height} of s.trees){
    assert.equal(height,10)
    assert.ok(Math.abs(y)>5&&x<42)
    assert.ok(x<10||x>36||y<12||y>38)
    if(x> -50&&x< -10&&y> -45&&y< -5)assert.ok(x>= -40&&x<= -20&&y>= -35&&y<= -15)
  }
  for(const rings of [s.lawns,s.groves]){
    assert.ok(rings.length)
    assert.ok(rings.flat(2).every(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<=60))
  }
})

test('sampled roof colours prefer aerial detail and leave explicit colours and materials alone',()=>{
  const t=town(10,5)
  t.buildings=[0,10,20,30,40,50].map(x=>square(x,0,9))
  t.buildingInfo=[{},{},{roofColour:0},{roofMaterial:'slate'},{},{}]
  roofColours(t,{sentinel:()=>[910,990,1240,1100],aerial:x=>x<10?[169,86,53]:x<40?undefined:x<50?[8,8,8]:[35,180,51]})
  const [brick,slate,...ignored]=t.buildingInfo
  assert.ok((brick.imageColour>>16)>(brick.imageColour&255))
  assert.ok((slate.imageColour>>16)<(slate.imageColour&255))
  assert.ok(ignored.every(b=>b.imageColour===undefined))
})

test('a failed imagery service never changes or removes a street map',async t=>{
  const map=town(-22.91,-43.18)
  map.nodes=[point(-10,2),point(40,14)]
  map.edges=[{a:0,b:1}]
  const before=structuredClone(map)
  const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')})
  assert.deepEqual(await enhance(map),before)
  assert.ok(mock.mock.callCount()>=2)
  mock.mock.resetCalls()
  assert.deepEqual(await enhance(map,AbortSignal.abort()),before)
  assert.equal(mock.mock.callCount(),0)
})

test('Covent Garden contains the shared, self-contained scenery for offline play',async()=>{
  const t=await example()
  assert.deepEqual(t.scenery.sources,['sentinel','canopy','ea'])
  assert.ok(t.scenery.trees.length>50)
  assert.ok(t.buildingInfo.filter(b=>b.survey).length>250)
  assert.ok(t.buildingInfo.filter(b=>b.imageColour!=null).length>350)
  assert.ok(t.scenery.lawns.length&&t.scenery.groves.length)
})

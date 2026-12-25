import test from 'node:test'
import assert from 'node:assert/strict'
import {gridFor} from '../build/shared/mercator.js'
import {keepTerrain,terrainVersion} from '../build/shared/terrain.js'
import {terrain,survey} from '../build/server/terrain.js'
import {lidar} from '../build/server/lidar.js'
import {mapterhorn,elevationPixels} from '../build/server/mapterhorn.js'
import {terrainOnly} from '../build/server/scenery.js'
import {updateBuildings,updateTerrain} from '../build/server/building-refresh.js'
import {refreshBuildings} from '../build/server/maps.js'

const town={grid:gridFor(48.8865,2.3431),radius:220,nodes:[{x:1,y:2},{x:3,y:4}],edges:[{a:0,b:1}],buildings:[]}
const signal=new AbortController().signal
const plane=(x,y)=>147+x*.18-y*.04
const detail={zoom:14,spacing:3.14,sample:plane}
const elevated=(terrain,sources=[terrain.source])=>({...town,scenery:{
  sources,date:'2026-11-03',terrain,trees:[{x:33,y:4,height:7}],groves:[],lawns:[]
}})

// Lossless 512² test raster generated from RGBA values with @jsquash/webp.
// Negative and fractional heights, a sentinel, a masked cell, then 17.5 m.
const raster=()=>Uint8Array.from(Buffer.from('UklGRmwAAABXRUJQVlA4TGAAAAAv/8F/ECdAoGFxNNC/qqlBIGmzVV/wXyBA+K+izPwH4H/KpgoQZNvkLFe5v9cJGtH/bMZ//vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP//5fwI=','base64'))

test('Terrarium channels are preserved exactly. Invalid pixel values, dimensions and containers are rejected',async()=>{
  const data=await elevationPixels(raster().buffer)
  assert.equal(data.length,512**2)
  assert.deepEqual([...data.slice(0,5)],[-.5,258.75,NaN,NaN,17.5])
  assert.equal(data.at(-1),17.5)
  for(const offset of [0,4,15,21,22,23]){
    const b=raster()
    b[offset]^=1
    await assert.rejects(elevationPixels(b.buffer),/Invalid elevation tile/)
  }
  await assert.rejects(elevationPixels(new ArrayBuffer(2**20+1)),/size/)
})

test('a board at the date line and the equator interpolates across all four neighbours in the right order',async()=>{
  const calls=[]
  const layer=await mapterhorn({...town,grid:gridFor(0,180)},signal,async url=>{
    const [z,x,y]=new URL(url).pathname.replace('.webp','').split('/').slice(-3).map(Number)
    calls.push([z,x,y])
    return new Float32Array(512**2).fill((x===0?40:0)+(y===8192?100:0))
  })
  assert.deepEqual(calls,[[14,16383,8191],[14,0,8191],[14,16383,8192],[14,0,8192]])
  assert.equal(layer.sample(-100,-100),0)
  assert.equal(layer.sample(0,0),70)
  assert.equal(layer.sample(220,220),140)
  assert.equal(layer.sample(221,0),undefined)
  assert.equal(layer.sample(NaN,0),undefined)
})

test('missing tiles and interior holes trigger one complete lower zoom, never a mixed seam',async()=>{
  for(const broken of [undefined,new Float32Array(512**2).fill(NaN),new Float32Array(3)]){
    const calls=[]
    const layer=await mapterhorn({...town,grid:gridFor(0,0)},signal,async url=>{
      const z=Number(new URL(url).pathname.split('/')[1])
      calls.push(z)
      if(z===14&&calls.length===4)return broken
      return new Float32Array(512**2).fill(z)
    })
    assert.deepEqual(calls,[14,14,14,14,13,13,13,13])
    assert.equal(layer.zoom,13)
    assert.equal(layer.sample(-10,-10),13)
    assert.equal(layer.sample(10,10),13)
    assert.ok(layer.coarse.heights.every(h=>!h))
  }
})

test('aborted, invalid and unavailable high resolution sources are bounded and optional',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}))
  for(const bad of [{...town,radius:521},{...town,radius:0},{radius:220}]){
    assert.equal(await mapterhorn(bad,signal),undefined)
  }
  assert.equal(await mapterhorn(town,AbortSignal.abort()),undefined)
  assert.equal(calls.mock.callCount(),0)
  assert.equal(await terrainOnly(town),undefined)
  const urls=calls.mock.calls.map(c=>c.arguments[0])
  assert.ok(urls.some(s=>s.includes('tiles.mapterhorn.com/14/')))
  assert.ok(urls.some(s=>s.includes('tiles.mapterhorn.com/13/')))
  assert.ok(urls.some(s=>s.includes('elevation-tiles-prod/geotiff/12/')))
  assert.ok(urls.length<=12)
  assert.ok(calls.mock.calls.every(c=>c.arguments[1].signal.aborted))
})

test('small missing cells are restored from the local slope, broad voids and spikes never become landmarks',()=>{
  const clean=terrain(220,plane)
  const tiny=terrain(220,(x,y)=>Math.abs(x)<5&&Math.abs(y)<5?undefined:plane(x,y))
  assert.equal(tiny.filled,1)
  assert.deepEqual(tiny.heights,clean.heights)
  assert.equal(terrain(220,(x,y)=>Math.abs(x)<45?NaN:plane(x,y)),undefined)
  const spike=terrain(220,(x,y)=>Math.hypot(x,y)<7?300:plane(x,y))
  assert.ok(Math.abs(spike.heights[0]-clean.heights[0])<1)
})

test('high detail follows the measured grade, samples the input again and keeps the pin at zero',()=>{
  const fine=survey(town,undefined,{...detail,sample:(x,y)=>plane(x,y)+.6*Math.sin(Math.PI*x/13.75)})
  assert.equal(fine.version,terrainVersion)
  assert.match(fine.date,/^\d{4}-\d\d-\d\d$/)
  assert.equal(fine.source,'mapterhorn')
  assert.equal(fine.zoom,14)
  assert.equal(fine.spacing,3.14)
  assert.equal(fine.size,65)
  assert.equal(fine.heights.length,65**2)
  assert.equal(fine.heights[32*65+32],0)
  // The wave passes through zero on every coarse sample. A denser lookup
  // sees it in between, whereas upsampling a 33×33 grid would miss it.
  assert.ok(fine.heights[32*65+33]>1.5)
  assert.equal(survey(town,()=>16).size,33)
  assert.equal(survey(town,x=>30+.01*x).size,33)
  assert.equal(survey(town,undefined,{...detail,spacing:16}).size,33)
  const fallback=survey(town,undefined,undefined,plane)
  assert.equal(fallback.size,33)
  assert.equal(fallback.source,'dem')
  assert.equal(fallback.zoom,12)
  assert.equal(survey(town),undefined)
})

test('ground-only LiDAR works independently of a missing roof and outranks tile data',async()=>{
  const london={...town,grid:gridFor(51.5117363,-.1226769)}
  const calls=[]
  async function read(layer,p){
    calls.push(layer)
    if(layer==='FZ_DSM')throw Error('no roof return')
    return new Float32Array((p.right-p.left)*(p.top-p.bottom)).fill(23)
  }
  const ea=await lidar(london,signal,read)
  assert.equal(ea.hasSurface,false)
  assert.equal(ea(0,0),undefined)
  assert.equal(ea.ground(0,0),23)
  assert.equal(survey(london,ea.ground,detail,plane).source,'ea')
  const only=await lidar(london,signal,read,false)
  assert.equal(only.ground(0,0),23)
  assert.deepEqual(calls,['FZ_DSM','DTM','DTM'])
  const incomplete=x=>x>65?undefined:23
  assert.equal(survey(london,incomplete,detail,plane).source,'mapterhorn')
  assert.equal(survey(london,incomplete,{...detail,sample:incomplete},plane).source,'dem')
})

test('saved ground is protected from outages, malformed grids, coarser sources and incompatible crops',()=>{
  const fine=survey(town,undefined,detail)
  const saved=elevated(fine)
  for(const bad of [town,
    elevated(survey(town,undefined,undefined,plane)),
    elevated({...fine,heights:[0]}),elevated({...fine,heights:fine.heights.map(()=>NaN)}),
    elevated({...fine,version:0}),elevated({...fine,zoom:13,spacing:6.28}),
    elevated({...fine,filled:5}),elevated({...fine,date:'2001-01-01'})]){
    assert.equal(keepTerrain(saved,bad),true)
    assert.equal(updateTerrain(saved,bad),saved)
  }
  assert.equal(updateTerrain(town,elevated({...fine,heights:[0]})),town)
  assert.equal(updateTerrain(town,{...saved,radius:221}),town)
  assert.equal(updateTerrain(town,{...saved,grid:gridFor(41.905,12.48)}),town)
  // Legacy English maps may have roof data from England and ground from
  // elsewhere. 'dem' distinguishes them from an existing LiDAR surface.
  const old=terrain(220,plane)
  assert.equal(keepTerrain(elevated(old,['ea']),saved),true)
  assert.equal(keepTerrain(elevated(old,['ea','dem']),saved),false)
})

test('terrain and building refreshes are independent and never change the course or vegetation',()=>{
  const saved=elevated(terrain(220,plane),['canopy','dem','overture'])
  saved.buildings=[[{x:0,y:0},{x:10,y:2},{x:2,y:8}]]
  saved.buildingInfo=[{roofShape:'dome'}]
  const fresh=elevated(survey(town,undefined,detail))
  const updated=updateBuildings(saved,fresh)
  for(const k of ['nodes','edges','grid','radius','buildings','buildingInfo'])assert.equal(updated[k],saved[k])
  for(const k of ['trees','lawns','groves','date'])assert.equal(updated.scenery[k],saved.scenery[k])
  assert.deepEqual(updated.scenery.sources,['canopy','overture','mapterhorn'])
  assert.equal(updated.scenery.terrain,fresh.scenery.terrain)
  assert.deepEqual(saved.scenery.sources,['canopy','dem','overture'])
  const buildings={...saved,buildingInfo:[{roofShape:'hipped'}]}
  const improved=updateBuildings(updated,buildings)
  assert.equal(improved.scenery.terrain,fresh.scenery.terrain)
  assert.equal(improved.buildingInfo[0].roofShape,'hipped')
})

test('an old map can gain elevations even if street tiles are offline, without a second tile download',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async url=>new URL(url).hostname==='tiles.mapterhorn.com'?
    new Response(raster()):new Response(null,{status:503}))
  const refreshed=await refreshBuildings(town)
  assert.deepEqual(refreshed.scenery.sources,['mapterhorn'])
  assert.equal(refreshed.scenery.terrain.source,'mapterhorn')
  assert.equal(refreshed.nodes,town.nodes)
  assert.equal(refreshed.edges,town.edges)
  assert.equal(town.scenery,undefined)
  const hosts=new Set(calls.mock.calls.map(c=>new URL(c.arguments[0]).hostname))
  assert.deepEqual(hosts,new Set(['tiles.openfreemap.org','tiles.mapterhorn.com']))
  const count=calls.mock.callCount()
  const ground=await terrainOnly(town)
  assert.deepEqual(ground.terrain.heights,refreshed.scenery.terrain.heights)
  assert.equal(calls.mock.callCount(),count)
})

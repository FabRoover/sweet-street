import test from 'node:test'
import assert from 'node:assert/strict'
import {writeArrayBuffer} from 'geotiff'
import {lidar} from '../build/server/lidar.js'
import {gridFor} from '../build/shared/mercator.js'

const town={grid:gridFor(51.5117363,-.1226769),radius:220}
const headers={'content-type':'image/tiff'}
const signal=new AbortController().signal
function raster(value,edit=()=>{},side=512){
  const width=Math.min(1024,side)
  const values=new Float32Array(width*width).fill(value)
  edit(values)
  return writeArrayBuffer(values,{
    width,height:width,SampleFormat:[3],BitsPerSample:[32],SamplesPerPixel:1,
    ModelTiepoint:[0,0,0,530350-side/2,180850+side/2,0],
    ModelPixelScale:[side/width,side/width,0],ProjectedCSTypeGeoKey:27700,GTModelTypeGeoKey:1
  })
}

test('one rounded pair of English WCS grids yields heights above terrain in local metres',async t=>{
  const dsm=raster(20,a=>{
    // Independently projected with the full OSTN15 grid. BNG grid north
    // differs from map north by about 5 pixels at 200 m in Covent Garden.
    a[234*512+276]=30.25
    a[229*512+476]=22
    a[434*512+281]=34
    a[235*512+276]=19.8
    a[138*512+123]=-3.4028234663852886e38
  })
  const dtm=raster(20,a=>{a[234*512+277]=-3.4028234663852886e38})
  const calls=t.mock.method(globalThis,'fetch',async url=>
    new Response(url.includes('surface-model')?dsm:dtm,{headers}))
  const h=await lidar(town,signal)
  assert.equal(calls.mock.callCount(),2)
  for(const {arguments:[raw,opts]} of calls.mock.calls){
    const url=new URL(raw)
    assert.equal(url.origin,'https://environment.data.gov.uk')
    assert.deepEqual(url.searchParams.getAll('subset'),['E(530094,530606)','N(180594,181106)'])
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.referrerPolicy,'no-referrer')
    assert.equal(opts.redirect,'error')
  }
  assert.equal(h(0,0),10.25)
  assert.equal(h(200,0),2)
  assert.equal(h(0,200),14)
  assert.equal(h(0,1),0)
  assert.equal(h(1,0),undefined)
  assert.equal(h(-150,-100),undefined)
  assert.equal(h(400,0),undefined)
  assert.equal(h(NaN,0),undefined)
})

test('a wide board covers its corners without exceeding two 1024-square rasters',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async url=>
    new Response(raster(url.includes('surface-model')?57:40,undefined,1216),{headers}))
  const h=await lidar({...town,radius:520},signal)
  assert.equal(calls.mock.callCount(),2)
  for(const {arguments:[url]} of calls.mock.calls)assert.ok(url.includes('scaleSize=i(1024),j(1024)'))
  for(const x of [-520,520])for(const y of [-520,520])assert.equal(h(x,y),17)
})

test('skip outside coverage, missing grids and cancelled boards before fetching',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected request'))
  for(const [lat,lon] of [[40.71,-74],[51.48,-3.18],[55.95,-3.18],[48.86,2.35],[53.35,-6.26]]){
    assert.equal(await lidar({...town,grid:gridFor(lat,lon)},signal),undefined)
  }
  assert.equal(await lidar({radius:220},signal),undefined)
  assert.equal(await lidar(town,AbortSignal.abort()),undefined)
  assert.equal(calls.mock.callCount(),0)
})

test('no height estimate for unavailable, malformed, oversized or all-empty layers',async t=>{
  const empty=raster(-3.4028234663852886e38)
  const calls=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}))
  assert.equal(await lidar(town,signal),undefined)
  for(const data of [empty,new Uint8Array(50),new Uint8Array(2*1024*1024)]){
    calls.mock.mockImplementation(async()=>new Response(data,{headers}))
    assert.equal(await lidar(town,signal),undefined)
  }
  assert.equal(calls.mock.callCount(),8)
})

test('cancelling the map aborts both elevation requests',async t=>{
  const controller=new AbortController()
  const started=Promise.withResolvers()
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,{signal})=>{
    requests.push(signal)
    if(requests.length===2)started.resolve()
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
  })
  const pending=lidar(town,controller.signal)
  await started.promise
  controller.abort()
  assert.equal(await pending,undefined)
  assert.ok(requests.every(s=>s.aborted))
})

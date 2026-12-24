import test from 'node:test'
import assert from 'node:assert/strict'
import {lidar,sheetName} from '../build/server/lidar.js'
import {gridFor} from '../build/shared/mercator.js'

const town={grid:gridFor(51.5117363,-.1226769),radius:220}
const signal=new AbortController().signal
const fill=(part,value)=>new Float32Array((part.right-part.left)*(part.top-part.bottom)).fill(value)

test('National Grid sheet names identify the correct 5 km quadrants',()=>{
  assert.equal(sheetName(520000,180000),'TQ28sw')
  assert.equal(sheetName(530000,180000),'TQ38sw')
  assert.equal(sheetName(525000,185000),'TQ28ne')
  assert.equal(sheetName(360000,605000),'NT60nw')
  assert.equal(sheetName(365000,600000),'NT60se')
})

test('one aligned pair of English survey crops yields heights above terrain in local metres',async()=>{
  const calls=[]
  const h=await lidar(town,signal,async(layer,p)=>{
    calls.push(layer)
    assert.equal(p.west,530000)
    assert.equal(p.north,185000)
    const a=fill(p,20)
    // Reference positions projected with the full OSTN15 grid. Grid north
    // differs from map north by about 5 pixels at 200 m in Covent Garden.
    const index=(x,y)=>(p.top-181106+y)*(p.right-p.left)+530094+x-p.left
    if(layer==='FZ_DSM'){
      a[index(276,234)]=30.25
      a[index(476,229)]=22
      a[index(281,434)]=34
      a[index(276,235)]=19.8
      a[index(123,138)]=-3.4028234663852886e38
    }else a[index(277,234)]=-3.4028234663852886e38
    return a
  })
  assert.deepEqual(calls,['FZ_DSM','DTM'])
  assert.equal(h(0,0),10.25)
  assert.equal(h(200,0),2)
  assert.equal(h(0,200),14)
  assert.equal(h(0,1),0)
  assert.equal(h(1,0),undefined)
  assert.equal(h(-150,-100),undefined)
  assert.equal(h(400,0),undefined)
  assert.equal(h(NaN,0),undefined)
})

test('a wide board crossing a sheet edge gets both halves and tolerates one missing neighbour',async()=>{
  const calls=[]
  const read=async(layer,p)=>{
    calls.push(p.west)
    assert.ok(p.right-p.left<=1100&&p.top-p.bottom<=1100)
    return fill(p,layer==='FZ_DSM'?57:40)
  }
  const wide={...town,radius:520}
  const h=await lidar(wide,signal,read)
  assert.deepEqual(calls,[525000,525000,530000,530000])
  for(const x of [-520,520])for(const y of [-520,520])assert.equal(h(x,y),17)
  const partial=await lidar(wide,signal,async(layer,p)=>{
    if(p.west===525000)throw Error('unavailable')
    return read(layer,p)
  })
  assert.equal(partial(-520,0),undefined)
  assert.equal(partial(520,0),17)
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

test('request only file ranges from the two independent survey sheets, discard outages and no-data pixels',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}))
  assert.equal(await lidar(town,signal),undefined)
  assert.equal(calls.mock.callCount(),2)
  for(const {arguments:[raw,options]} of calls.mock.calls){
    assert.match(raw,/^https:\/\/data\.source\.coop\/rebalance-earth\/ea-dem\/(DTM|FZ_DSM)\/DEFLATE\/TQ38sw_\1_1m\.tif$/)
    assert.match(new Headers(options.headers).get('Range'),/^bytes=/)
  }
  assert.equal(await lidar(town,signal,async(_,p)=>fill(p,-3.4028234663852886e38)),undefined)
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

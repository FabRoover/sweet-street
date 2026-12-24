import test from 'node:test'
import assert from 'node:assert/strict'
import jpeg from 'jpeg-js'
import {aerial} from '../build/server/aerial.js'
import {gridFor} from '../build/shared/mercator.js'

const board=(lat,lon,radius=220)=>({grid:gridFor(lat,lon),radius})
const signal=()=>new AbortController().signal
const image=bytes=>new Response(bytes,{headers:{'content-type':'image/jpeg'}})

// Encode a different colour for each tile and quadrant, with no network.
function colour(x,y,i,j){
  return [40+100*(x%2)+50*(i>=128),30+120*(y%2)+60*(j>=128),130]
}
function tile(x,y,blank=false){
  const data=Buffer.alloc(256*256*4,255)
  if(!blank)for(let j=0;j<256;j++)for(let i=0;i<256;i++)
    data.set(colour(x,y,i,j),4*(j*256+i))
  return jpeg.encode({width:256,height:256,data},92).data
}

test('Paris imagery covers the entire street grid with bounded calls and correct tile orientation',async t=>{
  const calls=[]
  let active=0,peak=0
  t.mock.method(globalThis,'fetch',async url=>{
    const u=new URL(url)
    calls.push(u)
    peak=Math.max(peak,++active)
    await new Promise(resolve=>setImmediate(resolve))
    active--
    return image(tile(+u.searchParams.get('TILECOL'),+u.searchParams.get('TILEROW')))
  })
  const paris=board(48.8584,2.2945)
  const sample=await aerial(paris,signal())
  assert.equal(typeof sample,'function')
  assert.equal(sample.source,'ign')
  assert.equal(calls.length,4)
  assert.ok(peak<=3)
  for(const url of calls){
    assert.equal(url.origin,'https://data.geopf.fr')
    assert.equal(url.searchParams.get('TILEMATRIX'),'16')
    assert.equal(url.searchParams.get('LAYER'),'ORTHOIMAGERY.ORTHOPHOTOS')
  }
  for(const x of [-220,0,220])for(const y of [-220,0,220]){
    const tx=33185.70097777778+x/402.316944,ty=22545.747379584052+y/402.316944
    const expected=colour(Math.floor(tx),Math.floor(ty),tx%1*256,ty%1*256)
    sample(x,y).forEach((value,k)=>assert.ok(Math.abs(value-expected[k])<5))
  }
  assert.equal(sample(221,0),undefined)
  assert.equal(sample(NaN,0),undefined)
  assert.deepEqual((await aerial(paris,signal()))(0,0),sample(0,0))
  assert.equal(calls.length,4)
})

test('USGS requests zoom 16 in row/column order across the contiguous US',async t=>{
  const calls=[],valid=tile(1,0)
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url)
    return image(valid)
  })
  const nyc=await aerial(board(40.7308,-73.9973),signal())
  assert.equal(nyc?.source,'usgs')
  assert.equal(calls.length,4)
  assert.ok(calls.some(url=>url.endsWith('/16/24635/19297')))
  assert.equal(nyc(-220,220).length,3)
  for(const [lat,lon] of [[37.775,-122.419],[34.05,-118.25],[32.72,-117.16],[47.61,-122.33],
    [25.76,-80.19],[28.54,-81.38],[41.88,-87.63],[38.9,-77.04],[42.36,-71.06]]){
    const sample=await aerial(board(lat,lon,135),signal())
    assert.equal(sample?.source,'usgs')
  }
  for(const url of calls){
    assert.ok(url.startsWith('https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/16/'))
  }
})

test('unsupported locations, invalid grids, oversized crops and cancelled requests stay offline',async t=>{
  const fn=t.mock.method(globalThis,'fetch',async()=>new Response('',{status:500}))
  for(const town of [{},board(51.51,-.11),board(46.2,6.15),board(48.86,NaN),board(48.86,2.29,2000),
    board(49.28,-123.12),board(43.65,-79.38),board(45.5,-73.56),board(42.32,-83.03),
    board(32.52,-117.03),board(31.74,-106.49),board(61.22,-149.9),board(21.3,-157.86)]){
    assert.equal(await aerial(town,signal()),undefined)
  }
  assert.equal(await aerial(board(48.86,2.29),AbortSignal.abort()),undefined)
  assert.equal(fn.mock.callCount(),0)
})

test('one missing, blank or malformed tile invalidates the whole mosaic',async t=>{
  const valid=tile(1,0),blank=tile(0,0,true)
  const replies=[()=>new Response('',{status:503}),()=>image(blank),()=>image(new Uint8Array([255,217]))]
  let fail=false
  t.mock.method(globalThis,'fetch',async()=>{
    if(fail){fail=false;return replies.shift()()}
    return image(valid)
  })
  for(const town of [board(45.76,4.84),board(43.60,1.44),board(48.11,-1.68)]){
    fail=true
    assert.equal(await aerial(town,signal()),undefined)
  }
  assert.equal(replies.length,0)
})

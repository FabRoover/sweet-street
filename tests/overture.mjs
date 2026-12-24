import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {PbfWriter} from 'pbf'
import {zxyToTileId} from 'pmtiles'
import {overture} from '../build/server/overture.js'

const grid={x:8192.5,y:8192.5,width:2048}
const signal=new AbortController().signal
const box=x=>[{x,y:0},{x:x+20,y:0},{x:x+20,y:20},{x,y:20}]
const town=()=>({
  grid,radius:220,buildings:[box(0),box(0),box(21),box(42),box(63),box(84),box(105)],
  buildingInfo:[{group:1,height:42,base:29,colour:0xff00ff},{group:1,height:29},
    {height:42,base:29,roofShape:'gabled'},{height:42,base:29},
    {height:42,base:29,survey:{height:41}},{height:42,base:29},{height:42,base:29,name:'Tour Eiffel'}]
})

// A self-contained two-range PMTiles v3 archive. Each small square
// represents a part. No network access, credentials or real town fixtures.
function archive(padding=0,level=6,parents=[]){
  const writer=new PbfWriter()
  const layer=(name,features)=>writer.writeMessage(3,(_,l)=>{
    l.writeVarintField(15,2)
    l.writeStringField(1,name)
    l.writeVarintField(5,4096)
    let index=0
    for(const [x,properties,width=20] of features){
      const tags=[]
      for(const [key,value] of Object.entries(properties)){
        tags.push(index,index++)
        l.writeStringField(3,key)
        l.writeMessage(4,(v,p)=>typeof v==='number'?p.writeVarintField(5,v):p.writeStringField(1,v),value)
      }
      l.writeMessage(2,(_,f)=>{
        f.writePackedVarint(2,tags)
        f.writeVarintField(3,3)
        f.writePackedVarint(4,[9,4096+4*x,4096,26,4*width,0,0,4*width,4*width-1,0,15])
      },null)
    }
  },null)
  if(parents.length)layer('building',parents)
  layer('building_part',[0,21,42,63,84,84,105].map(x=>[x,{
    height:42,min_height:29,roof_shape:'dome',roof_height:15,
    roof_material:'copper',roof_color:'#00ffff',facade_color:'#ffff00',
    '@geometry_source':'OpenStreetMap',sources:JSON.stringify([{provider:x===42?'other':'osm'}])
  }]))
  // An unknown protobuf field allows testing transfer and expansion limits
  // independently, with no large map files checked into the repository.
  if(padding)writer.writeBytesField(8,new Uint8Array(padding))
  const tile=gzipSync(writer.finish(),{level})
  const directory=new PbfWriter()
  for(const n of [1,zxyToTileId(14,8192,8192),1,tile.length,1])directory.writeVarint(n)
  const root=gzipSync(directory.finish()),header=Buffer.alloc(16384)
  header.write('PMTiles')
  header[7]=3
  header.writeUInt32LE(127,8)
  header.writeUInt32LE(root.length,16)
  header.writeUInt32LE(header.length,56)
  header.writeUInt32LE(tile.length,64)
  header.set([2,2,1,14,14],97)
  header.set(root,127)
  return Buffer.concat([header,tile])
}

test('an aborted request or a town without a grid never triggers a download',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected request')})
  assert.equal(await overture(town(),AbortSignal.abort()),undefined)
  assert.equal(await overture({...town(),grid:undefined},signal),undefined)
  assert.equal(fetch.mock.callCount(),0)
})

test('untrusted release paths and a server ignoring byte ranges cannot trigger a full download',async t=>{
  const urls=[]
  let cancelled=false
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('.json'))return Response.json({releases:[{schemaVersion:'v1',dataVersion:'../illegal'}]})
    urls.push(url)
    return new Response(new ReadableStream({cancel(){cancelled=true}}))
  })
  assert.equal(await overture(town(),signal),undefined)
  assert.equal(cancelled,true)
  assert.deepEqual(urls,['https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-12-16.0/buildings.pmtiles'])
})

function serve(t,fixture){
  let ranges=0
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.endsWith('.json'))return Response.json({releases:[]})
    const [,a,b]=opts.headers.Range.match(/^bytes=(\d+)-(\d+)$/)
    ranges++
    return new Response(fixture.subarray(+a,+b+1),{status:206,headers:{
      'Content-Range':'bytes '+a+'-'+b+'/'+fixture.length
    }})
  })
  return ()=>ranges
}

test('match the right elevation and preserve surveys, authored sites and ambiguous or mixed-source parts',async t=>{
  const ranges=serve(t,archive())
  const source=town(),initial=structuredClone(source)
  const updates=await overture(source,signal)
  assert.deepEqual(source,initial)
  assert.deepEqual([...updates.keys()],[0,2])
  assert.deepEqual(updates.get(0),{roofShape:'dome',roofRise:13,roofColour:0x00ffff,roofMaterial:'copper'})
  assert.equal(updates.get(2).roofShape,undefined)
  assert.equal(updates.get(2).roofRise,undefined)
  assert.equal(updates.get(2).colour,0xffff00)
  assert.equal(ranges(),2)
  assert.deepEqual(await overture(town(),signal),updates)
  assert.equal(ranges(),2)
})

test('only unambiguous OSM parent use passes to compatible parts, independently of roofs',async t=>{
  const {overture}=await import('../build/server/overture.js?fixture=parents')
  const parent={has_parts:1,'@geometry_source':'OpenStreetMap',sources:'[{"provider":"osm"}]',
    class:'cathedral',subtype:'religious',height:99,num_floors:10,roof_shape:'flat',
    roof_color:'#001122',facade_material:'limestone'}
  serve(t,archive(0,6,[
    [0,parent],[21,{...parent,class:'library',subtype:'education'}],
    [42,{...parent,class:'office',subtype:'commercial'}],
    [63,parent],[63,{...parent,class:'temple'}],
    [84,{...parent,sources:'[{"provider":"osm"},{"provider":"other"}]'}],
    [105,{...parent,subtype:'residential'}],
    [126,{has_parts:1,subtype:'religious',sources:parent.sources,'@geometry_source':'OpenStreetMap'}],
    [147,parent,2]
  ]))
  const building=()=>({
    grid,radius:220,buildings:[box(4).map(p=>({x:p.x/2,y:p.y/2})),box(0),box(21)],
    buildingInfo:[{group:0,height:29,kind:'attraction'},{group:0,height:42,base:29},{height:18}],
    landmarks:[{building:0,kind:'attraction',footprint:box(0)}]
  })
  const source=building(),initial=structuredClone(source),result=await overture(source,signal)
  assert.deepEqual(source,initial)
  assert.deepEqual(result.get(0),{kind:'cathedral'})
  assert.deepEqual(result.get(1),{kind:'cathedral',roofShape:'dome',roofRise:13,
    roofColour:0x00ffff,roofMaterial:'copper',colour:0xffff00})
  assert.deepEqual(result.get(2),{kind:'library'})
  const unlabelled=await overture({grid,radius:220,buildings:[box(126)]},signal)
  assert.deepEqual(unlabelled.get(0),{kind:'religious'})
  for(const props of [{kind:'house'},{kind:'museum'},{material:'glass'},{survey:{height:44}},{name:'Tour Eiffel'}]){
    const group=building()
    Object.assign(group.buildingInfo[1],props)
    const updates=await overture(group,signal)
    assert.equal(updates.get(0),undefined)
    assert.equal(updates.get(1)?.kind,undefined)
  }
  const reject=async (rings,radius=220)=>{
    const changes=await overture({grid,radius,buildings:rings,buildingInfo:rings.map(()=>({height:18}))},signal)
    assert.equal(changes,undefined)
  }
  await reject([box(42),box(63),box(84),box(105)]) // office, ambiguity, mixed source, unsupported subtype
  await reject([box(0),box(0)]) // two local owners for the same shell
  await reject([box(0)],20) // clipped at the map edge
  await reject([box(0).map(p=>({x:147+p.x/10,y:p.y/10}))]) // tiny annex in a multipart relation
})

for(const [name,size,level,accepted,requests] of [
  ['dense transfer',1.75,0,true,2],
  ['dense decoded tile',7,1,true,2],
  ['excessive transfer',2.1,0,false,1],
  ['excessive expansion',8.1,1,false,2]
]){
  test('building tile limits for '+name,async t=>{
    // Each fixture represents a different archive. Isolate its range cache.
    const {overture}=await import('../build/server/overture.js?fixture='+size)
    const ranges=serve(t,archive(Math.ceil(size*1024*1024),level))
    const updates=await overture(town(),signal)
    assert.equal(updates?.get(0)?.roofShape,accepted?'dome':undefined)
    assert.equal(ranges(),requests)
  })
}

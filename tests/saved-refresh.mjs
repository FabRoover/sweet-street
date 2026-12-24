import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/saved-refresh.ts',import.meta.url))],
  write:false,bundle:true,platform:'node',format:'esm'
})
const {latestBuildings,hasRoofData}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

const town={
  grid:{x:8192,y:8192,width:2400},radius:220,
  nodes:[{x:1,y:2},{x:3,y:4}],edges:[{a:0,b:1}],
  buildings:[[{x:0,y:0},{x:1,y:0},{x:0,y:1}]],buildingInfo:[{height:8,roofShape:'hipped'}]
}
const demo={...town,radius:280}
const saved={town,stamp:'old',saved:'local id',place:{lat:0,lon:0,via:'geoapify',label:'private'}}
const updated={...town,buildingInfo:[{height:9,roofShape:'dome'}]}

test('only sends a signed map, accepts a verified update or a same-stamp check',async()=>{
  for(const changed of [false,true]){
    const reply=changed?{town:updated,stamp:'new'}:{stamp:'old'}
    const result=await latestBuildings(saved,demo,async(path,data)=>{
      assert.equal(path,'restore')
      assert.deepEqual(data,{town,stamp:'old',refresh:true})
      return Response.json({...reply,refreshed:true})
    })
    assert.deepEqual(result,{town,...reply})
  }
})

test('an unsigned bundled example only needs a reference to the server copy',async()=>{
  const result=await latestBuildings({town:demo},demo,async(path,data)=>{
    assert.equal(path,'restore')
    assert.deepEqual(data,{refresh:true,example:true})
    return Response.json({refreshed:true,town:demo,stamp:'new'})
  })
  assert.equal(result.stamp,'new')
})

test('when only outlines arrive, retry once with the signed copy and keep it if surveys stay offline',async()=>{
  const bare={...town,buildingInfo:[{height:8}]}
  assert.equal(hasRoofData({...bare,scenery:{sources:['canopy','dem']}}),false)
  assert.equal(hasRoofData({...bare,scenery:{sources:['overture']}}),true)
  for(const online of [false,true]){
    const calls=[]
    const result=await latestBuildings({town:bare},demo,async(path,data)=>{
      calls.push(path)
      if(path==='build')return Response.json({town:bare,stamp:'first'})
      assert.deepEqual(data,{town:bare,stamp:'first',refresh:true})
      if(!online)throw Error('offline')
      return Response.json({refreshed:true,town:updated,stamp:'second'})
    })
    assert.deepEqual(calls,['build','restore'])
    assert.equal(hasRoofData(result.town),online)
    assert.equal(result.stamp,online?'second':'first')
  }
})

test('an outage, missing data or a changed course cannot replace a save',async()=>{
  for(const response of [
    new Response(null,{status:503}),
    Response.json({refreshed:false}),
    Response.json({refreshed:true,town:demo,stamp:'new'}),
    Response.json({refreshed:true,town:{...town,edges:[]},stamp:'new'}),
    Response.json({refreshed:true,town:{...town,grid:{...town.grid,x:1}},stamp:'new'})
  ]){
    const result=await latestBuildings(saved,demo,async path=>{
      assert.equal(path,'restore')
      return response
    })
    assert.equal(result,undefined)
  }
})

test('a retired signature can be renewed from coordinates without sharing local labels or losing roofs',async()=>{
  for(const candidate of [updated,demo,{...updated,buildingInfo:[{}]},{...updated,buildings:[]}]){
    const paths=[]
    const result=await latestBuildings(saved,demo,async(path,data)=>{
      paths.push(path)
      if(path==='restore')return new Response(null,{status:409})
      assert.deepEqual(data,{refresh:true,lat:0,lon:0,via:'geoapify'})
      return Response.json({town:candidate,stamp:'new'})
    })
    assert.deepEqual(paths,['restore','build'])
    assert.deepEqual(result,candidate===updated?{town:updated,stamp:'new'}:undefined)
  }
})

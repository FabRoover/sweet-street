import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from '../build/server/maps.js'
import {lidar} from '../build/server/lidar.js'
import {terrain,globalGround} from '../build/server/terrain.js'
import {frenchBuildings} from '../build/server/bd-topo.js'
import {gridFor,position} from '../build/shared/mercator.js'

const signal=new AbortController().signal
const grid=gridFor(48.8584,2.2945)
const box=(x,y,w=18,h=18)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
const blocks=(...xs)=>({grid,radius:220,buildings:xs.map(x=>box(x,0)),buildingInfo:xs.map(()=>({height:5}))})
const shape=(rings,p={})=>({
  geometry:{type:'MultiPolygon',coordinates:[rings.map(ring=>ring.map(p=>position(grid,p)))]},
  properties:{etat_de_l_objet:'En service',hauteur:14,nombre_d_etages:4,
    materiaux_des_murs:'10',materiaux_de_la_toiture:'20',...p}
})
function feed(t,...features){
  return t.mock.method(globalThis,'fetch',async()=>Response.json({type:'FeatureCollection',features}))
}

test('terrain uses metres relative to the centre in NW-to-SE order on all boards',()=>{
  for(const r of [170,220,520]){
    const d=terrain(r,(x,y)=>23+x*.05+y*.1)
    assert.equal(d.size,33)
    assert.equal(d.heights.length,33**2)
    assert.equal(d.heights[0],Math.round(-1.5*r)/10)
    assert.equal(d.heights[16*33+16],0)
    assert.equal(d.heights[16*33+32],r/20)
    assert.equal(d.heights.at(-1),Math.round(1.5*r)/10)
  }
  assert.equal(terrain(220,x=>x>50?undefined:12),undefined)
  assert.equal(terrain(220,()=>-32768),undefined)
  const pit=terrain(220,(x,y)=>Math.hypot(x,y)<10?-41:25)
  assert.ok(pit.heights.every(h=>h===0))
})

test('the bundled Covent Garden survey retains the southern slope',async()=>{
  const {size,heights}= (await example()).scenery.terrain
  assert.equal(size,33)
  assert.ok(heights.every(Number.isFinite))
  assert.equal(heights[size*16+16],0)
  assert.ok(heights.at(-1)<-10&&heights[16]>0)
})

test('English terrain is sampled independently of the roof return',async()=>{
  const t={radius:220,grid:gridFor(51.512,-.12)}
  const survey=await lidar(t,signal,async(layer,p)=>{
    const data=new Float32Array((p.right-p.left)*(p.top-p.bottom))
    return data.fill(layer==='FZ_DSM'?45:27)
  })
  assert.equal(survey(0,0),18)
  assert.equal(survey.ground(0,0),27)
  assert.equal(survey.ground(300,0),undefined)
})

test('global terrain is optional, bounded and abortable',async t=>{
  const map=blocks(0)
  const calls=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}))
  assert.equal(await globalGround(map,AbortSignal.abort()),undefined)
  assert.equal(await globalGround({...map,radius:530},signal),undefined)
  assert.equal(calls.mock.callCount(),0)
  assert.equal(await globalGround(map,signal),undefined)
  assert.ok(calls.mock.callCount()<=4&&calls.mock.callCount()>0)
  for(const {arguments:[url]} of calls.mock.calls)
    assert.match(url,/^https:\/\/s3.amazonaws.com\/elevation-tiles-prod\/geotiff\/12\/\d+\/\d+\.tif$/)
})

test('a French survey match enriches the correct terrace and preserves other roofs',async t=>{
  const town=blocks(-30,-12,6,24,42,60)
  town.buildingInfo[3]={name:'Tour Eiffel',height:330}
  town.buildingInfo[4]={height:28,material:'brick',roofMaterial:'metal',levels:9}
  town.buildingInfo[5]={height:5,survey:{height:13,form:'gabled',rise:3}}
  const old=structuredClone(town)
  const calls=feed(t,shape([box(-12,0)],{altitude_minimale_sol:27,altitude_maximale_toit:44.7}),
    shape([box(6,0)],{etat_de_l_objet:'En projet'}),shape([box(24,0)]),shape([box(42,0)]),shape([box(60,0)]))
  const updates=await frenchBuildings(town,signal)
  assert.deepEqual(town,old)
  assert.deepEqual(updates.get(1),{survey:{height:17.7},material:'stone',roofMaterial:'slate',levels:4})
  assert.deepEqual(updates.get(5),{material:'stone',roofMaterial:'slate',levels:4})
  assert.equal(updates.size,2)
  const u=new URL(calls.mock.calls[0].arguments[0])
  assert.equal(u.hostname,'data.geopf.fr')
  const bounds=u.searchParams.get('bbox').split(',').slice(0,4)
  assert.ok(bounds.every(v=>/^[-0-9]+(?:\.\d{1,3})?$/.test(v)))
})

test('French survey skips ambiguous matches, courtyard holes and unavailable areas',async t=>{
  const town=blocks(0,30)
  const calls=feed(t,shape([box(0,0)]),shape([box(0,0)],{hauteur:29}),
    shape([box(24,-6,30,30),box(29,-1,20,20)]))
  assert.equal(await frenchBuildings({...town,grid:gridFor(35,139)},signal),undefined)
  assert.equal(await frenchBuildings({...town,grid:gridFor(51.51,-.12)},signal),undefined)
  assert.equal(await frenchBuildings(town,AbortSignal.abort()),undefined)
  assert.equal(calls.mock.callCount(),0)
  assert.equal(await frenchBuildings(town,signal),undefined)
})

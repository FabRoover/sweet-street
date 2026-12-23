import assert from 'node:assert/strict'
import {test} from 'node:test'
import {example, makeTown, search} from '../build/server/maps.js'
import {network, addShortcuts, clip, polygon} from '../build/server/maps-graph.js'

function connected({nodes,edges}) {
  const links = nodes.map(()=>[])
  const seen = new Set()
  for (const {a,b} of edges) {
    assert.ok(nodes[a] && nodes[b])
    assert.notEqual(a,b)
    assert.ok(!links[a].includes(b),'duplicate edge')
    links[a].push(b)
    links[b].push(a)
  }
  seen.add(0)
  for (const i of seen) for (const j of links[i]) seen.add(j)
  assert.equal(seen.size,nodes.length)
}

test('offline Covent Garden has named streets, parks, real blocks and many routes',async()=>{
  const town=await example()
  connected(town)
  assert.ok(town.edges.length>town.nodes.length+10)
  assert.ok(town.edges.some(e=>e.name==='James Street'))
  assert.ok(town.edges.some(e=>e.name==='Covent Garden'))
  assert.ok(town.buildings.length>50 && town.parks.length>0)
  assert.ok(town.nodes.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<=town.radius))
  assert.doesNotMatch(JSON.stringify(town),/"(?:lat|lon|query|postcode|housenumber)"\s*:/)
  assert.match(town.attribution,/OpenStreetMap/)
  town.nodes.length=0
  assert.ok((await example()).nodes.length>0)
})

test('a crossing in the middle of two vector lines is a playable four-way junction',()=>{
  const streets = [
    {a:{x:-60,y:0},b:{x:60,y:0},rank:0,grade:0},
    {a:{x:0,y:-60},b:{x:0,y:60},rank:0,grade:0},
    {a:{x:0,y:60},b:{x:0,y:-60},rank:0,grade:0},
    {a:{x:400,y:450},b:{x:490,y:450},rank:0,grade:0}
  ]
  const graph=network(streets,[{...streets[0],name:'High Street'}])
  connected(graph)
  assert.equal(graph.nodes.length,5)
  assert.equal(graph.edges.filter(e=>e.name==='High Street').length,2)
  const junction=graph.nodes.findIndex(p=>p.x===0 && p.y===0)
  assert.equal(graph.edges.filter(e=>e.a===junction||e.b===junction).length,4)
})

test('bounded geometry removes tile buffers and clips parks',()=>{
  const box={left:-50,right:50,top:-50,bottom:50}
  assert.deepEqual(clip({x:-70,y:10},{x:70,y:10},box),[{x:-50,y:10},{x:50,y:10}])
  assert.equal(clip({x:-60,y:-10},{x:-55,y:20},box),undefined)
  const ring=polygon([{x:-70,y:-70},{x:70,y:-70},{x:70,y:70},{x:-70,y:70},{x:-70,y:-70}],box,40,20)
  assert.equal(ring.length,4)
  assert.ok(ring.every(p=>Math.abs(p.x)===50 && Math.abs(p.y)===50))
})

test('a sparse country lane gets two marked detours without losing the original road',()=>{
  const town={radius:260,...network([{a:{x:-230,y:0},b:{x:230,y:0},rank:0,grade:0}],[])}
  const original=structuredClone(town.edges)
  addShortcuts(town)
  connected(town)
  assert.deepEqual(town.edges.slice(0,original.length),original)
  assert.equal(town.edges.length-town.nodes.length+1,2)
  assert.ok(town.edges.slice(original.length).every(e=>e.kind==='shortcut'))
  assert.ok(town.nodes.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<=town.radius))
})

test('coordinates bypass the provider, malformed values are rejected before network use',async(t)=>{
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected fetch')})
  assert.deepEqual(await search('51.51, -0.12'),[{label:'51.51, -0.12',lat:51.51,lon:-.12}])
  await assert.rejects(search(' '),/Enter/)
  await assert.rejects(search('89, 0'),/outside/)
  for (const bad of ['45',undefined,null,Infinity,NaN,90]) await assert.rejects(makeTown(bad,0),/Choose/)
  assert.equal(f.mock.callCount(),0)
})

test('one explicit search returns unique labelled addresses, excluding invalid features',async(t)=>{
  const p={
    geometry:{coordinates:[-.12,51.51]},
    properties:{housenumber:'1',street:'High Street',city:'London',country:'United Kingdom'}
  }
  const f=t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.searchParams.get('q'),'1 High Street, London')
    return Response.json({features:[p,p,{...p,geometry:{coordinates:[200,100]}}]})
  })
  const matches=await search('1 High Street, London')
  assert.deepEqual(matches,[{label:'1 High Street, London, United Kingdom',lat:51.51,lon:-.12}])
  assert.equal(f.mock.callCount(),1)
})

test('no roads returns a clear error instead of a substituted map',async(t)=>{
  t.mock.method(globalThis,'fetch',async url=>String(url).endsWith('/planet') ?
    Response.json({tiles:['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf']}) :
    new Response(null,{status:204}))
  await assert.rejects(makeTown(0,0),/Too few mapped streets/)
})

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {example, makeTown, search,streetCoverage} from '../build/server/maps.js'
import {network, clip, polygon} from '../build/server/maps-graph.js'
import {extract} from '../build/server/map-data.js'
import {gridFor,position,zoomAt} from '../build/shared/mercator.js'

test('a map pixel and a race metre agree across tile boundaries and latitudes',async()=>{
  const demo=await example()
  assert.deepEqual(demo.grid,gridFor(51.5117363,-.1226769))
  for(const [lat,lon] of [[0,0],[51.5117363,-.1226769],[-33.86,151.21],[76,179.9999]]){
    const grid=gridFor(lat,lon)
    for(const p of [{x:0,y:0},{x:190,y:-173},{x:-490,y:421}]){
      const [lng,latitude]=position(grid,p)
      const reprojected=gridFor(latitude,lng)
      for(const scale of [.6,3.7,12]){
        const pixel=512*2**zoomAt(grid,scale)/2**14
        for(const k of ['x','y'])assert.ok(Math.abs((reprojected[k]-grid[k])*pixel-p[k]*scale)<.0001)
      }
    }
  }
})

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
  const names=new Set(town.edges.map(e=>e.name).filter(Boolean))
  assert.ok(names.size>=50 && names.has('James Street') && names.has('Covent Garden'))
  assert.ok(town.landmarks.some(m=>m.name==='Royal Opera House'))
  assert.ok(town.landmarks.some(m=>m.name==='London Transport Museum'))
  assert.ok(town.buildings.length>400 && town.parks.length>0 && town.plazas.length>0)
  assert.equal(town.buildingInfo.length,town.buildings.length)
  assert.ok(town.buildingInfo.some(b=>b.holes?.length))
  assert.ok(town.buildingInfo.some(b=>b.base>0 && b.height>b.base))
  assert.ok(town.buildingInfo.some(b=>b.colour!==undefined))
  assert.ok(town.edges.every(e=>['road','path'].includes(e.kind)&&e.width>0))
  assert.ok(town.nodes.every(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<=town.radius))
  assert.doesNotMatch(JSON.stringify(town),/"(?:lat|lon|query|postcode|housenumber)"\s*:/)
  assert.match(town.attribution,/OpenStreetMap/)
  town.nodes.length=0
  assert.ok((await example()).nodes.length>0)
})

test('the Covent Garden chase leaves the market entrances clear and keeps the neighbourhood connected',async()=>{
  const town=await example()
  const {turns,span}=streetCoverage(town)
  assert.ok(turns>=25&&turns<85)
  assert.ok(span>town.radius*1.6)
  const degree=town.nodes.map(()=>0)
  let pavement=0,road=0
  for(const e of town.edges){
    degree[e.a]++;degree[e.b]++
    if(e.name!=='Strand')continue
    const a=town.nodes[e.a],b=town.nodes[e.b],length=Math.hypot(a.x-b.x,a.y-b.y)
    if(e.kind==='road')road+=length
    else pavement+=length
  }
  // One pavement section still connects Bull Inn Court. There should no
  // longer be a second playable copy running the full length of the Strand.
  assert.ok(road>500&&pavement<road*.1)
  for(const [i,p] of town.nodes.entries()){
    if(Math.hypot(p.x,p.y)<50)assert.ok(degree[i]>=2,'dead-end access beside the market')
  }
})

test('separate footprints, a courtyard and their elevation survive a grouped tile feature',()=>{
  const ring=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h},{x,y}]
  const a=ring(2,2,20,18),court=ring(4,6,12,10),b=ring(32,11,3,4)
  const feature={type:3,properties:{render_height:14,render_min_height:3,colour:'#ce8844'},
    bbox:()=>[2,2,35,20],loadGeometry:()=>[a,court.toReversed(),b]}
  const tile={layers:{building:{length:1,extent:100,feature:()=>feature}}}
  const town=extract([{tile,left:0,top:0,width:100}],50)
  assert.deepEqual(town.buildings,[a.slice(0,-1),b.slice(0,-1)])
  assert.deepEqual(town.buildingInfo,[
    {base:3,height:14,colour:0xce8844,holes:[court.slice(0,-1)]},
    {base:3,height:14,colour:0xce8844}
  ])
})

test('a straight road remains a straight road on a sparse map',()=>{
  const graph=network([{a:{x:-230,y:0},b:{x:230,y:0},rank:0,grade:0}],[])
  connected(graph)
  assert.equal(graph.edges.length,graph.nodes.length-1)
  assert.ok(graph.nodes.every(p=>p.y===0))
})

test('map coverage detects streets linked by an intersection just beyond the first crop',()=>{
  const street=(x,y,x1,y1)=>segment(x,y,x1,y1,{name:'Side Street',width:6})
  const lines=[street(-40,-200,-40,200),street(40,-200,40,200)]
  const a=streetCoverage(network(lines,[]))
  assert.ok(a.outside>120 && a.outside>a.inside*.55)
  assert.equal(a.span,0)
  assert.equal(a.turns,0)
  const b=streetCoverage(network([...lines,street(-40,200,-40,240),street(-40,240,40,240),street(40,240,40,200)],[]))
  assert.ok(b.inside>a.inside+75 && b.outside===0)
  assert.equal(b.span,80)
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

function segment(x1,y1,x2,y2,props={}) {
  return {a:{x:x1,y:y1},b:{x:x2,y:y2},rank:0,grade:0,...props}
}

test('close parallel streets retain a short connecting alley and a substantial cul-de-sac',()=>{
  const graph=network([
    segment(-40,0,40,0,{name:'Market Street',width:5}),
    segment(-40,7,40,7,{rank:2,name:'Mews',width:3}),
    segment(0,0,0,7,{rank:3,width:1.9}),
    // The 7 m alley really connects two streets. The original 3 m
    // doorstep was a dead end, unlike this longer named court.
    segment(10,7,10,37,{rank:3,name:'Court',width:2.5}),
    segment(-10,7,-10,10,{rank:3,name:'Doorstep',width:2.5})
  ],[])
  connected(graph)
  assert.equal(graph.nodes.length,8)
  assert.equal(graph.edges.length,7)
  assert.equal(graph.edges.filter(e=>e.name==='Mews' && e.width===3).length,3)
  assert.equal(graph.edges.filter(e=>e.name==='Market Street' && e.width===5).length,2)
  assert.ok(graph.edges.some(e=>e.kind==='path' && e.name==='Court' && e.width===2.5))
  assert.ok(graph.nodes.some(p=>p.x===10 && p.y===37))
  assert.ok(!graph.edges.some(e=>e.name==='Doorstep'))
})

test('same-name pavements and repeated crossings give way to the real road and one park entrance',()=>{
  const path=(x,y,u,v,name)=>segment(x,y,u,v,{rank:3,width:2.4,name})
  const graph=network([
    segment(-120,0,120,0,{width:6,name:'Park Street'}),
    path(-120,7,120,7,'Park Street'),
    ...[-75,-30,10,75].map(x=>path(x,0,x,7)),
    path(10,7,10,110),path(10,110,90,110),path(90,110,90,40),path(90,40,10,40)
  ],[])
  connected(graph)
  assert.equal(graph.edges.length-graph.nodes.length+1,1)
  assert.ok(graph.nodes.some(p=>p.x===10&&p.y===0))
  assert.ok(graph.nodes.some(p=>p.x===90&&p.y===110))
  assert.ok(graph.nodes.every(p=>p.y===0||p.x===10||p.y>=40))
  assert.ok(graph.edges.filter(e=>e.name==='Park Street').every(e=>e.kind==='road'))
})

test('a winding rural footpath across several short segments remains playable on its own',()=>{
  const points=[[-32,0],[-22,3],[-14,8],[-4,12],[9,8],[16,4],[26,-1]]
  const graph=network(points.slice(1).map((p,i)=>segment(...points[i],...p,{rank:3,width:2.4})),[])
  connected(graph)
  assert.equal(graph.edges.length,graph.nodes.length-1)
  assert.ok(graph.nodes.some(p=>p.x===-32))
  assert.ok(graph.nodes.some(p=>p.x===26))
  assert.ok(graph.nodes.some(p=>p.y===12))
})

test('subtle bends, street name and width boundaries survive on one uninterrupted route',()=>{
  const graph=network([
    segment(-40,0,-20,1.5,{width:7}),segment(-20,1.5,0,0,{width:7}),
    segment(0,0,60,0,{width:6}),segment(60,0,70,0,{width:4}),
  ],[
    segment(-40,0,-20,1.5,{name:'Curved Road'}),segment(-20,1.5,0,0,{name:'Curved Road'}),
    segment(0,0,30,0,{name:'First Street'}),segment(30,0,70,0,{name:'Second Street'})
  ])
  connected(graph)
  assert.ok(graph.nodes.some(p=>p.x===-20 && p.y===1.5))
  assert.equal(graph.edges.filter(e=>e.name==='Curved Road').length,2)
  assert.deepEqual(graph.edges.filter(e=>e.name==='Second Street').map(e=>e.width).sort(),[4,6])
  assert.ok(graph.nodes.some(p=>p.x===30 && p.y===0))
})

test('a bridge retains its approaches without a turn onto the road below',()=>{
  const bridge={grade:1,name:'Viaduct',width:8}
  const graph=network([
    segment(-85,0,-30,0),segment(-30,0,0,0,bridge),segment(0,0,30,0,bridge),
    segment(30,0,85,0),segment(0,-30,0,0,{name:'Bank Lane',width:4}),
    segment(0,0,0,30,{name:'Bank Lane',width:4})
  ],[])
  connected(graph)
  assert.ok(graph.nodes.some(p=>p.x===-85))
  assert.ok(graph.nodes.some(p=>p.x===85))
  assert.ok(graph.nodes.every(p=>p.y===0))
  assert.ok(graph.context.length)
  assert.ok(graph.context.every(s=>s.name==='Bank Lane' && s.width===4 && s.a.x===0 && s.b.x===0))
})

test('an overlapping duplicate and a quantised T junction give one route, retaining detached paths as scenery',()=>{
  const graph=network([
    segment(-35,0,35,0),segment(30,0,-35,0),segment(0,-35,0,-.3),
    segment(-5,5,5,5,{name:'Garden Walk',rank:3,width:2}),
  ],[])
  connected(graph)
  assert.equal(graph.edges.length,3)
  assert.deepEqual(graph.context,[{a:{x:-5,y:5},b:{x:5,y:5},kind:'path',width:2,name:'Garden Walk'}])
})

test('tile rounding at a junction leaves no tiny link but preserves the next distinct turn',()=>{
  const graph=network([
    segment(-30,0,30,0),segment(0,-20,0,0),
    segment(.2,0,.2,25),segment(3,0,3,20)
  ],[])
  connected(graph)
  assert.equal(graph.nodes.filter(p=>p.y===0).length,4)
  assert.ok(graph.nodes.some(p=>p.x===3 && p.y===0))
  for(const edge of graph.edges){
    const a=graph.nodes[edge.a], b=graph.nodes[edge.b]
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>.4)
  }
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

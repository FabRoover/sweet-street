import assert from 'node:assert/strict'
import test from 'node:test'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {network} from '../build/server/maps-graph.js'
import {withShortcuts} from '../build/shared/shortcuts.js'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/paving.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
})
const {roadPlan,squares,plazaPlan,bankPlan}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))
const pt=(x,y)=>({x,y})
const box=(x,y,w,h)=>[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)]
const map=()=>({
  radius:60,plazas:[],water:[],nodes:[pt(-40,0),pt(0,0),pt(40,0),pt(0,30)],
  edges:[{a:0,b:1,kind:'road',width:8.6},{a:1,b:2,kind:'road',width:8.6},{a:1,b:3,kind:'path',width:2.4}]
})

test('runnable shoulders stay wide while street and footpath surfaces differ',()=>{
  const town=map(),before=structuredClone(town)
  const {paths,layers}=roadPlan(town)
  assert.deepEqual(town,before)
  assert.ok(paths[2].core<paths[0].core)
  assert.ok(paths[2].width>6.5)
  const zebra=layers.find(l=>l.ink===0xffface)
  assert.ok(zebra.lines.length>=4)
  assert.ok(zebra.lines.every(l=>l.a.x<0&&l.b.x>0))
  town.nodes[3]=pt(30,2)
  assert.ok(!roadPlan(town).layers.some(l=>l.ink===0xffface))
})

function parallel(gap=7){
  return {radius:60,water:[],parks:[],buildings:[],
    nodes:[pt(-40,0),pt(0,0),pt(40,0),pt(-40,gap),pt(0,gap),pt(40,gap)],
    edges:[[0,1],[1,2],[3,4],[4,5]].map(([a,b])=>({a,b,kind:'road',width:5}))}
}
const lines=(plan,ink)=>plan.layers.find(l=>l.ink===ink)?.lines??[]
const medians=plan=>lines(plan,0x475965)
const crossingBars=plan=>lines(plan,0xfff9de)

test('striped paths open a visible gap in the divider on both narrow and broad streets',()=>{
  for(const gap of [3.8,7]){
    const town=parallel(gap),link={a:1,b:4,kind:'path',width:2.4}
    town.edges.push(link)
    const before=structuredClone(town),plan=roadPlan(town)
    const lanes=medians(plan),bars=crossingBars(plan)
    assert.equal(lanes.length,2)
    assert.ok(lanes.every(l=>l.a.y===gap/2&&l.b.y===gap/2))
    assert.ok(lanes.some(l=>l.a.x<-30&&l.b.x<=-2))
    assert.ok(lanes.some(l=>l.b.x>30&&l.a.x>=2))
    assert.ok(bars.length>=2)
    assert.ok(bars.every(l=>l.a.x*l.b.x<0&&l.a.y>0&&l.b.y<gap&&l.road==null))
    assert.deepEqual(town,before)
  }
})

test('a short blind alley pointing into the divider does not show a way through',()=>{
  const town=parallel()
  town.nodes.push(pt(0,5))
  town.edges.push({a:1,b:6,kind:'path',width:2.4})
  const plan=roadPlan(town)
  assert.deepEqual(crossingBars(plan),[])
  assert.ok(medians(plan).some(l=>l.a.x<=0&&l.b.x>=0))
})

test('a playable shortcut gets an opening and stripes while a parallel overpass stays separate',()=>{
  const lanes=parallel()
  lanes.edges=[{a:0,b:2},{a:3,b:5},{a:0,b:3}]
  const t=withShortcuts(lanes)
  assert.ok(t.edges.some(e=>e.shortcut))
  const plan=roadPlan(t)
  assert.ok(crossingBars(plan).some(l=>l.a.x*l.b.x<0))
  assert.ok(medians(plan).length>=2&&medians(plan).every(l=>l.b.x<0||l.a.x>0))
  const overpass=parallel()
  overpass.edges[0].bridge=overpass.edges[1].bridge=true
  const raised=roadPlan(overpass)
  assert.deepEqual(medians(raised),[])
  assert.deepEqual(crossingBars(raised),[])
})

test('mapped deck and step metadata survive network generation without changing routing',()=>{
  const run=[{a:pt(-40,0),b:pt(0,0),grade:1,width:6,rank:0,bridge:true},
    {a:pt(0,0),b:pt(130,0),grade:0,width:1.9,rank:3,surface:'steps'}]
  const graph=network(run,[])
  const plain=network(run.map(({surface,bridge,...r})=>r),[])
  assert.deepEqual(graph.nodes,plain.nodes)
  assert.deepEqual(graph.edges.map(({surface,bridge,...e})=>e),plain.edges)
  assert.ok(graph.edges.some(e=>e.surface==='steps'))
  const {decks,layers}=roadPlan({...graph,water:[]})
  assert.equal(decks.length,1)
  assert.ok(layers.some(l=>l.ink===0xffefba))
})

test('old maps get a deck across water, not on adjacent banks or clipped water edges',()=>{
  const town=map()
  town.water=[box(-60,-18,38,36),box(10,1,18,20)]
  assert.equal(roadPlan(town).decks.length,1)
  for(const layer of bankPlan(town))assert.ok(!layer.lines.some(({a,b})=>a.x===-60&&b.x===-60))
  town.grid={x:1.22,y:1.32,width:100}
  for(const layer of bankPlan(town))assert.ok(!layer.lines.some(({a,b})=>a.x===-22&&b.x===-22))
})

test('two parallel Pont d’Iéna lanes share stonework but remain separate routes',()=>{
  const town=map()
  town.edges=[];town.nodes=[]
  for(const z of [8,-8]){
    const a=town.nodes.length
    town.nodes.push(pt(-50,z),pt(-40,z),pt(30,z),pt(60,z))
    town.edges.push({a,b:a+1,name:'Pont d’Iéna'},{a:a+1,b:a+2,bridge:true},{a:a+2,b:a+3,bridge:true})
  }
  const before=structuredClone(town)
  const {decks,layers}=roadPlan(town)
  assert.equal(decks.length,1)
  assert.ok(layers.some(l=>l.lines.some(s=>s.width===35)))
  assert.deepEqual(town,before)
  town.edges[0].name='Other'
  assert.equal(roadPlan(town).decks.length,4)
})

test('ignore pavement slivers and keep grid lines confined to public squares',()=>{
  const town=map()
  const square=box(-20,-20,40,40)
  town.plazas=[square,box(30,-40,5,80)]
  assert.deepEqual(squares(town),[square])
  const tiles=plazaPlan(town)[0]
  assert.ok(tiles.lines.length>10)
  for(const line of tiles.lines)for(const p of [line.a,line.b])assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<=20)
})

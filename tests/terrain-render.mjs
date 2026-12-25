import assert from 'node:assert/strict'
import test from 'node:test'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({stdin:{
  resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {relief} from './relief'
    export {roadPlan} from './paving'
    export {makeTownView} from './town'
    export {hillside,padFor,sunlight} from './hillside'
  `},bundle:true,platform:'node',format:'esm',write:false})
const {relief,roadPlan,makeTownView,hillside,padFor,sunlight}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

const pt=(x,y)=>({x,y})
const rect=(x,y,w,h)=>[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)]
const crossing=()=>({
  radius:80,buildings:[],parks:[],water:[],attribution:'',
  nodes:[pt(-60,0),pt(60,0),pt(0,-60),pt(0,60)],
  edges:[{a:0,b:1,kind:'road',width:8,bridge:true},{a:2,b:3,kind:'road',width:8}]
})
const hill=()=>{
  const t=crossing()
  const size=33,heights=Array.from({length:size*size},(_,i)=>(i%size-16)*1.3)
  t.scenery={sources:['dem'],date:'',terrain:{size,heights},trees:[],groves:[],lawns:[]}
  return t
}
test('even without a survey, bridge zero has a continuous raised deck with rails and a separate lower road',()=>{
  const town=crossing(),original=structuredClone(town)
  const model=makeTownView(town),level=relief(town).deck(0,0,0),core=roadPlan(town).paths[0].core
  assert.ok(level>3)
  const deck=model.children.find(m=>m.userData.deck)
  assert.ok(deck?.userData.occluder)
  assert.equal(deck.children[0].geometry,deck.geometry)
  const {position}=deck.geometry.attributes
  const top=[]
  let rail=false
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(Math.abs(x)<8&&y>level+1)rail=true
    if(Math.abs(x)<54&&Math.abs(Math.abs(z)-core*.5)<.001&&Math.abs(y-relief(town).deck(0,x,z)-.304)<.001)top.push(x)
  }
  assert.ok(rail)
  assert.ok(top.length>50)
  top.sort((a,b)=>a-b)
  for(let i=1;i<top.length;i++)assert.ok(top[i]-top[i-1]<=2.01)
  const lower=model.children[0].geometry.attributes.position
  for(let i=0;i<lower.count;i++)assert.ok(lower.getY(i)<.3)
  assert.deepEqual(town,original)
})
test('a thin mapped bridge slab does not turn into a building across the elevated lane',()=>{
  const town=crossing()
  town.buildings=[rect(-45,-8,90,16),rect(-40,20,80,12),rect(-40,-8,80,16)]
  town.buildingInfo=[{height:9,base:7},{height:9,base:7},{height:42,base:40}]
  const {slabs,layers}=roadPlan(town)
  assert.deepEqual([...slabs],[0])
  assert.ok(layers.some(l=>l.lines.some(stroke=>stroke.road===0&&stroke.width===16)))
  assert.ok(makeTownView(town).children.some(m=>m.userData.building))
})
test('each house has a level roof and its own stepped foundation on a sloping row',()=>{
  const town=hill()
  town.edges=[]
  town.buildings=[rect(-38,-15,16,12),rect(-18,-15,16,12)]
  town.buildingInfo=[{height:13,roofShape:'flat'},{height:13,roofShape:'flat'}]
  const a=padFor(town,0),b=padFor(town,1)
  assert.ok(a.exposed&&b.exposed&&b.level>a.level+3)
  const blocks=makeTownView(town).children.filter(m=>m.userData.building)
  assert.ok(blocks.length)
  const samples=[0,0]
  for(const block of blocks){
    const {position,rise}=block.geometry.attributes
    for(let i=0;i<position.count;i++){
      const index=position.getX(i)<-20?0:1
      const datum=index?b.level:a.level
      assert.ok(Math.abs(position.getY(i)-rise.getX(i)-datum)<.001)
      if(rise.getX(i)>12)samples[index]++
    }
  }
  assert.ok(samples.every(n=>n>3))
})
test('surveyed slopes receive directional light, retaining walls and actual stair risers',()=>{
  const town=hill()
  town.edges[0]={a:0,b:1,kind:'path',surface:'steps',width:2}
  const original=structuredClone(town),surface=relief(town),faces=[]
  assert.ok(sunlight(surface,town.radius)(0,0)>1.1)
  hillside(town,roadPlan(town).paths,f=>faces.push(f))
  const vertical=faces.filter(({points:[a,b,c]})=>b[0]===c[0]&&b[2]===c[2]&&Math.abs(a[2]-b[2])>2)
  assert.ok(vertical.some(({points:[a,b,c]})=>c[1]-b[1]>.12&&Math.abs(a[2])<3))
  assert.ok(vertical.some(({points:[a,b,c]})=>c[1]-b[1]>.45&&Math.abs(a[2])>6))
  assert.deepEqual(town,original)
})

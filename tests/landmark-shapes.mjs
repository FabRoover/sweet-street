import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('..',import.meta.url)),contents:`
    export {architecture} from './src/architecture'
    export {landmarkShapes} from './src/landmark-shapes'
    export {District} from './src/town-geometry'
    export {buildings} from './src/buildings'`},
  write:false,bundle:true,platform:'node',format:'esm'
})
const {architecture,landmarkShapes,District,buildings}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

const round=(radius,n=20)=>Array.from({length:n},(_,i)=>{
  const a=i*2*Math.PI/n+.11
  return {x:radius*Math.cos(a),y:radius*Math.sin(a)}
})
const rect=(x,y,w,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:x+a*w/2,y:y+b*d/2}))
const town=(buildings,buildingInfo,landmarks=[])=>({radius:220,buildings,buildingInfo,landmarks,nodes:[],edges:[]})
function check(t){
  const saved=JSON.stringify(t),world=new District()
  buildings(world,t)
  let top=0
  for(const mesh of world.finish().children){
    const {index,attributes:{position,color}}=mesh.geometry
    assert.ok(index.array.every(i=>i<position.count))
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(color.array.every(Number.isFinite))
    if(mesh.userData.building)for(let i=0;i<position.count;i++)top=Math.max(top,position.getY(i))
  }
  assert.equal(JSON.stringify(t),saved)
  return top
}
test('an unnamed sanctuary reconstructs the upper dome and leaves its supporting drum intact',()=>{
  const drum={kind:'place_of_worship',group:0,base:18,height:37}
  const t=town([round(17),round(16),round(3,8)],[drum,{...drum,base:37,height:53},{...drum,base:53,height:61}])
  assert.equal(architecture(t,0).form,'flat')
  assert.equal(architecture(t,1).form,'dome')
  assert.equal(architecture(t,1).style,'church')
  assert.equal(check(t),61)
})
test('roof records override inferred shapes and retain the measured rise without changing elevations',()=>{
  const t=town([round(16),round(13),rect(0,33,18,29)],
    [{kind:'church',base:20,height:41,roofShape:'flat'},
    {base:50,height:71,roofShape:'dome',roofRise:11},
    {height:16,roofShape:'gabled',roofRise:5}])
  assert.equal(architecture(t,0).form,'flat')
  assert.equal(architecture(t,1).eave,60)
  assert.equal(architecture(t,2).eave,11)
  assert.equal(check(t),71)
})
test('plain cylinders, holes and measured terraces do not acquire inferred domes',()=>{
  const t=town([round(20),round(18),round(16),round(15)],
    [{kind:'office',base:18,height:48},{kind:'church',base:20,height:36,holes:[round(5)]},
    {kind:'church',height:43,survey:{height:43,steps:[[1,2,3,4,46]]}},{kind:'church',height:6}])
  for(let i=0;i<t.buildings.length;i++)assert.equal(architecture(t,i).form,'flat')
})
test('only a stack with dial panels gets an ornamental clock and the chamber remains at the measured height',()=>{
  function stack(extra){
    const t=town([rect(0,0,11,11),rect(0,0,12,12),rect(0,0,8,8),rect(0,0,4,4)],
      [{height:40},{base:40,height:51,kind:'attraction',landmark:0},
      {base:51,height:60},{base:60,height:68}],[{name:'Test Tower',x:0,y:0,kind:'attraction',building:1}])
    if(extra){
      t.buildings.push(rect(0,6,8,.4),rect(6,0,.4,8))
      t.buildingInfo.push({base:43,height:51},{base:43,height:51})
    }
    return t
  }
  assert.equal(landmarkShapes(stack(false)).get(1)?.clock,undefined)
  const t=stack(true)
  assert.equal(landmarkShapes(t).get(1).clock,true)
  assert.equal(landmarkShapes(t).get(4).dialPanel,true)
  assert.equal(check(t),68)
})
function hall(kind='theatre'){
  const moved=(r,x)=>round(r).map(p=>({...p,x:p.x+x}))
  return town([rect(0,0,67,80),rect(0,0,41,88),round(13),round(12),round(2.5,8),
    rect(0,-24,37,20),moved(7,28),moved(6,28)],[
    {height:18},{height:28},{base:26,height:35},{base:35,height:41},
    {base:40,height:45,material:'metal'},{base:26,height:49},{height:23},{base:23,height:28,imageColour:0x48998c}
  ].map(b=>({...b,group:0,kind})))
}
test('civic wings, drums, domes and raised ridges share a style without an address or a name',()=>{
  for(const [kind,a] of [['museum',.43],['theatre',1.2],['courthouse',0],['town_hall',2.5]]){
    const t=hall(kind)
    t.buildings=t.buildings.map(r=>r.reverse().map(({x,y})=>({
      x:x*Math.cos(a)-y*Math.sin(a)-51,y:y*Math.cos(a)+x*Math.sin(a)+12
    })))
    const profiles=t.buildings.map((_,i)=>architecture(t,i))
    assert.deepEqual(profiles.map(p=>p.detail.hall),['wing','wing','drum','dome','lantern','ridge','pavilion','dome'])
    assert.deepEqual(profiles.map(p=>p.form),['flat','mansard','flat','dome','dome','gabled','flat','dome'])
    assert.equal(profiles[1].levels,2)
    assert.equal(profiles[3].roof,profiles[7].roof)
    assert.ok(profiles.every((p,i)=>p.top===t.buildingInfo[i].height&&p.eave>p.base&&p.eave<=p.top))
    assert.ok(Math.abs(check(t)-49)<.18)
  }
})
test('roof records, mixed uses and high-rise evidence override civic inferences',()=>{
  const t=hall()
  Object.assign(t.buildingInfo[1],{roofShape:'flat',levels:4})
  Object.assign(t.buildingInfo[3],{roofShape:'dome',roofMaterial:'copper',roofRise:4})
  Object.assign(t.buildingInfo[5],{roofShape:'gabled',roofRise:6})
  assert.equal(architecture(t,1).form,'flat')
  assert.equal(architecture(t,1).levels,4)
  assert.equal(architecture(t,3).eave,37)
  assert.notEqual(architecture(t,3).roof,architecture(t,7).roof)
  assert.equal(architecture(t,5).eave,43)
  for(const override of [{material:'glass'},{levels:26},{height:106}]){
    const modern=hall()
    Object.assign(modern.buildingInfo[0],override)
    assert.ok(![...landmarkShapes(modern).values()].some(d=>d.hall))
  }
  const cropped=hall()
  cropped.radius=44
  assert.ok(![...landmarkShapes(cropped).values()].some(d=>d.hall))
  assert.ok(![...landmarkShapes(hall('office')).values()].some(d=>d.hall))
})
test('a projecting symmetrical hall entrance needs matching returns and a suitable use',()=>{
  const shape=[[-36,-21],[36,-21],[36,-13],[45,-13],[45,13],[36,13],[36,21],[-36,21]].map(([x,y])=>({x,y}))
  const single=(ring,extra={})=>town([ring],[{height:34,kind:'library',...extra}])
  const t=single(shape)
  assert.equal(architecture(t,0).detail.hall,'wing')
  assert.equal(architecture(t,0).form,'hipped')
  assert.ok(Math.abs(check(t)-34)<.2)
  for(const extra of [{material:'glass'},{kind:'office'},{holes:[rect(0,0,10,10)]},{levels:5},{survey:{height:22}}])
    assert.equal(architecture(single(shape,extra),0).detail?.hall,undefined)
  assert.equal(architecture(single(shape,{roofShape:'flat'}),0).form,'flat')
  assert.equal(architecture(single(shape.with(5,{x:41,y:13})),0).detail?.hall,undefined)
  assert.equal(architecture(single(rect(0,0,90,42)),0).detail?.hall,undefined)
})
test('old maps with no survey or part metadata stay playable',()=>{
  const t=town([rect(0,0,8,12)],undefined)
  assert.equal(landmarkShapes(t).size,0)
  assert.ok(check(t)>0)
})

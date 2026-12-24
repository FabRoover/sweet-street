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
test('old maps with no survey or part metadata stay playable',()=>{
  const t=town([rect(0,0,8,12)],undefined)
  assert.equal(landmarkShapes(t).size,0)
  assert.ok(check(t)>0)
})

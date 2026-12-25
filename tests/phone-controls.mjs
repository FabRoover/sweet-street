import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {dragOrigin,dragDirection} from './touch-steering'
    export {assemble} from './assembly'
  `},bundle:true,format:'esm',write:false,platform:'node'
})
const {dragOrigin,dragDirection,assemble}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

test('a tap tolerates thumb wobble and a long swipe can reverse before crossing its origin',()=>{
  const thumb=dragOrigin(50,200,2)
  assert.equal(dragDirection(thumb,56,205),false)
  assert.equal(dragDirection(thumb,205,200),true)
  assert.equal(thumb.dx,26)
  thumb.dragged=true
  assert.ok(dragDirection(thumb,165,200))
  assert.ok(thumb.dx<0)
  assert.equal(thumb.id,2)
})

const box=(w,h,x=0)=>[{x:x-w,y:-h},{x:x+w,y:-h},{x:x+w,y:h},{x:x-w,y:h}]
const church=()=>({
  buildings:[box(32,14),box(6,6),box(2,2)],
  buildingInfo:[{kind:'place_of_worship',height:79},{height:53,roofShape:'pyramidal',roofRise:13},
    {height:79,roofShape:'pyramidal',roofRise:20}],radius:350
})

test('a mapped church summit belongs to the steeple when nested roofs confirm it',()=>{
  const map=church(),result=assemble(map).buildingInfo
  assert.equal(map.buildingInfo[0].height,79)
  assert.ok(result[0].height<40)
  assert.equal(result[0].roofShape,'gabled')
  assert.equal(result[1].height,53)
  assert.equal(result[2].height,79)
  assert.deepEqual(result.map(b=>b.group),[0,0,0])
})
test('a detached pinnacle, explicit roof or survey never lowers the building',()=>{
  for(const change of [m=>m.buildings[2]=box(2,2,19),m=>m.buildingInfo[0].roofShape='flat',
    m=>m.buildingInfo[0].survey={height:79},m=>m.buildingInfo[0].kind='office']){
    const map=church();change(map)
    assert.equal(assemble(map).buildingInfo[0].height,79)
  }
})

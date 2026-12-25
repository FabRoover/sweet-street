import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {edgeFragments} from './edge-fragments'
    export {joinLandmarkParts} from './join-landmarks'
  `},platform:'node',format:'esm',bundle:true,write:false
})
const {edgeFragments,joinLandmarkParts}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

const shape=points=>points.map(([x,y])=>({x,y}))
const wedge=shape([[-220,84.3],[-218.8,85.5],[-217.7,90.3],[-218.3,93],[-220,95.3]])
const triangle=shape([[170.5,-216.8],[165,-220],[172.2,-220]])
const corner=shape([[211.2,220],[220,210.8],[220,220]])
const town=()=>({
  radius:220,buildings:[wedge,triangle,corner,shape([[0,0],[6,0],[6,6],[0,6]])],
  buildingInfo:[{height:356},{height:69},{height:180},{height:180,name:'Tower'}],
  landmarks:[{x:2,y:3,name:'Tower',building:3,kind:'tower'}],
  nodes:[{x:10,y:0},{x:10,y:30}],edges:[{a:0,b:1,name:'Cross Street'}]
})

test('tapered tower scraps cut by the outer border are omitted only from the display',()=>{
  const saved=town(),unchanged=structuredClone(saved)
  const view=joinLandmarkParts(saved)
  assert.deepEqual(edgeFragments(saved),[0,1,2])
  assert.deepEqual(edgeFragments(view),[])
  assert.deepEqual(view.buildings.slice(0,3),[[],[],[]])
  assert.deepEqual(saved,unchanged)
  assert.equal(view.buildings[3],saved.buildings[3])
  assert.equal(view.buildingInfo[3],saved.buildingInfo[3])
  for(const key of ['edges','nodes','landmarks'])assert.equal(view[key],saved[key])
  assert.equal(joinLandmarkParts(view),view)
})

test('an aspect ratio alone never removes a slender building',()=>{
  const map=town()
  map.buildings[0]=wedge.map(p=>({...p,x:p.x+.1}))
  map.buildings[1]=shape([[165,-220],[167,-220],[167,-212],[165,-212]])
  map.buildings[2]=shape([[218,217],[220,217],[220,220],[218,220]])
  assert.equal(joinLandmarkParts(map),map)
  map.buildings[0]=wedge
  map.buildingInfo[0].height=30
  assert.deepEqual(edgeFragments(map),[])
})

test('landmark references, grouped parts, towers and surveyed roofs stay intact at the cut',()=>{
  for(const fields of [{kind:'tower'},{name:'Named'},{roofShape:'pyramidal'},{landmark:0},
      {group:0},{levels:12},{base:10},{survey:{height:355}}]){
    const map=town()
    Object.assign(map.buildingInfo[0],fields)
    assert.equal(joinLandmarkParts(map).buildings[0],wedge)
  }
  const map=town()
  map.buildingInfo[3].group=0
  map.landmarks.push({building:1,x:0,y:0},{x:218,y:218})
  assert.equal(joinLandmarkParts(map),map)
})

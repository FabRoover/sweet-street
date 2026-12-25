import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PbfWriter} from 'pbf'
import {checkSeams} from './audit/seams.mjs'

const {outputFiles}=await build({
  stdin:{contents:`
    export {joinLandmarkParts} from './src/join-landmarks'
    export {streetLayout} from './src/streets'
    export {measure} from './shared/outlines'
  `,resolveDir:fileURLToPath(new URL('../',import.meta.url)),loader:'ts'},
  bundle:true,platform:'node',format:'esm',write:false
})
const {joinLandmarkParts,streetLayout,measure}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

// A sloping row cut exactly at a vector tile edge. The right tile covers a
// larger share of this roof. A nearby street sets one end of the house back.
function house(horizontal=false){
  const grid=horizontal?{x:400.5,y:303,width:1500}:{x:400,y:303.5,width:1500}
  const point=([x,y])=>horizontal?{x:-y,y:x}:{x,y}
  const buildings=[
    [[-8,-4],[0,0],[0,10],[-8,6]],
    [[0,0],[16,8],[16,18],[0,10]]
  ].map(r=>r.map(point))
  const buildingInfo=[{height:8,imageColour:0x864232},{height:8,imageColour:0x9c5d53}]
  return {grid,buildings,buildingInfo,radius:220,nodes:[point([-10,-13]),point([-10,9])],edges:[{a:0,b:1}]}
}

for(const horizontal of [false,true]){
  test('restore a house split on a '+(horizontal?'horizontal':'vertical')+' tile boundary before street setbacks',()=>{
    const town=house(horizontal),copy=structuredClone(town)
    const view=joinLandmarkParts(town)
    assert.deepEqual(town,copy)
    assert.equal(joinLandmarkParts(view),view)
    assert.equal(view.nodes,town.nodes)
    assert.equal(view.edges,town.edges)
    assert.equal(view.grid,town.grid)
    assert.equal(view.buildings[0].length,4)
    assert.equal(view.buildings[1].length,0)
    assert.equal(view.buildingInfo[0].imageColour,0x9c5d53)
    assert.equal(measure(view.buildings[0]).area,240)
    assert.equal(streetLayout(view).buildings.filter(r=>r.length).length,1)
  })
}

test('retain real bends due to tile rounding and the combined footprint area',()=>{
  const town=house()
  town.buildings[1][1].y+=.1
  const view=joinLandmarkParts(town)
  assert.equal(view.buildings[0].length,5)
  assert.equal(measure(view.buildings[0]).area,town.buildings.reduce((sum,r)=>sum+measure(r).area,0))
})

test('skip ambiguous houses, unrelated neighbours and measured roofs',()=>{
  for(const edit of [
    t=>delete t.grid,
    t=>t.grid.x+=.05,
    t=>t.grid.y=303,
    t=>t.buildings[0][0].y+=4,
    t=>{for(const ring of t.buildings)for(const p of ring)p.y-=p.x/2},
    t=>t.buildings[1][0].y+=.1,
    t=>t.buildings[1]=t.buildings[0],
    t=>{t.buildings.push(t.buildings[1]);t.buildingInfo.push(t.buildingInfo[1])},
    t=>t.buildingInfo[1].height=9,
    t=>t.buildingInfo[1].roofShape='gabled',
    t=>t.buildingInfo[1].kind='garage',
    t=>t.buildingInfo[1].group=1,
    t=>t.buildingInfo[1].base=3,
    t=>t.buildingInfo[1].holes=[t.buildings[0]],
    t=>t.buildingInfo[1].survey={height:8},
    t=>t.buildingInfo[1].name='Town hall',
    t=>t.landmarks=[{name:'Library',kind:'library',building:0}]
  ]){
    const town=house()
    edit(town)
    assert.equal(joinLandmarkParts(town),town,String(edit))
  }
})

// The same footprint appears in both tiles' buffers. The control case is a
// party wall exactly on the edge where the second footprint stops at x=0.
function tile(right,partyWall=false){
  const writer=new PbfWriter()
  writer.writeMessage(3,(_,layer)=>{
    layer.writeVarintField(15,2)
    layer.writeStringField(1,'building')
    layer.writeVarintField(5,1500)
    layer.writeMessage(2,(_,feature)=>{
      feature.writeVarintField(3,3)
      feature.writePackedVarint(4,partyWall
        ?[9,0,1500,26,32,16,0,20,31,15,15]
        :[9,right?15:2984,1492,26,48,24,0,20,47,23,15])
    },null)
  },null)
  return writer.finish()
}

test('source check requires the original footprint to cross the cut in both tiles',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'sweet-street-seams-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const town=house(),right=join(dir,'400-303.pbf')
  assert.deepEqual(await checkSeams({...town,grid:undefined},dir),{checked:0,confirmed:0})
  await writeFile(join(dir,'399-303.pbf'),tile(false))
  assert.deepEqual(await checkSeams(town,dir),{checked:1,confirmed:0})
  await writeFile(right,tile(true,true))
  assert.deepEqual(await checkSeams(town,dir),{checked:1,confirmed:0})
  await writeFile(right,tile(true))
  assert.deepEqual(await checkSeams(town,dir),{checked:1,confirmed:1})
})

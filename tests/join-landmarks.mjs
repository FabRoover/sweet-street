import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/join-landmarks.ts',import.meta.url))],
  bundle:true,platform:'node',format:'esm',write:false
})
const {joinLandmarkParts}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

// Two halves of a complex, an elevated octagonal roof and a separate turret.
// The 20 cm difference in the ground-floor endpoints simulates tile rounding.
function fixture(vertical=false){
  const grid=vertical?{x:603,y:300.5,width:1500}:{x:300.5,y:603,width:1500}
  const point=([x,y])=>vertical?{x:-y,y:x}:{x,y}
  const buildings=[
    [[-30,-20],[30,-20],[30,0],[-30,0]],
    [[-6,-15],[6,-15],[15,-6],[15,0],[-15,0],[-15,-6]],
    [[22,-17],[26,-17],[26,-12],[22,-12]],
    [[-30,0],[30.2,0],[30.2,20],[-30,20]],
    [[-15,0],[15,0],[15,6],[6,15],[-6,15],[-15,6]],
    [[32,-20],[40,-20],[40,0],[32,0]]
  ].map(r=>r.map(point))
  const member={group:3,landmark:0,name:'Basilica',kind:'place_of_worship'}
  const buildingInfo=[
    {group:0,height:36},{group:0,base:36,height:54},{group:0,height:42},
    {...member,height:36},{...member,base:36,height:54},{height:36}
  ]
  const landmarks=[{name:'Basilica',kind:'place_of_worship',building:3,...point([0,7])}]
  return {grid,buildings,buildingInfo,landmarks,radius:220,nodes:[point([10,5])],edges:[]}
}

for(const vertical of [true,false]){
  test('join a multipart landmark across a '+(vertical?'vertical':'horizontal')+' vector seam without touching the saved map',()=>{
    const town=fixture(vertical),before=structuredClone(town)
    const view=joinLandmarkParts(town)
    assert.notEqual(view,town)
    assert.deepEqual(town,before)
    assert.equal(joinLandmarkParts(town),view)
    assert.equal(joinLandmarkParts(view),view)
    assert.equal(view.nodes,town.nodes)
    assert.equal(view.edges,town.edges)
    assert.equal(view.buildings[5],town.buildings[5])
    assert.equal(view.buildingInfo[5],town.buildingInfo[5])
    assert.equal(view.landmarks[0].building,3)
    assert.equal(view.buildingInfo[2].group,3)
    assert.equal(view.buildingInfo[2].name,'Basilica')
    assert.equal(view.buildingInfo[2].height,42)
    assert.equal(view.buildings[0].length,0)
    assert.equal(view.buildings[1].length,0)
    assert.deepEqual(view.buildingInfo[0],{})
    const dome=view.buildings[4]
    assert.equal(dome.length,8)
    assert.equal(view.buildings[3].length,4)
    const across=dome.map(p=>vertical?p.x:p.y)
    assert.equal(Math.min(...across),-15)
    assert.equal(Math.max(...across),15)
    assert.ok(!across.some((v,i)=>v===0&&across[(i+1)%across.length]===0),'no artificial wall across the roof')
  })
}

test('only unambiguous multilevel matches on actual tile boundaries can inherit a landmark',()=>{
  for(const change of [
    t=>delete t.grid,
    t=>t.grid.y+=.045,
    t=>t.landmarks[0].kind='hotel',
    t=>t.landmarks.push({name:'Neighbour',building:0,kind:'museum'}),
    t=>t.buildingInfo[2].name='Other tower',
    t=>t.buildingInfo[1].base=35,
    t=>t.buildingInfo[1].colour=0xf66a23,
    t=>t.buildingInfo[1].holes=[t.buildings[2]],
    t=>t.buildingInfo[1].survey={height:54},
    t=>t.buildings[1][3].x+=.7,
    t=>t.buildings[1]=t.buildings[4],
    t=>{t.buildingInfo.push({...t.buildingInfo[1]});t.buildings.push(t.buildings[1])},
    t=>{t.buildingInfo.push({group:6,height:36});t.buildings.push(t.buildings[0])},
  ]){
    const town=fixture()
    change(town)
    assert.equal(joinLandmarkParts(town),town,String(change))
  }
})

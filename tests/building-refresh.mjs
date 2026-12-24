import test from 'node:test'
import assert from 'node:assert/strict'
import {updateBuildings} from '../build/server/building-refresh.js'

const box=(x,size=14)=>[{x,y:0},{x:x+size,y:0},{x:x+size,y:9},{x,y:9}]
function town(){
  return {
    grid:{x:2300.25,y:4040.625,width:1600},radius:220,
    nodes:[{x:0,y:20},{x:70,y:20}],edges:[{a:0,b:1,name:'Main Street'}],
    water:[],parks:[],attribution:'street credits',via:'geoapify',
    buildings:[box(0),box(21),box(0)],
    buildingInfo:[
      {height:22,kind:'church',group:0,landmark:0,colour:0xabcdef},
      {height:8,material:'brick',roofMaterial:'tile',survey:{height:10,form:'hipped',rise:3}},
      {height:36,base:22,group:0,landmark:0,roofShape:'dome',roofRise:11}
    ],
    landmarks:[{x:6,y:2,name:'Chapel',kind:'place_of_worship',building:0}],
    scenery:{sources:['ea','overture','canopy'],date:'2026-05-04',terrain:{size:2,heights:[0,0,0,1]},
      lawns:[],groves:[],trees:[{x:82,y:44,height:8}]}
  }
}

test('refresh keeps the exact race course, upgrades roofs and replaces all building references together',()=>{
  const saved=town(),fresh=town()
  fresh.nodes[1].x=100
  fresh.edges[0].name='Changed street name'
  fresh.scenery={sources:['bdtopo','dem'],date:'2026-08-21',trees:[],groves:[],lawns:[]}
  fresh.buildings=[box(0).reverse(),box(35),box(21),box(0)]
  fresh.buildingInfo=[
    {base:22,height:36,group:3,landmark:1,roofShape:'pyramidal',roofRise:9},
    {height:13,levels:4},
    {height:8,roofMaterial:'slate',survey:{height:9,form:'gabled',rise:2}},
    {height:22,kind:'church',group:3,landmark:1}
  ]
  fresh.landmarks=[{name:'New',kind:'museum',x:42,y:4,building:1},{...fresh.landmarks[0],building:3}]
  const originals=structuredClone([saved,fresh])
  const result=updateBuildings(saved,fresh)
  for(const prop of ['grid','radius','nodes','edges','water','parks','via'])assert.equal(result[prop],saved[prop])
  assert.deepEqual(result.landmarks,fresh.landmarks)
  assert.deepEqual(result.buildings,fresh.buildings)
  assert.deepEqual(result.buildingInfo[0],fresh.buildingInfo[0])
  assert.deepEqual(result.buildingInfo[1],fresh.buildingInfo[1])
  assert.deepEqual(result.buildingInfo[2],{...fresh.buildingInfo[2],material:'brick'})
  assert.deepEqual(result.buildingInfo[3],{...fresh.buildingInfo[3],colour:0xabcdef})
  assert.deepEqual(result.scenery,{...saved.scenery,sources:['ea','overture','canopy','bdtopo'],date:'2026-08-21'})
  assert.deepEqual([saved,fresh],originals)
})

test('an outage or partial survey retains saved roof fields by volume even with reordered corners',()=>{
  for(const partial of [false,true]){
    const saved=town(),fresh=town()
    fresh.scenery=partial?{...fresh.scenery,sources:['overture']}:undefined
    fresh.buildingInfo[1]={height:8}
    fresh.buildingInfo[2]={height:36,base:22,group:0,landmark:0}
    fresh.buildings[2].push(fresh.buildings[2].shift())
    fresh.buildings[1].reverse()
    fresh.buildingInfo[0].colour=0
    const result=updateBuildings(saved,fresh)
    assert.equal(result.buildingInfo[0].colour,0)
    assert.deepEqual(result.buildingInfo.slice(1),saved.buildingInfo.slice(1))
    assert.deepEqual(result.scenery,saved.scenery)
  }
})

test('a roof colour mask alone cannot replace decorative trees on pre-survey maps',()=>{
  const saved=town(),fresh=town()
  delete saved.scenery
  fresh.scenery.sources=['canopy','dem']
  assert.equal(updateBuildings(saved,fresh).scenery,undefined)
  fresh.scenery.sources.push('sentinel')
  const scenery=updateBuildings(saved,fresh).scenery
  assert.deepEqual(scenery.sources,['sentinel'])
  assert.equal(scenery.terrain,undefined)
  assert.deepEqual(scenery.trees,[])
})

test('incompatible or ambiguous volumes do not inherit roofs, survey axes or stale uses',()=>{
  for(const change of [
    t=>{t.buildings[1][0].x++},
    t=>{t.buildingInfo[1].holes=[box(23,6)]},
    t=>{t.buildingInfo[1].height++},
    t=>{t.buildingInfo[1].base=2},
    t=>{t.buildingInfo[1].kind='office'},
    t=>{t.buildingInfo[1].group=1},
    t=>{t.buildings.push(box(21));t.buildingInfo.push({height:8})}
  ]){
    const saved=town(),fresh=town()
    saved.buildingInfo[1].kind='museum'
    fresh.buildingInfo[1]={height:8}
    change(fresh)
    assert.deepEqual(updateBuildings(saved,fresh).buildingInfo[1],fresh.buildingInfo[1])
  }
  const saved=town(),fresh=town()
  fresh.buildingInfo[1]={height:8,roofShape:'flat'}
  const info=updateBuildings(saved,fresh).buildingInfo[1]
  assert.equal(info.roofShape,'flat')
  assert.equal(info.survey?.form,undefined)
})

test('a partial tile, absent labels, incompatible crop or broken layer leaves the saved map intact',()=>{
  for(const change of [
    t=>{t.grid.x+=.01},t=>{t.radius++},t=>{delete t.grid},t=>{t.landmarks=[]},
    t=>{t.buildingInfo.pop()},t=>{t.buildings[0]=[]},
    t=>{t.buildings.length=t.buildingInfo.length=1},
    t=>{t.buildings.length=t.buildingInfo.length=0}
  ]){
    const saved=town(),fresh=town()
    change(fresh)
    assert.equal(updateBuildings(saved,fresh),saved)
  }
})

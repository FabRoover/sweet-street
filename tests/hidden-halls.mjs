import assert from 'node:assert/strict'
import {test} from 'node:test'
import {extract} from '../build/server/map-data.js'

const ring=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h},{x,y}]
const shape=(id,properties,...rings)=>({
  type:3,id,properties,bbox:()=>[0,0,200,200],loadGeometry:()=>rings
})
const mark=(id=40,kind='theatre',x=70,y=70)=>({
  type:1,id,properties:{class:kind,name:'Hall '+id},loadGeometry:()=>[[{x,y}]]
})
const shell=(properties={},...rings)=>shape(40,{hide_3d:true,render_height:39,...properties},
  ...(rings.length?rings:[ring(30,30,80,90)]))
const street=(y,properties={})=>({type:2,properties:{class:'minor',...properties},
  bbox:()=>[0,y,180,y],loadGeometry:()=>[[{x:1,y},{x:180,y}]]})
const layer=items=>({length:items.length,extent:200,feature:i=>items[i]})
function read(buildings,marks=[mark()],roads=[]){
  const layers={building:layer(buildings),poi:layer(marks),transportation:layer(roads)}
  return extract([{tile:{layers},left:0,top:0,width:200}],190)
}

test('an unrepresented public hall keeps its measured footprint, height and tags beside exterior steps',()=>{
  const steps=shape(14,{render_height:5},ring(18,55,12.2,16),ring(90,119.9,10,8))
  const hall=shell({colour:'#fecc99',roof_shape:'hipped'})
  const roads=[street(10),street(135)]
  for(const kind of ['theatre','museum','place_of_worship','library']){
    const marks=[mark(40,kind)]
    const before=read([steps],marks,roads)
    const t=read([hall,steps],marks,roads)
    for(const k of ['edges','nodes','context'])assert.deepEqual(t[k],before[k])
    assert.deepEqual(t.buildings,[...before.buildings,ring(30,30,80,90).slice(0,-1)])
    assert.deepEqual(t.buildingInfo,[...before.buildingInfo,
      {height:39,colour:0xfecc99,roofShape:'hipped',kind,name:'Hall 40',landmark:0}])
    assert.equal(t.landmarks[0].building,2)
    assert.deepEqual(read([steps,hall],marks,roads),t)
  }
})

test('a real part, partial overlap, or occupied courtyard prevents a replacement slab',()=>{
  const part=shape(12,{render_height:15},ring(32,35,10,20))
  const t=read([shell(),part])
  assert.equal(t.buildings.length,1)
  assert.equal(t.buildingInfo[0].height,15)
  assert.equal(t.landmarks[0].building,0)
  assert.equal(t.landmarks[0].footprint.length,4)
  for(const neighbor of [
    shape(13,{},ring(9,60,30,12)),
    shape(13,{},ring(9,30,30,90)),
    shape(13,{},ring(5,95,165,4)),
    shape(13,{},ring(8,8,165,165),ring(18,18,140,140).toReversed())
  ])assert.deepEqual(read([shell(),neighbor]),read([neighbor]))
  assert.equal(read([shell({},ring(30,30,80,90),ring(38,41,15,30).toReversed())]).buildings.length,0)
})

test('ambiguous IDs, mismatched venues, cropped outlines and elevated structures stay hidden',()=>{
  for(const [buildings,marks] of [
    [[shell()],[mark(41)]],[[shell()],[mark(40,'theatre',10,10)]],[[shell()],[mark(40,'theatre',30,40)]],
    [[shell()],[mark(40,'viewpoint')]],[[shell()],[mark(40),mark(40,'museum')]],
    [[shell({},ring(30,30,80,90),ring(140,140,20,20))]],
    [[shell(),shape(13,{hide_3d:true},ring(40,40,55,55))]],
    [[shell({},ring(-1,30,110,90))]],[[shell({},ring(30,30,175,90))]],
    ...[{building:'bridge'},{brunnel:'bridge'},{building:'roof'},{render_min_height:4},
      {layer:1},{render_height:5},{building:'garage'}].map(p=>[[shell(p)]])
  ])assert.equal(read(buildings,marks).buildings.length,0)
})

test('recovery respects street widths, playable bridges and background roads',()=>{
  for(const road of [street(52),street(28),street(80,{brunnel:'bridge'}),street(98,{access:'private'})]){
    const t=read([shell()],[mark()],[road])
    assert.ok(t.edges.length+t.context.length)
    assert.equal(t.buildings.length,0)
  }
})

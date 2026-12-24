import test from 'node:test'
import assert from 'node:assert/strict'
import { relief } from '../build/server/roof-relief.js'

const rectangle=(w,d)=>[[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y])=>({x:x/2,y:y/2}))
function measure(heights,info={},ring=rectangle(24,12)) {
  const town={buildings:[ring],buildingInfo:[info],radius:220}
  relief(town,heights)
  return info.survey
}

test('measured gable tracks the ridge of a rotated house, with sparse outliers',()=>{
  const ring=rectangle(24,12).map(({x,y})=>({x:.8*x-.6*y,y:.6*x+.8*y}))
  const roof=(x,y)=>x<-9?35:14-Math.abs(.8*y-.6*x)/2
  for(const contour of [ring,ring.toReversed()]){
    const survey=measure(roof,{},contour)
    assert.equal(survey.form,'gabled')
    assert.ok(Math.abs(survey.height-14)<=.1)
    assert.ok(Math.abs(survey.rise-3)<=.1)
    assert.ok(!survey.cross)
  }
})

test('measure ridge in either direction, and distinguish hipped ends',()=>{
  assert.deepEqual(measure(x=>16-Math.abs(x)/3),{height:16,rise:4,form:'gabled',cross:true})
  assert.deepEqual(measure((x,y)=>11+Math.min(12-Math.abs(x),6-Math.abs(y))*.5),
    {height:14,rise:3,form:'hipped'})
})

test('measured upper deck keeps the original height and colour fields',()=>{
  const info={height:5,roofColour:0x219b71}
  const survey=measure((x,y)=>x>0&&x<6&&y>-4&&y<0?16:12,info)
  assert.equal(info.height,5)
  assert.equal(info.roofColour,0x219b71)
  assert.equal(survey.height,12)
  const [[u,v,w,d,h]]=survey.steps
  assert.equal(survey.steps.length,1)
  assert.deepEqual([u,v,h],[3,-2,16])
  assert.ok(w>5.5&&w<=6&&d>3.5&&d<=4)
})

test('isolated peaks, courtyards and roof shape constraints do not produce boxes',()=>{
  assert.deepEqual(measure((x,y)=>Math.abs(x)<1&&Math.abs(y)<1?19:12),{height:12})
  assert.deepEqual(measure((x,y)=>Math.abs(x)<4&&Math.abs(y)<3?19:12,
    {holes:[rectangle(8,6)]}),{height:12})
  const mapped=measure((x,y)=>14-Math.abs(y)/2,{roofShape:'barrel'})
  assert.ok(mapped.height>12&&mapped.height<14)
  assert.ok(!mapped.form&&!mapped.steps)
})

test('retain custom landmarks, elevated and multipart structures, and avoid extrapolating across gaps',()=>{
  for(const info of [{group:0},{name:'Tour Eiffel',landmark:0},{base:6}])
    assert.equal(measure(()=>18,info),undefined)
  assert.deepEqual(measure(()=>18,{name:'Hotel',landmark:0}),{height:18})
  for(const value of [undefined,NaN,Infinity,0,-1])assert.equal(measure(()=>value),undefined)
  assert.equal(measure(x=>x>5?12:undefined),undefined)
  const cropped=rectangle(24,12).map(p=>({...p,x:p.x+208}))
  const result=measure((x,y)=>14-Math.abs(y)/2,{},cropped)
  assert.ok(result.height>12&&!result.form&&!result.steps)
})

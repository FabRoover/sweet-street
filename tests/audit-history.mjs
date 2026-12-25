import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,rotations} from './audit/sample.mjs'
import {compare,summarise,difference} from './audit/compare.mjs'
test('each global review contains 300 distinct pins, 180 repeat references and 120 new towns',()=>{
  const start=sample(0),visited=new Set()
  assert.equal(rotations,16)
  for(let i=0;i<rotations;i++){
    const rows=sample(i)
    assert.deepEqual(rows.slice(0,180),start.slice(0,180))
    assert.equal(rows.length,300)
    assert.ok(new Set(rows.map(r=>r.country)).size>=120)
    for(const r of rows.slice(120+60)){
      assert.equal(visited.has(r.id),false)
      visited.add(r.id)
    }
    assert.equal(new Set(rows.map(r=>r.id)).size,300)
    assert.equal(new Set(rows.map(r=>[r.lat,r.lon].join())).size,300)
  }
  assert.deepEqual(sample(rotations),start)
  assert.throws(()=>sample(-1))
})

const base={lat:42,lon:-21,country:'Test',sources:['dem'],metrics:{buildings:145,roadMetres:1049},findings:[],thumb:Buffer.alloc(768,135).toString('base64')}
test('large changes trigger review on comparable views and stay distinct from coverage gaps',()=>{
  const changed={...base,thumb:Buffer.alloc(768,91).toString('base64'),metrics:{buildings:25,roadMetres:940},findings:[]}
  compare(changed,base)
  assert.deepEqual(changed.findings.map(f=>f.code),['visual-change','lost-buildings'])
  assert.equal(difference(base.thumb,base.thumb),0)
  const missing={...base,thumb:null,findings:[{level:'unavailable',code:'few-streets'}]}
  const s=summarise([base,missing,changed])
  assert.deepEqual([s.compared,s.rendered,s.review,s.unavailable,s.errors],[1,2,1,1,0])
})
test('missing surveys and changed coordinates do not trigger false visual regressions',()=>{
  const next={...base,thumb:Buffer.alloc(768,0).toString('base64'),findings:[]}
  compare(next,{...base,lon:0})
  assert.equal(next.change,undefined)
  compare(next,{...base,sources:[]})
  assert.equal(next.layersChanged,true)
  assert.equal(next.findings.length,0)
})

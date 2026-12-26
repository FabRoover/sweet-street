import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {transform} from 'esbuild'

const src=readFileSync(new URL('../src/destinations.ts',import.meta.url),'utf8')
const {code}=await transform(src,{loader:'ts',format:'esm'})
const {destinations,quickPicks,regions}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const places=destinations.flatMap(group=>group.places)

test('every suggested course has a distinct button, pin and local game view',()=>{
  const ids=[...places.map(p=>p.id),...Object.values(quickPicks)]
  assert.equal(new Set(ids).size,ids.length)
  assert.equal(new Set(places.map(p=>String(p.point))).size,places.length)
  assert.deepEqual(places.filter(p=>!p.point).map(p=>p.id),['london'])
  for(const {id,point,frame} of places){
    if(point)assert.ok(Math.abs(point[0])<85&&Math.abs(point[1])<=180,id)
    assert.ok(frame.length===3&&frame.every(Number.isFinite)&&frame[2]>0,id)
    const image=readFileSync(new URL('../public/places/'+id+'.webp',import.meta.url))
    assert.equal(image.toString('ascii',8,12),'WEBP',id)
  }
})

test('home shortcuts resolve to a full row of featured maps including bundled London',()=>{
  assert.equal(quickPicks.london,'demo')
  assert.equal(Object.keys(quickPicks).length,3)
  for(const id of Object.keys(quickPicks))assert.ok(places.some(p=>p.id===id),id)
})

test('each featured map belongs to one region and every region has a choice of maps',()=>{
  assert.equal(new Set(regions).size,regions.length)
  for(const p of places){
    assert.ok(p.country?.trim(),p.city)
    assert.ok(regions.includes(p.region),p.city)
  }
  for(const name of regions)assert.ok(places.filter(p=>p.region===name).length>=3,name)
})

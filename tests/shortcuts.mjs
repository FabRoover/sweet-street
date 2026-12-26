import test from 'node:test'
import assert from 'node:assert/strict'
import {withShortcuts} from '../build/shared/shortcuts.js'
import {distance,Roads} from '../build/shared/roads.js'
import {relief} from '../build/shared/relief.js'

const pt=(x,y)=>({x,y})
const box=(left,top,right,bottom)=>[pt(left,top),pt(right,top),pt(right,bottom),pt(left,bottom)]
const block=(half=40,gap=7)=>({
  radius:75,water:[],parks:[],buildings:[],attribution:'Fixture',
  nodes:[pt(-half,0),pt(half,0),pt(-half,gap),pt(half,gap)],
  edges:[{a:0,b:1,kind:'road',width:5},{a:3,b:2,kind:'road',width:5},{a:0,b:2,kind:'path',width:2.4}]
})
const links=t=>t.edges.filter(e=>e.shortcut)
const length=t=>t.edges.reduce((n,e)=>n+(e.shortcut?0:distance(t.nodes[e.a],t.nodes[e.b])),0)

test('a clear gap between opposite ways becomes one two-way shortcut and keeps original distances',()=>{
  const raw=block(),before=structuredClone(raw),town=withShortcuts(raw)
  assert.equal(links(town).length,1)
  assert.deepEqual(raw,before)
  assert.equal(withShortcuts(raw),town)
  assert.equal(withShortcuts(town),town)
  assert.deepEqual(withShortcuts(structuredClone(town)),town)
  assert.equal(town.radius,raw.radius)
  assert.equal(length(town),length(raw))
  assert.deepEqual(town.nodes.slice(0,raw.nodes.length),raw.nodes)
  const old=new Roads(raw),now=new Roads(town)
  for(const roads of [old,now])for(const [y,z] of [[0,7],[7,0]]){
    const p=roads.nearest(pt(-5,y)),q=roads.nearest(pt(5,z))
    assert.equal(roads.within(p,q,17.001),roads===now)
  }
})

test('a partly obstructed, slightly angled pair can still use a different clear spot',()=>{
  const raw=block()
  raw.nodes[3].y=10
  raw.buildings=[box(-9,1,9,6)]
  const t=withShortcuts(raw)
  assert.equal(links(t).length,1)
  const {a,b}=links(t)[0]
  assert.ok(Math.min(t.nodes[a].x,t.nodes[b].x)>11)
  assert.ok(Math.abs(length(raw)-length(t))<1e-6)
})

test('a nearby crossing made from multiple segments already serves both streets',()=>{
  const raw=block(28)
  raw.nodes.push(pt(-28,3.5),pt(28,3.5))
  raw.edges.splice(2,1,{a:0,b:4},{a:4,b:2},{a:1,b:5},{a:5,b:3})
  assert.equal(withShortcuts(raw),raw)
})

test('shortcuts avoid buildings, water, bridges, steps, crowded lanes and excessive gaps',()=>{
  const barrier=box(-38,3,38,4)
  for(const [reason,t] of [
    ['wall',{...block(),buildings:[barrier]}],
    ['canal',{...block(),water:[barrier]}],
    ['narrow',block(40,2)],
    ['distant',block(40,18)],
    ['short',block(8)]
  ])assert.equal(withShortcuts(t),t,reason)
  for(const patch of [{bridge:true},{surface:'steps'},{surface:'crossing'},{width:1.9}]){
    const t=block()
    Object.assign(t.edges[0],patch)
    assert.equal(withShortcuts(t),t,JSON.stringify(patch))
  }
  // A third street occupies the gap. Neither neighbouring gap is wide enough.
  const t=block(40,6)
  t.nodes.push(pt(-40,3),pt(40,3));t.edges.push({a:4,b:5,kind:'road',width:4})
  assert.equal(withShortcuts(t),t)
})

test('an island inside a water polygon stays dry and cliffs still block new links',()=>{
  const island={...block(),water:[box(-70,-70,70,70)],waterHoles:{0:[box(-60,-30,60,30)]}}
  assert.equal(links(withShortcuts(island)).length,1)
  const size=33
  for(const k of [.07,.35]){
    const heights=Array.from({length:size*size},(_,i)=>k*(Math.floor(i/size)-16)*150/32)
    const t={...block(),scenery:{terrain:{size,heights}}}
    const slope=(relief(t).height(0,7)-relief(t).height(0,0))/7
    assert.ok(Math.abs(slope-k)<.001)
    assert.equal(links(withShortcuts(t)).length,k<.2?1:0)
  }
})

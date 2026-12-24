import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deadEnds} from '../build/shared/dead-ends.js'
import {example} from '../build/server/maps.js'
import {Roads,distance} from '../build/shared/roads.js'

const board=(points,edges)=>({nodes:points.map(([x,y])=>({x,y})),edges:edges.map(([a,b])=>({a,b}))})
const loop=[[0,0],[25,0],[25,20],[0,20]]
const links=[[0,1],[1,2],[2,3],[3,0]]
test('bends are not intersections and a through street between loops needs no sign',()=>{
  assert.deepEqual(deadEnds(board(loop,links)),[])
  assert.deepEqual(deadEnds(board(loop,links.slice(0,3))),[])
  const town=board([...loop,[40,0],[60,0],[55,20]],[...links,[1,4],[4,5],[5,6],[6,4]])
  assert.deepEqual(deadEnds(town),[])
})
test('sign points into a dead end from its last choice of turns, following even short bends',()=>{
  const town=board([...loop,[25,-2],[90,-2],[90,-80]],[...links,[4,1],[4,5],[6,5]])
  const signs=deadEnds(town)
  assert.equal(signs.length,1)
  const [s]=signs
  assert.equal(s.from,1)
  assert.equal(s.to,4)
  assert.deepEqual(s.point,{x:33,y:-2})
  assert.deepEqual(s.direction,{x:1,y:0})
})
test('a branching cul-de-sac gets a warning at the main entrance and each terminal branch',()=>{
  const town=board([...loop,[-32,0],[-36,0],[-32,48]],[...links,[0,4],[4,5],[4,6]])
  const signs=deadEnds(town)
  assert.deepEqual(signs.map(s=>[s.from,s.to]),[[0,4],[4,5],[4,6]])
  assert.ok(distance(town.nodes[4],signs[1].point)<2)
  assert.deepEqual(deadEnds(board(town.nodes.slice(4).map(p=>[p.x,p.y]).concat([[-12,0]]),[[0,1],[0,2],[0,3]])).map(s=>s.to),[1,2,3])
})
test('in Covent Garden each terminal street is marked from the junction, never the tip',async()=>{
  const town=await example()
  const {exits,nodes}=new Roads(town)
  const signs=deadEnds(town)
  const marked=new Set(signs.map(s=>s.from+'-'+s.to))
  assert.equal(marked.size,signs.length)
  assert.ok(marked.size>10)
  for(const s of signs){
    assert.ok(exits[s.from].length>=3)
    assert.ok(distance(s.point,nodes[s.from])<=10.0001)
  }
  for(const [tip,edges] of exits.entries())if(edges.length===1){
    let from=edges[0].to,to=tip
    while(exits[from].length===2){
      const next=exits[from].find(e=>e.to!==to).to
      to=from;from=next
    }
    assert.ok(marked.has(from+'-'+to))
  }
})

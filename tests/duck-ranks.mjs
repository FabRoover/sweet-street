import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import express from 'express'

// Never send a test run to an external leaderboard.
delete process.env.STREET_DB
delete process.env.STREET_PUBLISHABLE
delete process.env.RENDER
const {rankingRoutes}=await import('../build/server/rankings.js')

test('Duck Duck Dash scores use the exact recording and cannot leak into crown rankings',async t=>{
  const {recordedRace}=await import('../build/shared/record.js')
  const {example}=await import('../build/server/maps.js')
  const app=express()
  app.use(express.json())
  rankingRoutes(app)
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  const {match,step}=recordedRace(await example(),0,701,'ducks')
  const {x,y}=match.frame().flock.pools[0],move={type:'go',x,y}
  match.setSpeed(.8)
  match.input(0,move)
  let ticks=0
  while(!match.done){step();ticks++}
  const points=match.frame().players[0].score
  assert.ok(points>0)
  const payload={game:'ducks',example:true,points,name:'Mint',
    recording:{game:'ducks',seat:0,seed:701,paces:[[0,.8]],ticks,moves:[[0,move]]}}
  const send=extra=>fetch(base+'score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,...extra})})
  assert.equal((await send({points:points*100})).status,400)
  assert.equal((await send({game:'classic'})).status,400)
  const reply=await send({})
  assert.equal(reply.status,200)
  assert.deepEqual((await reply.json()).entries,[{name:'Mint',points,mode:1}])
  for(const game of ['classic','chaos']){
    const board=await fetch(base+'ranks?mode=1&game='+game)
    assert.deepEqual((await board.json()).entries,[])
  }
})

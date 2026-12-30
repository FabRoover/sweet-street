import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import express from 'express'

// Never send a test run to an external leaderboard.
delete process.env.STREET_DB
delete process.env.STREET_PUBLISHABLE
delete process.env.RENDER
const {rankingRoutes,finishTicket,readTicket}=await import('../build/server/rankings.js')

test('retired scores and tickets cannot be listed or submitted as Chaos',async t=>{
  const {recordedRace}=await import('../build/shared/record.js')
  const {example}=await import('../build/server/maps.js')
  const app=express()
  app.use(express.json())
  rankingRoutes(app)
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  const {match,step}=recordedRace(await example(),0,701,'chaos')
  const {x,y}=match.frame().crown,move={type:'go',x,y}
  match.setSpeed(.8)
  match.input(0,move)
  let ticks=0
  while(!match.done){step();ticks++}
  const points=Math.round(match.frame().players[0].score*100)
  assert.ok(points>0)
  const payload={game:'chaos',example:true,points,name:'Mint',
    recording:{game:'chaos',seat:0,seed:701,paces:[[0,.8]],ticks,moves:[[0,move]]}}
  const send=extra=>fetch(base+'score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,...extra})})
  for(const game of ['ducks','classic']){
    const ticket=finishTicket(points,2,game)
    assert.equal(readTicket(ticket),undefined)
    assert.equal((await fetch(base+'ranks?mode=1&game='+game)).status,400)
    assert.equal((await send({game})).status,400)
    assert.equal((await send({recording:{...payload.recording,game}})).status,400)
    assert.equal((await send({ticket,game,recording:undefined})).status,400)
    assert.equal((await send({ticket,recording:undefined})).status,400)
  }
  assert.equal((await send({recording:{...payload.recording,game:undefined}})).status,400)
  assert.equal((await send({points:points+1})).status,400)
  assert.deepEqual((await (await fetch(base+'ranks?mode=1')).json()).entries,[])
  const reply=await send({})
  assert.equal(reply.status,200)
  assert.deepEqual((await reply.json()).entries,[{name:'Mint',points,mode:1}])
  const board=await fetch(base+'ranks?mode=1')
  assert.deepEqual((await board.json()).entries,[{name:'Mint',points,mode:1}])
})

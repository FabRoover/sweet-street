import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import express from 'express'
import {example} from '../build/server/maps.js'
import {recordedRace,validRun} from '../build/shared/record.js'
import {compareRanks,survivalTime,boardPoints} from '../build/shared/scores.js'

delete process.env.STREET_DB
delete process.env.STREET_PUBLISHABLE
delete process.env.RENDER
const {finishTicket,readTicket,rankingRoutes}=await import('../build/server/rankings.js')
const game='apocalypse'

async function start(t){
  const app=express()
  app.use(express.json({limit:'4mb'}))
  rankingRoutes(app)
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  async function submit(body,status=200){
    const response=await fetch(base+'score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,status)
    return response.json()
  }
  async function read(mode,archive=false){
    const response=await fetch(base+'ranks?game=apocalypse&mode='+mode+(archive?'':'&endless=1'))
    assert.equal(response.status,200)
    return (await response.json()).entries
  }
  return {submit,read}
}

test('survival ranks by exact time, then total smashes, with an independent four-wave archive',async t=>{
  const {submit,read}=await start(t)
  const names=['Candy','Cleo']
  function team(points,time){
    const id=randomUUID()
    const result=time?{time,team:{wave:5}}:undefined
    return names.map((name,i)=>({name,game,points,ticket:finishTicket(points,2,game,i,id,name,result)}))
  }
  const old=team(40)
  for(const player of old)await submit(player)
  const first=team(20,123.025)
  assert.deepEqual(readTicket(first[0].ticket).survival,{millis:123025,wave:5})
  assert.equal(readTicket(first[0].ticket.replace('.123025.','.923025.')),undefined)
  assert.equal((await submit(first[0])).pending,true)
  assert.deepEqual(await read(2),[])
  for(const player of [first[1],...team(22,123.025),...team(1,123.05)])await submit({...player,millis:987650,wave:99})
  const rows=await read(2)
  assert.deepEqual(rows.map(r=>[r.millis,r.wave,r.points]),[[123050,5,1],[123025,5,22],[123025,5,20]])
  assert.ok(rows.every(r=>r.mode===2))
  for(const row of rows)assert.deepEqual(row.names,names)
  assert.equal(compareRanks(rows[0],{...rows[0],name:'New'}),0)
  assert.equal(survivalTime(rows[0].millis),'2:03.050')
  assert.equal(survivalTime(rows[1].millis),'2:03.025')
  assert.deepEqual((await read(2,true)).map(r=>r.points),[40])
  assert.deepEqual(await read(3),[])
})

test('solo survival derives time, wave and three runners’ smashes with one human opt-in',async t=>{
  const {submit,read}=await start(t)
  const recording={game,seat:0,seed:2,ticks:0,moves:[],paces:[[0,1.5]]}
  const {match,step}=recordedRace(await example(),0,2,game)
  match.setSpeed(1.5)
  while(!match.done&&recording.ticks<72000){step();recording.ticks++}
  assert.ok(match.done)
  const f=match.frame(),points=boardPoints(f,0)
  assert.equal(f.players.length,3)
  assert.ok(f.players.slice(1).every(p=>p.smashes>0))
  assert.equal(points,f.players.reduce((sum,p)=>sum+p.smashes,0))
  const body={game,name:'Rocket',example:true,recording,points,wave:99,millis:999999}
  await submit({...body,recording:{...recording,ticks:undefined}},400)
  await submit({...body,recording:{...recording,ticks:recording.ticks+1}},400)
  const {entries}=await submit(body)
  assert.deepEqual(entries,[{mode:1,names:['Rocket','2 CPUs'],name:'Rocket & 2 CPUs',points,wave:f.team.wave,millis:Math.round(f.time*1000)}])
  assert.deepEqual(await read(1),entries)
  assert.deepEqual(await read(1,true),[])
  assert.ok(validRun({...recording,ticks:120000,moves:[[99999,{type:'dash'}]]}))
  assert.ok(!validRun({...recording,ticks:200000}))
})

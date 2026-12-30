import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import express from 'express'

// Never send a test run to an external leaderboard.
delete process.env.STREET_DB
delete process.env.STREET_PUBLISHABLE
delete process.env.RENDER
const {finishTicket,readTicket,rankingRoutes}=await import('../build/server/rankings.js')

test('a multiplayer result carries the chosen nickname, while earlier clients can still post',()=>{
  const ticket=finishTicket(1100,4,'chaos',3,undefined,'  E\u0301toile  ')
  assert.equal(readTicket(ticket).nickname,'Étoile')
  assert.equal(readTicket(ticket.replace('Étoile','Other')),undefined)
  assert.equal(readTicket(finishTicket(1100,4,'chaos',3)).nickname,undefined)
})

test('party submissions stay in their own board, one nickname per seat, one row per team',async t=>{
  const app=express()
  app.use(express.json())
  rankingRoutes(app)
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  async function send(body,status=200,path='score'){
    const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    assert.equal(response.status,status)
    return response.json()
  }
  async function ranks(game,mode=3){
    const r=await fetch(base+'ranks?mode='+mode+(game?'&game='+game:''))
    assert.equal(r.status,200)
    return (await r.json()).entries
  }
  assert.equal((await fetch(base+'ranks?mode=3&game=bogus')).status,400)
  const teamId=randomUUID(),game='apocalypse'
  const team=['Berry','Pip','Éloïse'].map((name,i)=>({game,name,points:11,ticket:finishTicket(11,3,game,i,teamId,name)}))
  await send({...team[0],points:99},400)
  await send({...team[0],game:'chaos'},400)
  await send({...team[0],name:'First Last'},400)
  await send({...team[0],name:'Other'},400)
  assert.deepEqual(await send({...team[2],name:' E\u0301loïse '}),{pending:true,joined:1,total:3,waiting:[0,1]})
  assert.equal((await send(team[2])).joined,1)
  await send({ticket:team[1].ticket},400,'team-status')
  assert.equal((await send(team[0])).joined,2)
  assert.deepEqual(await ranks(game),[])
  const final=await Promise.all([send(team[1]),send(team[1])])
  const rows=await ranks(game)
  assert.equal(rows.length,1)
  assert.equal(rows[0].points,11)
  assert.deepEqual(rows[0].names,team.map(p=>p.name))
  for(const response of final)assert.deepEqual(response.entries,rows)
  assert.deepEqual((await send({ticket:team[2].ticket},200,'team-status')).entries,rows)
  assert.deepEqual(await ranks(game,2),[])
  assert.deepEqual(await ranks('chaos'),[])
  const chaos={game:'chaos',points:1001,name:'Fox',ticket:finishTicket(1001,3,'chaos')}
  await send(chaos)
  await send({...chaos,name:'Copy'})
  assert.deepEqual(await ranks('chaos'),[{mode:3,points:1001,name:'Fox'}])
  assert.deepEqual(await ranks(),await ranks('chaos'))
  await send({name:'Mint',points:1002,ticket:finishTicket(1002,3)})
  assert.deepEqual(await ranks(),[{mode:3,points:1002,name:'Mint'},{mode:3,points:1001,name:'Fox'}])
  assert.deepEqual(await ranks(),await ranks('chaos'))
  assert.deepEqual(await ranks(game),rows)
})

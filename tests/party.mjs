import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from '@colyseus/sdk'
import { COUNTDOWN, DURATION } from '../build/shared/play.js'

async function until(read,timeout=8500){
  const end=Date.now()+timeout
  while(Date.now()<end){
    const result=read()
    if(result)return result
    await sleep(20)
  }
  assert.fail('Timed out waiting for '+read.toString())
}

async function service(t){
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const {port}=probe.address()
  await new Promise(r=>probe.close(r))
  const address='127.0.0.1:'+port
  const server=spawn(process.execPath,[process.env.CHECK_BUNDLE?'sweet-street.mjs':'build/server/main.js'],{
    cwd:process.env.CHECK_BUNDLE||new URL('../',import.meta.url),windowsHide:true,
    env:{...process.env,STREET_DB:'',STREET_PUBLISHABLE:'',RENDER:'',HOST:'127.0.0.1',PORT:String(port)},stdio:['ignore','pipe','pipe']
  })
  let logs=''
  server.stdout.on('data',s=>logs+=s)
  server.stderr.on('data',s=>logs+=s)
  const closed=once(server,'close')
  t.after(async()=>{server.kill();await closed})
  await until(()=>{assert.equal(server.exitCode,null,logs);return logs.includes('http://'+address+'/')})
  const response=await fetch('http://'+address+'/api/build',{
    method:'POST',headers:{'content-type':'application/json'},body:'{"example":true}'
  })
  const {key}=await response.json()
  return {key,client:()=>new Client('ws://'+address),api:'http://'+address+'/api/'}
}

async function race({key,client,api},mode,count){
  const coop=mode==='apocalypse'
  const labels=['Clover','Éloïse','Pear','Sunny'].slice(0,count)
  const group=[]
  for(let seat=0;seat<count;seat++){
    const room=seat?await client().joinById(group[0].room.roomId,{mode:'classic',speed:.5,count:3}):
      await client().create('chase',{key,count,mode,speed:.8})
    room.reconnection.enabled=false
    const info={room,starts:[],frames:[],events:new Set()}
    group.push(info)
    room.onMessage('*',(type,data)=>{
      if(type==='start')info.starts.push(data)
      else if(type==='frame'){
        if(data.time>=0&&data.time<=.4)info.frames.push(data)
        if(data.event)info.events.add(data.event.kind)
      }else info[type]=data
    })
    room.send('hello',{})
    assert.equal((await until(()=>info.welcome)).seat,seat)
  }
  for(const [i,p] of group.entries()){
    await until(()=>p.lobby?.seats.every(Boolean))
    assert.equal(p.lobby.mode,mode)
    assert.equal(p.lobby.speed,.8)
    assert.equal(p.lobby.seats.length,count)
    p.room.send('ready',{mode:'classic',nickname:labels[i]})
  }
  const first=await until(()=>group[0].starts[0])
  assert.equal(first.mode,mode)
  assert.equal(first.time,-COUNTDOWN)
  assert.equal(first.done,false)
  assert.equal(first.team?.lives,coop?6+count:undefined)
  assert.ok(first.powers.length>0)
  for(const p of group){
    assert.deepEqual(await until(()=>p.starts[0]),first)
    assert.deepEqual(p.lobby.nicknames,labels)
    // Leave the cooperative team idle to exercise a loss before timeout.
    if(!coop)p.room.send('move',{type:'go',...first.crown})
  }
  for(const p of group)await until(()=>p.frames.length>=5)
  for(const p of group)assert.deepEqual(p.frames.slice(0,5),group[0].frames.slice(0,5))
  if(process.env.FULL==='1'){
    const result=await until(()=>group[0].end,(DURATION+15)*1000)
    assert.equal(result.mode,mode)
    assert.ok(result.done)
    assert.equal(typeof result.ticket,'string')
    assert.equal(new Set(result.awards.map(a=>a.title)).size,count)
    assert.ok(result.reel.frames.length>1)
    assert.ok(result.reel.frames.every(f=>f.mode===mode))
    if(coop){
      assert.ok(result.team.lives===0||result.time===DURATION)
      assert.equal(result.holder,-1)
    }else{
      assert.equal(result.time,DURATION)
      assert.equal(group[0].events.size,2)
    }
    const {ticket:_,...shared}=result
    const combined=result.players.reduce((s,p)=>s+p.smashes,0)
    const tickets=new Set()
    for(const [i,p] of group.entries()){
      const {ticket,...frame}=await until(()=>p.end)
      tickets.add(ticket)
      assert.deepEqual(frame,shared)
      const points=coop?combined:Math.round(frame.players[i].score*100)
      if(i===0){
        const wrong=await fetch(api+'score',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({name:labels[1],points,ticket,game:mode})})
        assert.equal(wrong.status,400)
      }
      const res=await fetch(api+'score',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({name:labels[i],points,ticket,game:mode})})
      assert.equal(res.status,200)
      const reply=await res.json()
      if(coop&&i+1<count)assert.equal(reply.joined,i+1)
      else assert.equal(reply.entries.length,coop?1:i+1)
    }
    assert.equal(tickets.size,count)
    if(coop){
      const {entries}=await (await fetch(api+'ranks?game=apocalypse&mode='+count)).json()
      assert.equal(entries.length,1)
      assert.deepEqual(entries[0].names,labels.slice(0,count))
      assert.equal(entries[0].points,combined)
    }
    for(const p of group)p.room.send('ready',{nickname:'LateEdit'})
    const next=await until(()=>group[0].starts[1])
    assert.equal(next.time,-COUNTDOWN)
    assert.equal(next.mode,mode)
    assert.equal(next.team?.lives,coop?6+count:undefined)
    assert.equal(next.awards,undefined)
    assert.ok(next.players.every(p=>p.smashes===0))
    for(const p of group){
      assert.deepEqual(await until(()=>p.starts[1]),next)
      assert.deepEqual(p.lobby.nicknames,labels)
    }
  }
  await Promise.all(group.map(p=>p.room.leave()))
}
test('Chaos and cooperative parties keep the host mode and share frames, results, replay and rematch',
  {timeout:165000},async t=>{
    const local=await service(t)
    await Promise.all([race(local,'apocalypse',4),race(local,'chaos',4)])
  })

import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from '@colyseus/sdk'
import { COUNTDOWN, DURATION } from '../build/shared/play.js'
import { defaultLook, lookKey, presetIndex } from '../build/shared/look.js'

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

test('character identity ignores private names, colour casing and invisible hair changes',()=>{
  const clara=defaultLook(0),pip=defaultLook(2)
  assert.equal(presetIndex({...clara,name:'Private',color:clara.color.toUpperCase()}),0)
  assert.equal(presetIndex({...pip,hair:'long'}),2)
  assert.equal(presetIndex({...clara,hat:'wizard'}),-1)
  assert.equal(lookKey({...clara,hat:'cap',hair:'short'}),lookKey({...clara,hat:'cap',hair:'spikes'}))
  assert.notEqual(lookKey({...clara,hair:'short'}),lookKey({...clara,hair:'spikes'}))
})

test('a room reserves each character once, handles contested picks and releases abandoned choices',async t=>{
  const {key,client}=await service(t)
  const history=[]
  let id
  async function join(look){
    const room=id?await client().joinById(id):await client().create('chase',{key,count:4})
    id=room.roomId
    room.reconnection.enabled=false
    const player={room,taken:[]}
    room.onMessage('*',(type,data)=>{
      if(type==='lookTaken')player.taken.push(data)
      else if(type==='lobby'){history.push(data);player.lobby=data}
      else if(type==='welcome')player.seat=data.seat
      else if(type==='start')player.start=data
    })
    room.send('hello',{look})
    await until(()=>player.seat!==undefined&&player.lobby)
    return player
  }
  const keys=m=>m.looks.map((look,i)=>lookKey(look??defaultLook(i)))
  const eloise=defaultLook(1)
  const own={...defaultLook(2),hat:'wizard',name:'Private Cat'}
  const copy={...own,name:'My Secret',skin:own.skin.toUpperCase()}
  const host=await join(eloise)
  const guest=await join(eloise)
  assert.equal(guest.taken.length,1)
  assert.equal(presetIndex(guest.taken[0].look),0)
  const third=await join(own)
  const fourth=await join(copy)
  assert.deepEqual(fourth.taken,[{look:null}])
  assert.deepEqual(keys(fourth.lobby),[eloise,defaultLook(0),own,defaultLook(3)].map(lookKey))

  // A stale selection sent with Ready must leave the seat editable.
  guest.room.send('ready',{nickname:'TooEarly',look:copy})
  await until(()=>guest.taken.length===2)
  guest.room.send('look',{look:null})
  await until(()=>guest.taken.length===3)
  assert.equal(guest.lobby.ready[1],false)
  assert.equal(guest.lobby.nicknames[1],'')
  assert.equal(presetIndex(guest.lobby.looks[1]),0)

  host.room.send('look',{look:defaultLook(2)})
  await until(()=>presetIndex(guest.lobby.looks[0])===2)
  guest.room.send('look',{look:null})
  await until(()=>host.lobby.looks[1]===null)
  await third.room.leave()
  await until(()=>!host.lobby.seats[2])
  fourth.room.send('look',{look:copy})
  await until(()=>host.lobby.looks[3]?.hat==='wizard')
  const replacement=await join(null)
  assert.equal(replacement.seat,2)
  assert.equal(presetIndex(replacement.lobby.looks[2]),0)

  // Whoever wins a simultaneous request for the last free built-in
  // keeps it, even if the other client also saw an available button.
  const attempt=defaultLook(3)
  host.room.send('look',{look:attempt})
  replacement.room.send('look',{look:attempt})
  await until(()=>host.taken.length+replacement.taken.length===1)
  await until(()=>keys(guest.lobby).includes(lookKey(attempt)))
  const approved=keys(guest.lobby)
  const party=[host,guest,replacement,fourth]
  for(const player of party){
    player.room.send('ready',{look:guest.lobby.looks[player.seat]})
    player.room.send('look',{look:own})
  }
  for(const player of party){
    await until(()=>player.start)
    assert.deepEqual(keys(player.lobby),approved)
  }
  for(const snapshot of history){
    const occupied=keys(snapshot).filter((_,i)=>snapshot.seats[i])
    assert.equal(new Set(occupied).size,occupied.length)
  }
  assert.doesNotMatch(JSON.stringify(history),/Private Cat|My Secret/)
  await Promise.all(party.map(p=>p.room.leave()))
})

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
    room.send('hello',seat?{}:{look:{...defaultLook(0),hat:'wizard'}})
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
    // Leave the cooperative team idle to exercise a loss of all shared hearts.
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
      assert.equal(result.team.lives,0)
      assert.equal(result.holder,-1)
    }else{
      assert.equal(result.time,DURATION)
      assert.equal(group[0].events.size,4)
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
      const {entries}=await (await fetch(api+'ranks?game=apocalypse&endless=1&mode='+count)).json()
      assert.equal(entries.length,1)
      assert.deepEqual(entries[0].names,labels.slice(0,count))
      assert.equal(entries[0].points,combined)
      assert.equal(entries[0].millis,Math.round(result.time*1000))
      assert.equal(entries[0].wave,result.team.wave)
    }
    const originalLooks=group[0].lobby.looks
    assert.equal(originalLooks[0].hat,'wizard')
    if(coop){
      // A guest can change maps at results, even after another player has
      // asked for a rematch. Nobody carries that vote onto the new map.
      const picker=group[2]
      group[0].room.send('ready',{})
      await until(()=>picker.lobby.ready[0])
      picker.room.send('pickMap',{})
      const choice=await until(()=>picker.lobby.mapChoice)
      assert.equal(choice.stage,'pick')
      assert.equal(choice.live,false)
      picker.room.send('applyMap',{id:choice.id,key})
      for(const p of group){
        await until(()=>p.mapChanged&&p.lobby.mapVersion===1)
        assert.equal(p.mapChanged.by,2)
        assert.ok(p.lobby.ready.every(r=>!r))
        assert.deepEqual(p.lobby.looks,originalLooks)
        assert.deepEqual(p.lobby.nicknames,labels)
      }
      for(const p of group)p.room.send('ready',{mapVersion:1})
    }else for(const p of group)p.room.send('ready',{nickname:'LateEdit',look:defaultLook(0)})
    const next=await until(()=>group[0].starts[1])
    assert.equal(next.time,-COUNTDOWN)
    assert.equal(next.mode,mode)
    assert.equal(next.team?.lives,coop?6+count:undefined)
    assert.equal(next.awards,undefined)
    assert.ok(next.players.every(p=>p.smashes===0))
    for(const p of group){
      assert.deepEqual(await until(()=>p.starts[1]),next)
      assert.deepEqual(p.lobby.nicknames,labels)
      assert.deepEqual(p.lobby.looks,originalLooks)
    }
  }
  await Promise.all(group.map(p=>p.room.leave()))
}
test('Chaos and cooperative parties keep the host mode and share frames, results, replay and rematch',
  {timeout:165000},async t=>{
    const local=await service(t)
    await Promise.all([race(local,'apocalypse',4),race(local,'chaos',4)])
  })

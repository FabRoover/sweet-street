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

async function service(t,entry=process.env.CHECK_BUNDLE?'sweet-street.mjs':'build/server/main.js'){
  const probe=createServer().listen(0,'127.0.0.1')
  await once(probe,'listening')
  const {port}=probe.address()
  await new Promise(r=>probe.close(r))
  const address='127.0.0.1:'+port
  const server=spawn(process.execPath,[entry],{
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
  const coop=mode==='apocalypse',runners=Math.max(3,count)
  const labels=['Clover','Éloïse','Pear','Sunny'].slice(0,count)
  const group=[]
  for(let seat=0;seat<count;seat++){
    const room=seat?await client().joinById(group[0].room.roomId,{mode:coop?'chaos':'apocalypse',speed:.5,count:3}):
      await client().create('chase',{key,count,mode,speed:.8})
    room.reconnection.enabled=false
    const info={room,starts:[],frames:[],events:new Set()}
    group.push(info)
    room.onMessage('*',(type,data)=>{
      if(type==='start')info.starts.push(data)
      else if(type==='frame'){
        if(data.time>=0&&data.time<=.4)info.frames.push(data)
        if(count===2&&data.time>0){
          const cpu=data.players[2],origin=info.starts.at(-1).players[2]
          if(Math.hypot(cpu.x-origin.x,cpu.y-origin.y)>1)info.cpuMoved=info.starts.length
        }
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
    p.room.send('ready',{mode:coop?'chaos':'apocalypse',nickname:labels[i]})
  }
  const first=await until(()=>group[0].starts[0])
  assert.equal(first.mode,mode)
  assert.equal(first.time,-COUNTDOWN)
  assert.equal(first.done,false)
  assert.equal(first.team?.lives,coop?5:undefined)
  assert.equal(first.team?.max,coop?6+runners:undefined)
  assert.deepEqual(first.team?.people,coop?labels.map((_,i)=>i):undefined)
  assert.equal(first.players.length,runners)
  assert.ok(first.powers.length>0)
  for(const p of group){
    assert.deepEqual(await until(()=>p.starts[0]),first)
    assert.deepEqual(p.lobby.nicknames,labels)
    assert.equal(p.lobby.looks.length,count)
    assert.equal(p.lobby.bots,undefined)
    // Leave the human players idle in co-op to exercise a loss of all shared hearts.
    if(!coop)p.room.send('move',{type:'go',...first.crown})
  }
  for(const p of group)await until(()=>p.frames.length>=5)
  for(const p of group)assert.deepEqual(p.frames.slice(0,5),group[0].frames.slice(0,5))
  if(count===2)await until(()=>group.every(p=>p.cpuMoved===1))
  if(process.env.FULL==='1'){
    const result=await until(()=>group[0].end,(DURATION+15)*1000)
    assert.equal(result.mode,mode)
    assert.ok(result.done)
    assert.equal(typeof result.ticket,'string')
    assert.equal(new Set(result.awards.map(a=>a.title)).size,runners)
    assert.ok(result.reel.frames.length>1)
    assert.ok(result.reel.frames.every(f=>f.mode===mode&&f.players.length===runners))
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
    const ranks=api+'ranks?game='+mode+(coop?'&endless=1':'')+'&mode='
    const {entries}=await (await fetch(ranks+count)).json()
    assert.equal(entries.length,coop?1:count)
    assert.ok(entries.every(row=>row.mode===count))
    if(count===2)assert.deepEqual((await (await fetch(ranks+3)).json()).entries,[])
    if(coop){
      assert.deepEqual(entries[0].names,labels.slice(0,count))
      assert.equal(entries[0].points,combined)
      assert.equal(entries[0].millis,Math.round(result.time*1000))
      assert.equal(entries[0].wave,result.team.wave)
    }else assert.deepEqual(entries.map(e=>e.name).sort(),[...labels].sort())
    const originalLooks=group[0].lobby.looks
    assert.equal(originalLooks[0].hat,'wizard')
    if(coop){
      // A guest can change maps at results, even after another player has
      // asked for a rematch. Nobody carries that vote onto the new map.
      const picker=group[count-1]
      group[0].room.send('ready',{})
      await until(()=>picker.lobby.ready[0])
      picker.room.send('pickMap',{})
      const choice=await until(()=>picker.lobby.mapChoice)
      assert.equal(choice.stage,'pick')
      assert.equal(choice.live,false)
      assert.equal(choice.votes.length,count)
      picker.room.send('applyMap',{id:choice.id,key})
      for(const p of group){
        await until(()=>p.mapChanged&&p.lobby.mapVersion===1)
        assert.equal(p.mapChanged.by,count-1)
        assert.ok(p.lobby.ready.every(r=>!r))
        assert.deepEqual(p.lobby.looks,originalLooks)
        assert.deepEqual(p.lobby.nicknames,labels)
      }
      for(const p of group)p.room.send('ready',{mapVersion:1})
    }else for(const p of group)p.room.send('ready',{nickname:'LateEdit',look:defaultLook(0)})
    const next=await until(()=>group[0].starts[1])
    assert.equal(next.time,-COUNTDOWN)
    assert.equal(next.mode,mode)
    assert.equal(next.team?.lives,coop?5:undefined)
    assert.equal(next.team?.max,coop?6+runners:undefined)
    assert.deepEqual(next.team?.people,coop?labels.map((_,i)=>i):undefined)
    assert.equal(next.awards,undefined)
    assert.equal(next.players.length,runners)
    assert.ok(next.players.every(p=>p.smashes===0&&p.score===0))
    for(const p of group){
      assert.deepEqual(await until(()=>p.starts[1]),next)
      assert.deepEqual(p.lobby.nicknames,labels)
      assert.deepEqual(p.lobby.looks,originalLooks)
    }
    if(count===2)await until(()=>group.every(p=>p.cpuMoved===2))
  }
  await Promise.all(group.map(p=>p.room.leave()))
}

async function fillRoom({key,client},mode='chaos'){
  const party=[]
  for(let i=0;i<4;i++){
    const room=i?await client().joinById(party[0].room.roomId):await client().create('chase',{key,count:4,mode})
    room.reconnection.enabled=false
    const person={room,starts:[],send:(type,data={})=>room.send(type,data)}
    room.onMessage('*',(type,d)=>{
      if(type==='start')person.starts.push(d)
      else person[type]=d
    })
    person.send('hello',{nickname:['Apple','Orange','Lemon','Berry'][i]})
    party.push(person)
    assert.equal((await until(()=>person.welcome)).seat,i)
  }
  await until(()=>party[0].lobby?.seats.every(Boolean))
  return party
}

if(!process.env.CHECK_BUNDLE)test('the room keeps a shared double-boss pause through a map vote and reconnection',async t=>{
  const local=await service(t,'tests/fixtures/boss-round.mjs')
  const group=await fillRoom(local)
  const [a,b,c,d]=group
  a.send('changeGame',{mode:'apocalypse'})
  await until(()=>group.every(p=>p.lobby.mode==='apocalypse'))
  for(const p of group)p.send('ready',{mapVersion:1})
  await until(()=>group.every(p=>p.frame?.intro))
  a.send('move',{type:'dash'})
  b.send('move',{type:'dash'})
  a.send('pickMap',{mapVersion:1})
  const {id}=await until(()=>group.every(p=>p.lobby.mapChoice)&&a.lobby.mapChoice)
  const held=a.frame
  assert.equal(held.time,270)
  assert.deepEqual(held.intro.kinds,['donut','jelly'])
  await sleep(160)
  for(const p of group)assert.deepEqual(p.frame,held)
  b.send('voteMap',{id,yes:false})
  await until(()=>d.frame.intro.elapsed>held.intro.elapsed)
  const token=c.room.reconnectionToken
  await c.room.leave(false)
  await until(()=>b.lobby.paused)
  const stopped=b.frame
  await sleep(160)
  assert.deepEqual(a.frame,stopped)
  const back=await local.client().reconnect(token)
  const frames=[]
  back.onMessage('*',(type,f)=>{if(type==='frame')frames.push(f)})
  await until(()=>frames[0])
  assert.deepEqual(frames[0].intro.kinds,held.intro.kinds)
  assert.ok(Math.abs(frames[0].intro.elapsed-stopped.intro.elapsed)<=.05)
  await until(()=>a.frame.time>270,12000)
  const last=frames.filter(f=>f.intro).at(-1)
  assert.ok(last.intro.elapsed>=8.5)
  assert.deepEqual({...last,intro:held.intro},held)
  assert.ok(a.frame.players.every(p=>!p.burst))
  assert.equal(a.frame.intro,undefined)
  await Promise.all([a.room,b.room,d.room,back].map(room=>room.leave()))
})

test('undo Ready, mode selection and unanimous return to the same room keep everyone in sync',async t=>{
  const group=await fillRoom(await service(t),'apocalypse')
  const [a,b,c,d]=group
  const id=a.room.roomId
  a.send('ready')
  await until(()=>b.lobby.ready[0])
  a.send('unready')
  await until(()=>!b.lobby.ready[0])
  const custom={...defaultLook(0),hat:'wizard'}
  a.send('look',{look:custom})
  await until(()=>b.lobby.looks[0]?.hat==='wizard')
  b.send('ready')
  await until(()=>d.lobby.ready[1])
  for(const mode of ['ducks','classic','mystery'])d.send('changeGame',{mode})
  d.send('changeGame',{mode:'chaos'})
  await until(()=>a.lobby.mode==='chaos')
  assert.equal(a.lobby.mapVersion,1)
  assert.ok(a.lobby.ready.every(v=>!v))
  // An edit in flight under an old setup, or an unknown mode, cannot
  // change the new one. Everyone must have seen it before tapping Ready.
  b.send('ready')
  b.send('changeGame',{mode:'apocalypse'})
  b.send('changeGame',{mode:'mystery',mapVersion:1})
  b.send('nickname',{nickname:'Peach'})
  await until(()=>a.lobby.nicknames[1]==='Peach')
  assert.equal(a.lobby.mode,'chaos')
  assert.equal(a.lobby.ready[1],false)
  for(const p of group)p.send('ready',{mapVersion:1})
  assert.equal((await until(()=>a.starts[0])).mode,'chaos')
  a.send('changeGame',{mapVersion:1})
  const first=await until(()=>c.lobby.mapChoice)
  assert.equal(first.setup,true)
  assert.equal(first.live,true)
  c.send('cancelMap',{id:first.id})
  await until(()=>!b.lobby.mapChoice&&b.frame)
  assert.equal(a.setupChanged,undefined)
  await b.room.leave()
  await until(()=>c.lobby.bots?.[1])
  a.send('changeGame',{mapVersion:1})
  const second=await until(()=>c.lobby.mapChoice)
  assert.deepEqual(second.votes,[true,true,false,false])
  c.send('voteMap',{id:second.id,yes:true})
  await until(()=>d.lobby.mapChoice?.votes[2])
  assert.equal(a.setupChanged,undefined)
  d.send('voteMap',{id:second.id,yes:true})
  for(const p of [a,c,d]){
    await until(()=>p.setupChanged&&p.lobby.mapVersion===2)
    assert.equal(p.room.roomId,id)
    assert.deepEqual(p.lobby.seats,[true,false,true,true])
    assert.deepEqual(p.lobby.nicknames,['Apple','','Lemon','Berry'])
    assert.deepEqual(p.lobby.looks[0],custom)
    assert.equal(p.lobby.bots,undefined)
    assert.equal(p.lobby.mapChoice,undefined)
  }
  c.send('changeGame',{mode:'apocalypse',mapVersion:2})
  await until(()=>a.lobby.mapVersion===3)
  d.send('ready',{mapVersion:3})
  await until(()=>c.lobby.ready[3])
  a.send('shrinkRoom',{mapVersion:3})
  for(const p of [a,c,d]){
    await until(()=>p.lobby.mapVersion===4)
    assert.deepEqual(p.lobby.seats,[true,true,true])
    assert.deepEqual(p.lobby.nicknames,['Apple','Lemon','Berry'])
    assert.deepEqual(p.lobby.ready,[false,false,false])
    assert.equal(presetIndex(p.lobby.looks[1]),2)
    assert.equal(presetIndex(p.lobby.looks[2]),3)
    p.send('ready',{mapVersion:4,look:p.lobby.looks[[a,c,d].indexOf(p)]})
  }
  assert.equal(c.seatChanged.seat,1)
  assert.equal(d.seatChanged.seat,2)
  const next=await until(()=>a.starts[1])
  assert.equal(next.mode,'apocalypse')
  assert.equal(next.players.length,3)
  assert.deepEqual(await until(()=>d.starts[1]),next)
  await Promise.all([a,c,d].map(p=>p.room.leave()))
})

test('the host can grow a full room, resize around gaps and start with the joined players',async t=>{
  const {key,client}=await service(t)
  const host=await client().create('chase',{key,mode:'apocalypse',count:2,seat:1,speed:1.25})
  async function member(room,nickname){
    const person={room,send:(event,data)=>room.send(event,data)}
    room.onMessage('*',(type,data)=>{person[type]=data})
    room.send('hello',{nickname})
    await until(()=>person.welcome&&person.lobby)
    return person
  }
  const join=async nickname=>member(await client().joinById(host.roomId),nickname)
  const a=await member(host,'Bob')
  const b=await join('Curl')
  await until(()=>a.lobby.seats.every(Boolean))
  assert.equal(a.lobby.host,1)
  b.send('changePlayers',{count:4,mapVersion:0})
  b.send('ready',{})
  await until(()=>a.lobby.ready[0])
  assert.equal(a.lobby.seats.length,2)
  for(const count of [1,0,-1,3.2,'4',5])a.send('changePlayers',{count,mapVersion:0})
  a.send('changePlayers',{count:4,mapVersion:0})
  await until(()=>b.lobby.seats.length===4)
  assert.deepEqual(b.lobby.ready,[true,false,false,false])
  assert.equal(b.lobby.mapVersion,1)
  assert.equal(b.lobby.mode,'apocalypse')
  const c=await join('Peach'),d=await join('Mint')
  assert.equal(d.welcome.seat,3)
  // Neither a guest nor a packet based on an old roster can start a race.
  await b.room.leave()
  await until(()=>!a.lobby.seats[0])
  a.send('changePlayers',{count:2,mapVersion:1})
  c.send('startWith',{count:3,mapVersion:1})
  c.send('shrinkRoom',{mapVersion:1})
  c.send('changePlayers',{count:3,mapVersion:1})
  c.send('ready',{mapVersion:1})
  await until(()=>a.lobby.ready[2])
  assert.deepEqual(a.lobby.seats,[false,true,true,true])
  a.send('startWith',{count:2,mapVersion:1})
  a.send('changePlayers',{count:3,mapVersion:0})
  a.send('nickname',{nickname:'Lime'})
  await until(()=>d.lobby.nicknames[1]==='Lime')
  assert.equal(d.lobby.mapVersion,1)
  await c.room.leave()
  await until(()=>!a.lobby.seats[2])
  a.send('changePlayers',{count:3,mapVersion:1})
  await until(()=>d.lobby.mapVersion===2)
  assert.deepEqual(d.lobby.seats,[true,true,false])
  assert.equal(d.lobby.host,0)
  assert.equal(a.seatChanged.seat,0)
  assert.equal(d.seatChanged.seat,1)
  assert.deepEqual(d.lobby.nicknames,['Lime','Mint',''])
  assert.equal(presetIndex(d.lobby.looks[0]),1)
  assert.equal(presetIndex(d.lobby.looks[1]),3)
  a.send('startWith',{count:2,mapVersion:2,nickname:'Apple'})
  await until(()=>d.lobby.mapVersion===3)
  assert.deepEqual(d.lobby.seats,[true,true])
  assert.deepEqual(d.lobby.ready,[true,false])
  assert.deepEqual(d.lobby.nicknames,['Apple','Mint'])
  assert.equal(d.start,undefined)
  d.send('ready',{mapVersion:3})
  const start=await until(()=>a.start)
  assert.deepEqual(await until(()=>d.start),start)
  assert.equal(start.players.length,3)
  assert.equal(start.mode,'apocalypse')
  const cpu=start.players[2]
  await until(()=>a.frame&&Math.hypot(a.frame.players[2].x-cpu.x,a.frame.players[2].y-cpu.y)>1)
  assert.equal(a.room.roomId,d.room.roomId)
  await Promise.all([a,d].map(p=>p.room.leave()))
})

test('an inherited room can start immediately with ready friends and keeps seats during reconnects',async t=>{
  const local=await service(t)
  const [a,b,c,d]=await fillRoom(local)
  await a.room.leave()
  await until(()=>b.lobby.host===1)
  c.send('sharing')
  const token=c.room.reconnectionToken
  await c.room.leave(false)
  await until(()=>b.lobby.paused)
  b.send('startWith',{count:3,mapVersion:0})
  b.send('changePlayers',{count:3,mapVersion:0})
  b.send('nickname',{nickname:'Grape'})
  await until(()=>d.lobby.nicknames[1]==='Grape')
  assert.deepEqual(d.lobby.seats,[false,true,true,true])
  assert.equal(d.lobby.mapVersion,0)
  const back=await local.client().reconnect(token)
  back.onMessage('*',()=>{})
  await until(()=>!b.lobby.paused)
  back.send('ready',{})
  d.send('ready')
  b.send('ready')
  await until(()=>b.lobby.ready.slice(1).every(Boolean))
  b.send('startWith',{count:3,mapVersion:0})
  const start=await until(()=>b.starts[0])
  assert.equal(start.players.length,3)
  assert.deepEqual(b.lobby.nicknames,['Grape','Lemon','Berry'])
  assert.deepEqual(b.lobby.ready,[true,true,true])
  assert.equal(b.lobby.host,0)
  await Promise.all([b.room,d.room,back].map(r=>r.leave()))
})

test('only a lone host can switch to solo, and a late join prevents the switch',async t=>{
  const {client,key}=await service(t)
  const room=await client().create('chase',{key,count:4})
  const messages={}
  room.onMessage('*',(event,data)=>{messages[event]=data})
  room.send('hello',{})
  await until(()=>messages.lobby)
  const friend=await client().joinById(room.roomId)
  friend.onMessage('*',()=>{})
  friend.send('hello',{})
  await until(()=>messages.lobby.seats[1])
  room.send('startWith',{count:1,mapVersion:0})
  room.send('nickname',{nickname:'Tango'})
  await until(()=>messages.lobby.nicknames[0]==='Tango')
  assert.equal(messages.roomSolo,undefined)
  await friend.leave()
  await until(()=>!messages.lobby.seats[1])
  room.send('startWith',{count:1,mapVersion:0})
  assert.ok((await until(()=>messages.roomSolo)).stamp)
  await room.leave()
})

test('full parties and departures',{concurrency:true,timeout:165000},async t=>{
  // In FULL mode these all run to the finish. Race them concurrently so
  // one complete two-minute round suffices to check every path.
  const scenarios=[
    t.test('two humans and a third runner share both games, with human-only tickets, votes and rematches',async t=>{
      const local=await service(t)
      await Promise.all([race(local,'apocalypse',2),race(local,'chaos',2)])
    }),
    t.test('Chaos and cooperative parties share frames, results, replay and rematch',async t=>{
      const local=await service(t)
      await Promise.all([race(local,'apocalypse',4),race(local,'chaos',4)])
    }),
    t.test('a substitute takes over a vacated seat but cannot earn a ranking ticket',substitutes)
  ]
  if(process.env.FULL==='1')scenarios.push(t.test('finished players can change game after a friend leaves',finishedParty))
  await Promise.all(scenarios)
})

async function finishedParty(t){
  const local=await service(t)
  const group=await fillRoom(local)
  const [a,b,c,d]=group
  for(const p of group)p.send('ready')
  await until(()=>group.every(p=>p.end),(DURATION+15)*1000)
  assert.ok(group.every(p=>p.end.ticket))
  a.send('ready')
  await until(()=>d.lobby.ready[0])
  await b.room.leave()
  await until(()=>!d.lobby.seats[1])
  assert.equal(d.lobby.nicknames[1],'Orange')
  assert.equal(d.lobby.bots,undefined)
  assert.equal(d.lobby.ready[0],false)
  c.send('changeGame')
  await until(()=>a.setupChanged&&a.lobby.mapVersion===1)
  assert.deepEqual(a.lobby.seats,[true,false,true,true])
  assert.deepEqual(a.lobby.nicknames,['Apple','','Lemon','Berry'])
  const replacement=await local.client().joinById(a.room.roomId)
  replacement.onMessage('*',()=>{})
  replacement.send('hello',{nickname:'Cherry'})
  await until(()=>a.lobby.nicknames[1]==='Cherry')
  await Promise.all([a.room,c.room,d.room,replacement].map(room=>room.leave()))
}

async function substitutes(t){
  const group=await fillRoom(await service(t))
  const [a,b,c,d]=group
  for(const p of group)p.send('ready')
  const first=await until(()=>d.starts[0])
  await b.room.leave()
  await until(()=>a.lobby.bots?.[1])
  await c.room.leave()
  await until(()=>a.lobby.bots?.[2])
  assert.deepEqual(a.lobby.seats,[true,false,false,true])
  assert.deepEqual(a.lobby.nicknames,['Apple','CPU 2','CPU 3','Berry'])
  assert.equal(a.left,undefined)
  const advanced=await until(()=>a.frame?.time>1.9&&a.frame)
  for(const seat of [1,2])assert.ok(advanced.players[seat].x!==first.players[seat].x||
    advanced.players[seat].y!==first.players[seat].y)
  d.send('pickMap')
  const vote=await until(()=>a.lobby.mapChoice)
  assert.deepEqual(vote.votes,[false,true,true,true])
  a.send('voteMap',{id:vote.id,yes:true})
  await until(()=>a.lobby.mapChoice?.stage==='pick')
  d.send('cancelMap',{id:vote.id})
  await until(()=>!a.lobby.mapChoice&&a.frame.time>advanced.time)
  if(process.env.FULL==='1'){
    await until(()=>d.end,(DURATION+15)*1000)
    assert.deepEqual(await until(()=>a.end),d.end)
    assert.equal(d.end.ticket,undefined)
    assert.equal(d.end.players.length,4)
    a.send('ready')
    await until(()=>d.lobby.ready[0])
    a.send('unready')
    await until(()=>!d.lobby.ready[0])
    d.send('ready')
    await until(()=>a.lobby.ready[3])
    assert.equal(d.starts.length,1)
    a.send('ready')
    const next=await until(()=>a.starts[1])
    assert.deepEqual(await until(()=>d.starts[1]),next)
    assert.equal(next.players.length,3)
    assert.deepEqual(d.lobby.seats,[true,true])
    assert.equal(d.seatChanged.seat,1)
    assert.deepEqual(d.lobby.nicknames,['Apple','Berry'])
    assert.equal(presetIndex(d.lobby.looks[1]),3)
    assert.equal(d.lobby.bots,undefined)
    const cpu=next.players[2]
    await until(()=>d.frame.players.length===3&&Math.hypot(d.frame.players[2].x-cpu.x,d.frame.players[2].y-cpu.y)>1)
  }
  await d.room.leave()
  await until(()=>a.left)
  await a.room.leave()
}

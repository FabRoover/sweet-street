import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from '@colyseus/sdk'
import { Chase } from '../build/server/simulation.js'
import { example } from '../build/server/maps.js'
import { COUNTDOWN, DURATION, JUMP, dashDuration, dashDelay, names, playerCount } from '../build/shared/play.js'
import { defaultLook } from '../build/shared/look.js'
import { crownCue } from '../build/shared/cues.js'
import { Director } from '../build/shared/reel.js'
import { distance } from '../build/shared/roads.js'

function isolated(board,count){
  let seed=42
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
  const race=new Chase(board,rand,count)
  for(const item of race.pieces)item.rest=DURATION+5
  race.time=0
  return race
}

test('room sizes default to two, including invalid or non-numeric choices',()=>{
  assert.deepEqual(names,['Clara','Eloise','Pip','Sunny'])
  for(const v of [null,undefined,-1,1,3.5,5,'4',true,{}])assert.equal(playerCount(v),2)
  for(const n of [2,3,4])assert.equal(playerCount(n),n)
})

test('Classic highlights follow a crown jump into the next grab and prioritise a last-second pickup',()=>{
  // Compact Classic frames omit mode, and each frame repeats recent notices.
  const director=new Director(),events=[]
  function capture(time,what,who){
    if(what)events.push({id:events.length+1,what,who})
    director.capture({time,events,players:[{},{}],holder:what==='grab'?who:-1})
  }
  capture(-1)
  assert.equal(director.clip,undefined)
  capture(.5,'grab',0)
  capture(29.9)
  capture(30,'jump',0)
  capture(30.3,'grab',1)
  for(let i=1;i<30;i++)capture(30.3+i/10)
  const {frames,focus,at}=director.clip
  assert.equal(at,30.3)
  assert.equal(focus,1)
  assert.deepEqual(frames.flatMap(f=>f.events.map(e=>e.what)),['jump','grab'])
  assert.ok(frames.at(-1).time-at<=1.65)
  capture(119.5,'grab',0)
  assert.equal(director.clip.focus,0)
  assert.equal(director.clip.at,119.5)
})

for(const count of [3,4]){
  test(count+' players have separate starts and equally long runs on real Covent Garden roads',async()=>{
    const board=await example(),times=[]
    for(let seat=0;seat<count;seat++){
      const race=isolated(board,count)
      const start=race.frame()
      assert.equal(start.players.length,count)
      assert.deepEqual(start.players.map(p=>p.kind),['curl','bob','curl','bob'].slice(0,count))
      for(const p of race.girls){
        assert.ok(distance(p,race.roads.nearest(p))<1e-6)
        for(const q of race.girls)if(p!==q)assert.ok(distance(p,q)>9)
      }
      race.input(seat,{type:'go',...start.crown})
      while(race.holder<0&&race.time<3)race.step(.025)
      assert.equal(race.holder,seat)
      times.push(race.time)
    }
    assert.equal(new Set(times).size,1)
  })

  test(count+' runners see the same landing street and jump countdown',async()=>{
    const race=isolated(await example(),count)
    race.holder=count-1
    for(let n=0;n<4;n++){
      for(let i=0;i<25*40;i++)race.step(.025)
      const frame=race.frame()
      for(let seat=0;seat<count;seat++){
        const cue=crownCue(frame,seat)
        if(n<3){
          assert.equal(cue.label,'Race to the marker!')
          assert.equal(cue.seconds,5)
          assert.equal(cue.warning,true)
          assert.ok(frame.landing)
          assert.ok(distance(frame.landing,frame.crown)>15)
        }else assert.equal(cue.seconds,0)
      }
      for(let i=0;i<5*40;i++)race.step(.025)
      assert.equal(race.holder,-1)
      assert.equal(race.jump,n<2?JUMP:0)
      if(n<3)assert.deepEqual(race.frame().crown,frame.landing)
    }
    assert.equal(race.events.filter(e=>e.what==='jump').length,3)
    assert.equal(race.time,DURATION)
    assert.equal(race.girls.reduce((total,p)=>total+p.score,0),JUMP)
  })
}

test('four players fit a single street and their paths can cross without costing a shield',()=>{
  const board={nodes:[{x:-85,y:0},{x:85,y:0}],edges:[{a:0,b:1}],radius:220}
  const race=isolated(board,4)
  assert.equal(new Set(race.girls.map(p=>p.x)).size,4)
  race.holder=2
  race.girls[2].shield=8
  for(const p of race.girls)Object.assign(p,race.crown)
  for(let i=0;i<9*40;i++)race.step(.025)
  assert.equal(race.holder,2)
  assert.equal(race.girls[2].shield,0)
  assert.equal(race.girls[2].score,9)
  assert.equal(race.jump,21)
  assert.deepEqual(race.events,[])
})

test('late-seat buffered Dash, fruit and candy collision are charged to their own runner',async()=>{
  const race=isolated(await example(),4)
  race.time=-.1
  race.input(3,{type:'dash'})
  for(let i=0;i<4;i++)race.step(.025)
  assert.deepEqual(race.girls.map(p=>p.burst),[0,0,0,dashDuration])
  assert.equal(race.girls[3].cooldown,dashDelay)
  const {x,y,a,b}=race.girls[2]
  Object.assign(race.pieces.find(p=>p.kind==='apple'),{x,y,a,b,rest:0,moving:false})
  race.step(.025)
  assert.deepEqual(race.girls.map(p=>p.boost),[0,0,4,0])
  race.nextHunt=DURATION
  Object.assign(race.pieces[0],{x,y,a,b,rest:0,moving:false})
  race.holder=2
  race.step(.025)
  assert.equal(race.holder,-1)
  assert.equal(race.events.at(-1).who,2)
  assert.equal(race.events.at(-1).what,'drop')
  assert.equal(race.girls[3].stun,0)
})

async function until(read,timeout=7000){
  const end=Date.now()+timeout
  while(Date.now()<end){
    const result=read()
    if(result)return result
    await sleep(10)
  }
  assert.fail('Timed out waiting for '+read.toString())
}

async function roomServer(t){
  const probe=createServer()
  probe.listen(0,'127.0.0.1')
  await once(probe,'listening')
  const {port}=probe.address()
  await new Promise(resolve=>probe.close(resolve))
  const address='127.0.0.1:'+port
  const server=spawn(process.execPath,[process.env.CHECK_BUNDLE?'sweet-street.mjs':'build/server/main.js'],{
    cwd:process.env.CHECK_BUNDLE||new URL('../',import.meta.url),windowsHide:true,
    env:{...process.env,HOST:'127.0.0.1',PORT:String(port)},stdio:['ignore','pipe','pipe']
  })
  let logs=''
  server.stdout.on('data',s=>logs+=s)
  server.stderr.on('data',s=>logs+=s)
  const closed=once(server,'close')
  t.after(async()=>{server.kill();await closed})
  await until(()=>{assert.equal(server.exitCode,null,logs);return logs.includes('http://'+address+'/')})
  const data=await fetch('http://'+address+'/api/build',{
    method:'POST',headers:{'content-type':'application/json'},body:'{"example":true}'
  })
  const {key}=await data.json()
  return {key,client:()=>new Client('ws://'+address)}
}

async function track(room,seat,look=defaultLook(seat),nickname){
  room.reconnection.enabled=false
  const all={}
  room.onMessage('*',(type,message)=>(all[type]??=[]).push(message))
  room.send('hello',nickname===undefined?{look}:{look,nickname})
  const welcome=await until(()=>all.welcome?.[0])
  assert.equal(welcome.seat,seat)
  return {room,all,lobby:()=>all.lobby?.at(-1),ready:()=>room.send('ready',{})}
}

test('switching apps to send an invitation briefly reserves the host while the guest joins',async t=>{
  const {key,client}=await roomServer(t)
  const host=await track(await client().create('chase',{key,count:2,seat:0,mode:'ducks'}),0,defaultLook(0),'Pip')
  const {roomId,reconnectionToken}=host.room
  host.room.send('sharing')
  await host.room.leave(false)
  const guest=await track(await client().joinById(roomId),1,defaultLook(1),'Sun')
  await until(()=>guest.lobby()?.paused)
  assert.deepEqual(guest.lobby().seats,[true,true])
  const back=await client().reconnect(reconnectionToken)
  back.onMessage('*',()=>{})
  await until(()=>!guest.lobby().paused)
  assert.deepEqual(guest.lobby().nicknames,['Pip','Sun'])
  back.send('ready',{})
  await until(()=>guest.lobby().ready[0])
  await back.leave()
  await until(()=>!guest.lobby().seats[0])
  await guest.room.leave()
})

test('private 3- and 4-player rooms fill vacancies, wait for all runners and preserve reconnects',{timeout:160000},async t=>{
  const {key,client}=await roomServer(t)
  for(const count of [3,4]){
    const human={...defaultLook(0),name:'My private name',hat:'wizard'}
    const host=await track(await client().create('chase',{key,count,seat:1,speed:1.5}),1,human,'  E\u0301toile ')
    const id=host.room.roomId
    const join=async(seat,look)=>track(await client().joinById(id,{seat:1,count:2}),seat,look)
    const old=await join(0)
    const group=[old,host]
    for(let i=2;i<count;i++)group.push(await join(i))
    await until(()=>host.lobby()?.seats.every(Boolean))
    assert.equal(host.lobby().seats.length,count)
    assert.deepEqual(host.lobby().looks[1],{...human,name:names[1]})
    assert.ok(!JSON.stringify(host.lobby()).includes(human.name))
    assert.deepEqual(host.lobby().nicknames,['','Étoile',...Array(count-2).fill('')])
    await assert.rejects(client().joinById(id),/full|locked|capacity/i)
    const outfit={...defaultLook(3),hat:'beanie',name:'Local nickname'}
    old.room.send('nickname',{nickname:'Mint',seat:1})
    await until(()=>host.lobby().nicknames[0]==='Mint')
    assert.equal(host.lobby().nicknames[1],'Étoile')
    old.room.send('nickname',{nickname:'private@example.org'})
    old.room.send('ready',{nickname:'First Last'})
    old.room.send('look',{look:{...outfit,unknown:'invalid'}})
    await until(()=>host.lobby().looks[0]===null)
    assert.equal(host.lobby().nicknames[0],'Mint')
    assert.equal(host.lobby().ready[0],false)
    old.room.send('look',{look:outfit})
    await until(()=>host.lobby().looks[0]?.hat==='beanie')
    assert.deepEqual(host.lobby().looks[0],{...outfit,name:names[0]})
    old.ready()
    old.room.send('look',{look:defaultLook(0)})
    old.room.send('nickname',{nickname:'LateEdit'})
    await until(()=>old.lobby().ready[0])
    // Another valid update forces a fresh lobby snapshot after the rejected
    // edit. A runner who is already ready must retain the agreed appearance.
    host.room.send('look',{look:defaultLook(1)})
    await until(()=>old.lobby().looks[1]?.hat===defaultLook(1).hat)
    assert.equal(old.lobby().looks[0].hat,'beanie')
    assert.equal(old.lobby().nicknames[0],'Mint')
    await old.room.leave(count===3)
    await until(()=>!host.lobby().seats[0])
    assert.equal(host.lobby().ready[0],false)
    assert.equal(host.lobby().looks[0],null)
    assert.equal(host.lobby().nicknames[0],'')
    group[0]=await join(0,{...defaultLook(0),extra:'ignored'})
    group.at(-1).room.send('nickname',{nickname:'JellyBee'})
    for(let i=1;i<count;i++)group[i].ready()
    await until(()=>host.lobby().ready.slice(1).every(Boolean))
    assert.equal(host.lobby().looks[0],null)
    assert.equal(host.all.start,undefined)
    group[0].room.send('ready',{nickname:'Mango'})
    const frame=await until(()=>host.all.start?.[0])
    const roster=['Mango','Étoile',...Array(count-3).fill(''),'JellyBee']
    assert.deepEqual(host.lobby().nicknames,roster)
    assert.equal(frame.time,-COUNTDOWN)
    assert.equal(frame.players.length,count)
    for(const p of group)assert.deepEqual(await until(()=>p.all.start?.[0]),frame)
    const last=group.at(-1)
    last.room.send('move',{type:'go',...frame.crown})
    const moving=await until(()=>host.all.frame?.find(f=>f.time>=.3))
    for(let i=0;i<count;i++){
      assert.equal(distance(moving.players[i],frame.players[i])>0,i===count-1)
    }
    const token=last.room.reconnectionToken
    await last.room.leave(false)
    await until(()=>host.lobby().paused)
    const frozen=host.all.frame.at(-1).time
    const restored=await track(await client().reconnect(token),count-1,human,'NewName')
    await until(()=>!host.lobby().paused)
    assert.deepEqual(host.lobby().looks.at(-1),defaultLook(count-1))
    assert.deepEqual(host.lobby().nicknames,roster)
    assert.deepEqual((await until(()=>restored.lobby())).nicknames,roster)
    const resumed=await until(()=>host.all.frame.find(f=>f.time>frozen+.25))
    assert.deepEqual(await until(()=>restored.all.frame?.find(f=>f.time===resumed.time)),resumed)
    if(process.env.FULL==='1'&&count===4){
      const active=[...group.slice(0,-1),restored]
      const {ticket:hostTicket,...end}=await until(()=>host.all.end?.[0],(DURATION+15)*1000)
      assert.equal(end.time,DURATION)
      assert.equal(end.players.length,count)
      assert.notEqual(end.reel.moment,'start')
      assert.ok(end.reel.frames.length>1&&end.reel.frames.length<=33)
      assert.ok(end.reel.frames.every(f=>!f.reel&&!f.ticket))
      assert.equal(end.awards.length,count)
      assert.equal(new Set(end.awards.map(a=>a.title)).size,count)
      const tickets=new Set()
      for(const p of active){
        const {ticket,...result}=await until(()=>p.all.end?.[0])
        assert.deepEqual(result,end)
        assert.equal(typeof ticket,'string')
        tickets.add(ticket)
      }
      assert.ok(tickets.has(hostTicket))
      assert.equal(tickets.size,count)
      for(const p of active.slice(0,-1))p.ready()
      await until(()=>host.lobby().ready.slice(0,-1).every(Boolean))
      assert.equal(host.all.start.length,1)
      restored.ready()
      const next=await until(()=>host.all.start[1])
      assert.equal(next.time,-COUNTDOWN)
      assert.equal(next.awards,undefined)
      assert.equal(next.reel,undefined)
      assert.deepEqual(next.players.map(p=>p.score),[0,0,0,0])
      assert.equal(host.lobby().speed,1.5)
      assert.deepEqual(host.lobby().nicknames,roster)
      for(const p of active)assert.deepEqual(await until(()=>p.all.start?.[p===restored?0:1]),next)
    }
    await restored.room.leave()
    await until(()=>host.lobby().bots?.[count-1])
    assert.equal(host.all.left,undefined)
    assert.equal(host.lobby().nicknames[count-1],'CPU '+count)
    assert.equal(host.lobby().seats[count-1],false)
    await Promise.all(group.slice(0,-1).map(p=>p.room.leave()))
  }
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {Bot} from '../build/shared/bot.js'
import {DURATION} from '../build/shared/play.js'
import {Director} from '../build/shared/reel.js'

const street={nodes:[{x:-300,y:0},{x:300,y:0}],edges:[{a:0,b:1}],radius:225}
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
const run=(g,seconds)=>{for(let i=0;i<seconds*40&&!g.done;i++)g.step(.025)}
function place(p,x){
  Object.assign(p,{a:0,b:1,x,y:0,rest:0,moving:false,path:[]})
  return p
}
function setup(mode='chaos',count=2){
  const g=new Chase(street,seed(23),count,mode)
  g.time=0;g.nextHunt=200
  place(g.girls[0],-60);place(g.girls[1],60)
  for(const item of [...g.pieces,...g.prizes])item.rest=Infinity
  return g
}
function collect(g,kind,x=-60){
  Object.assign(g.prizes[0],{x,a:0,b:1,y:0,kind,rest:0})
  run(g,.025)
}

function offer(g,kind,x=-60){
  collect(g,kind,x)
  const seat=g.events.findLast(e=>e.what==='collect'&&e.power===kind).who
  g.input(seat,{type:'power'})
  assert.equal(g.events.at(-1).what,'power')
}

test('classic has no special powers and keeps a deterministic input stream',()=>{
  const implicit=new Chase(street,seed(17)),classic=new Chase(street,seed(17),2,'classic')
  assert.equal(classic.pieces.length,16)
  for(const game of [implicit,classic]){
    game.input(0,{type:'go',...game.crown})
    run(game,18)
  }
  assert.deepEqual(classic.frame(),implicit.frame())
  assert.equal(classic.frame().powers,undefined)
  assert.equal(classic.frame().team,undefined)
})

test('prizes wait in a per-runner queue until a deliberate press, preserving earlier frames',()=>{
  for(const mode of ['chaos','apocalypse']){
    const g=setup(mode)
    collect(g,'giant')
    collect(g,'clones')
    collect(g,'toot',60)
    run(g,1)
    const original=g.frame()
    assert.deepEqual(original.players.map(p=>p.queue),[['giant','clones'],['toot']])
    assert.deepEqual(original.players.map(p=>p.effects),[{},{}])
    assert.deepEqual(original.events.map(e=>e.what),['collect','collect','collect'])
    g.input(0,{type:'power',kind:'clones'})
    g.input(0,{type:'power'})
    assert.equal(g.girls[0].effects.giant,6)
    assert.deepEqual(g.girls[0].queue,['clones'])
    assert.equal(g.events.at(-1).power,'giant')
    g.input(1,{type:'power'})
    run(g,.025)
    g.input(0,{type:'power'})
    assert.deepEqual(g.frame().players.map(p=>p.queue),[[],[]])
    assert.deepEqual(g.events.filter(e=>e.what==='power').map(e=>[e.who,e.power]),[[0,'giant'],[1,'toot'],[0,'clones']])
    assert.deepEqual(original.players.map(p=>p.queue),[['giant','clones'],['toot']])
    assert.deepEqual(original.players.map(p=>p.effects),[{},{}])
  }
})

test('empty, stunned, pre-race and post-race presses never consume powers',()=>{
  const g=setup()
  g.input(0,{type:'power'})
  assert.deepEqual(g.events,[])
  collect(g,'giant')
  collect(g,'giant')
  const me=g.girls[0]
  g.time=-1
  g.input(0,{type:'power'})
  g.time=1;me.stun=.5
  g.input(0,{type:'power'})
  run(g,.5)
  assert.deepEqual(me.queue,['giant','giant'])
  assert.equal(me.effects.giant,undefined)
  g.input(0,{type:'power'})
  g.time=DURATION
  g.input(0,{type:'power'})
  assert.deepEqual(me.queue,['giant'])
  assert.equal(g.events.filter(e=>e.what==='power').length,1)
})

test('two, three and four runners get fewer prizes, with only team-safe choices in co-op',()=>{
  for(const count of [2,3,4])for(const mode of ['chaos','apocalypse']){
    const g=new Chase(street,seed(55),count,mode)
    const f=g.frame()
    assert.equal(f.powers.length,Math.ceil(1.5*count))
    const allowed=['toot','giant','vacuum','clones']
    if(mode==='chaos')allowed.push('chicken','bubble','banana')
    assert.ok(f.powers.every(p=>allowed.includes(p.kind)))
    assert.equal(f.players.length,count)
    assert.ok(f.players.every(p=>!p.queue.length))
  }
})

test('a fourth player can collect and use a power without affecting steering, Dash or other queues',()=>{
  const g=setup('chaos',4)
  const me=place(g.girls[3],120)
  collect(g,'clones',120)
  g.input(3,{type:'go',x:200,y:0})
  g.input(3,{type:'dash'})
  g.input(3,{type:'power'})
  run(g,.1)
  assert.ok(me.x>120&&me.burst>0)
  assert.equal(g.frame().doubles.length,3)
  assert.ok(g.frame().doubles.every(p=>p.seat===3))
  assert.ok(g.girls.every(p=>!p.queue.length))
  assert.deepEqual(g.events.map(e=>[e.what,e.who]),[['collect',3],['dash',3],['power',3]])
})

test('the computer activates a collected power through the same input as the player',()=>{
  const g=setup('apocalypse')
  collect(g,'clones',60)
  const bot=new Bot(g,1,seed(7)),input=g.input.bind(g),uses=[]
  g.input=(seat,move)=>{
    if(move.type==='power')uses.push([seat,g.girls[seat].queue[0]])
    input(seat,move)
  }
  for(let i=0;i<40;i++){bot.update(.025);g.step(.025)}
  assert.deepEqual(uses,[[1,'clones']])
  assert.equal(g.girls[1].queue.length,0)
  assert.equal(g.frame().doubles.length,3)
})

test('chicken slows rivals, bubble traps one, and banana skins trip everyone except their owner',()=>{
  const g=setup()
  offer(g,'chicken')
  assert.equal(g.frame().players[1].effects.chicken,5)
  assert.equal(g.frame().players[0].effects.chicken,undefined)
  g.girls[1].moving=true
  run(g,1)
  assert.ok(g.girls[1].x<60+g.speed)
  offer(g,'bubble')
  const x=g.girls[1].x
  run(g,3)
  assert.equal(g.girls[1].x,x)
  assert.equal(g.girls[1].effects.bubble,undefined)
  offer(g,'banana')
  run(g,.025)
  assert.equal(g.frame().peels.length,1)
  place(g.girls[1],-60)
  run(g,.025)
  assert.equal(g.frame().peels.length,0)
  assert.equal(g.girls[1].effects.spin,1.25)
  assert.equal(g.girls[0].stun,0)
})
test('one dash clears a whole banana trail and stops new drops from that power at every pace',()=>{
  for(let pace=5;pace<=15;pace++){
    const g=setup('chaos',3)
    g.setSpeed(pace/10)
    const [owner,rival,other]=g.girls
    place(owner,-150);place(rival,-166);place(other,150)
    offer(g,'banana',owner.x)
    owner.moving=true
    offer(g,'banana',other.x)
    run(g,3.9)
    const before=g.frame()
    assert.equal(before.peels.filter(p=>p.x<0).length,4)
    assert.equal(before.peels.filter(p=>p.x===150).length,1)
    g.input(1,{type:'dash'})
    run(g,1)
    assert.deepEqual(g.frame().peels,[{x:150,y:0}])
    assert.equal(owner.effects.banana,undefined)
    assert.ok(other.effects.banana>0)
    assert.equal(before.peels.length,5)
    run(g,1.5)
    assert.ok(!g.events.some(e=>e.what==='slip'))
    assert.ok(g.frame().peels.every(p=>p.x===150))
    // A separately saved banana still works.
    owner.queue.push('banana')
    g.input(0,{type:'power'})
    run(g,.025)
    assert.ok(g.frame().peels.some(p=>p.x<150))
  }
})
test('a buffered dash clears peels on the launch tick without affecting the owner’s own dash',()=>{
  const g=setup()
  offer(g,'banana')
  g.input(0,{type:'dash'})
  run(g,.025)
  assert.equal(g.frame().peels.length,1)
  const runner=place(g.girls[1],g.girls[0].x)
  runner.cooldown=.025
  g.input(1,{type:'dash'})
  run(g,.025)
  assert.ok(runner.burst>0)
  assert.equal(runner.stun,0)
  assert.deepEqual(g.frame().peels,[])
  assert.equal(g.girls[0].effects.banana,undefined)
})
test('turbo toot pushes sweets away, giants squash them and clones disperse',()=>{
  const g=setup()
  const sweet=place(g.pieces[0],-42)
  offer(g,'toot')
  assert.ok(sweet.x>-25)
  assert.ok(g.girls[0].moving)
  run(g,2.5)
  const before=g.frame().players[0].smashes
  place(g.girls[0],-60)
  place(sweet,-50)
  offer(g,'giant')
  run(g,.025)
  assert.equal(g.frame().players[0].smashes,before+1)
  offer(g,'clones')
  run(g,.5)
  const clones=g.frame().doubles
  assert.equal(clones.length,3)
  assert.equal(new Set(clones.map(p=>p.x)).size,3)
  run(g,7)
  assert.equal(g.frame().doubles.length,0)
})
test('the royal vacuum scoops up snacks and a loose crown, never an occupied one',()=>{
  const g=setup()
  place(g.girls[0],-45)
  place(g.pieces.find(p=>p.kind==='apple'),-2)
  offer(g,'vacuum',-45)
  run(g,.025)
  assert.equal(g.holder,0)
  assert.equal(g.girls[0].boost,4)
  place(g.girls[1],-12)
  offer(g,'vacuum',-12)
  run(g,.025)
  assert.equal(g.holder,0)
  run(g,25)
  assert.ok(g.frame().royal>=25)
  run(g,5)
  assert.equal(g.holder,-1)
  assert.equal(g.frame().royal,0)
})
test('replay snapshots retain exact effect times and early health when the game moves on',()=>{
  const g=setup('apocalypse')
  offer(g,'clones')
  const original=g.frame()
  const snapshot=JSON.parse(JSON.stringify(original))
  place(g.pieces[0],g.girls[0].x)
  run(g,8)
  assert.deepEqual(original,snapshot)
  assert.equal(original.players[0].effects.clones,7)
  assert.equal(g.frame().players[0].effects.clones,undefined)
  assert.ok(g.team.lives<original.team.lives)
  assert.equal(g.frame().doubles.length,0)
})
test('a bridge blocks peels, stomps and the vacuum even when the roads overlap',()=>{
  const map={nodes:[{x:-100,y:0},{x:100,y:0},{x:100,y:1},{x:-100,y:1}],
    edges:[{a:0,b:1},{a:1,b:2},{a:2,b:3}],radius:225}
  const g=new Chase(map,seed(3),2,'chaos')
  g.time=0;g.nextHunt=200
  for(const o of [...g.pieces,...g.prizes])o.rest=Infinity
  place(g.girls[0],0)
  const below={a:2,b:3,x:0,y:1,moving:false,rest:0,path:[]}
  Object.assign(g.girls[1],below)
  Object.assign(g.pieces[0],below)
  g.girls[1].immune=4
  offer(g,'banana',0)
  run(g,.025)
  assert.equal(g.girls[1].stun,0)
  g.input(1,{type:'dash'})
  run(g,.025)
  assert.equal(g.frame().peels.length,1)
  assert.ok(g.girls[0].effects.banana>0)
  g.girls[1].x=80
  Object.assign(g.pieces.find(o=>o.kind==='apple'),below)
  for(const kind of ['giant','vacuum'])offer(g,kind,0)
  run(g,.025)
  assert.equal(g.girls[0].boost,0)
  assert.equal(g.frame().players[0].smashes,0)
})

test('all four named sweets have stable slots, panic and charge reactions, and mini marshmallows',()=>{
  const g=setup()
  assert.deepEqual(g.frame().pieces.slice(0,4).map(o=>o.enemy),['baron','mallow','lol','donut'])
  const baron=place(g.pieces[0],-43)
  const lol=place(g.pieces[2],170)
  baron.moving=lol.moving=true
  const mallow=place(g.pieces[1],-57)
  g.input(0,{type:'dash'})
  run(g,.025)
  assert.ok(baron.panic)
  assert.ok(lol.charging)
  assert.ok(mallow.rest>0)
  assert.equal(g.frame().pieces.filter(p=>p.enemy==='mini'&&!p.hidden).length,2)
})

test('world events are distinct, announced in advance and removed when their timers expire',()=>{
  const kinds=['rain','frenzy','jelly','duck','tiny','disco','custard','peas','mirage','rush','pudding','rebellion','shrink','swap','boss']
  const seen=new Set()
  for(let i=0;i<100;i++){
    const {schedule}=new Chase(street,seed(i*823),2,'chaos')
    assert.equal(schedule.length,4)
    assert.equal(new Set(schedule.map(e=>e.kind)).size,4)
    for(const {starts,ends,kind} of schedule){
      seen.add(kind)
      if(kind==='mirage')assert.ok([30,60,90].includes(starts)&&ends===starts+6)
      else assert.ok(starts%30>4&&ends%30<25)
      if(kind==='rush')assert.equal(ends-starts,6)
    }
  }
  assert.deepEqual(seen,new Set(kinds))
  for(const kind of kinds){
    const g=setup()
    const shape=g.frame().pieces.map(p=>p.kind)
    const starts=kind==='mirage'?30:5,warning=kind==='mirage'?5:4
    g.time=starts-warning-1
    g.schedule=[{kind,starts,ends:starts+10}]
    run(g,.5)
    assert.equal(g.frame().event,undefined)
    run(g,.5)
    assert.equal(g.frame().event.kind,kind)
    assert.equal(g.active,undefined)
    run(g,warning)
    assert.equal(g.active,kind)
    const f=g.frame()
    assert.deepEqual(f.pieces.map(p=>p.kind),shape)
    if(kind==='frenzy')assert.equal(f.pieces.filter(p=>!p.hidden).length,20)
    if(kind==='duck')assert.ok(f.duck)
    if(kind==='pudding')assert.equal(f.rolling.length,1)
    if(kind==='peas')assert.equal(f.rolling.length,2)
    if(kind==='mirage')assert.ok(f.fakes.length>=2)
    if(kind==='custard')assert.ok(f.custard.length>=5)
    if(kind==='boss')assert.ok(f.bosses.length)
    if(kind==='rain'){
      assert.equal(f.rain.length,2)
      assert.ok(f.rain[0].impact>g.time)
      run(g,1.7)
      assert.ok(g.events.some(e=>e.what==='splat'))
    }
    if(kind==='tiny'){
      place(g.pieces[0],-50)
      run(g,.025)
      assert.equal(g.frame().players[0].smashes,1)
    }
    run(g,11)
    assert.equal(g.frame().event,undefined)
    assert.equal(g.frame().duck,undefined)
    for(const list of ['rolling','custard','fakes','bosses'])assert.ok(!g.frame()[list]?.length)
    assert.ok(!g.frame().rain.length)
  }
})

function surprise(kind){
  const g=setup()
  g.schedule=[{kind,starts:0,ends:10}]
  g.step(.025)
  return g
}
test('custard slows runners but dash bypasses it, sugar rush changes speed only',()=>{
  function speed(kind,burst=0){
    const g=surprise(kind),p=place(g.girls[0],-32)
    p.moving=true;p.burst=burst
    run(g,.125)
    assert.equal(g.time,.15)
    return (p.x+32)/.125
  }
  assert.ok(speed('custard')<speed('disco')*.5)
  assert.equal(speed('custard',1),speed('disco',1))
  assert.ok(speed('rush')>speed('disco')*1.5)
})
test('winking crowns pop without awarding time, the giant crown is easier to grab',()=>{
  const g=setup()
  g.schedule=[{kind:'mirage',starts:30,ends:36}]
  g.time=24
  run(g,6)
  const f=g.frame()
  place(g.girls[0],f.fakes[0].x)
  run(g,.25)
  assert.equal(g.holder,-1)
  assert.equal(g.frame().fakes.length,f.fakes.length-1)
  assert.deepEqual(g.events.at(-1).at,f.fakes[0])
  assert.equal(g.events.at(-1).what,'fake')
  place(g.girls[0],f.crown.x)
  g.step(.025)
  assert.equal(g.holder,0)
  const tiny=surprise('shrink')
  place(tiny.girls[0],tiny.crown.x+9)
  tiny.step(.025)
  assert.equal(tiny.holder,0)
})
test('giant peas and rebellious vegetables squash sweets, pudding spins runners, frightened sweets flee and can be caught',()=>{
  const peas=surprise('peas')
  const sweet=place(peas.pieces[0],peas.rolling[0].x)
  peas.step(.025)
  assert.ok(sweet.rest>0)
  const veg=surprise('rebellion')
  const carrot=place(veg.pieces.find(p=>p.kind==='carrot'),0)
  const victim=place(veg.pieces[0],18)
  veg.nextHunt=0
  run(veg,.75)
  assert.ok(carrot.x>0&&victim.rest>0)
  for(const dash of [0,1]){
    const pud=surprise('pudding')
    place(pud.girls[0],pud.rolling[0].x).burst=dash
    pud.step(.025)
    assert.equal(!!pud.girls[0].effects.spin,!dash)
  }
  const swap=surprise('swap')
  const scared=place(swap.pieces[0],-45)
  swap.step(.025)
  assert.ok(scared.panic&&scared.x>-45)
  place(swap.girls[0],scared.x)
  swap.step(.025)
  assert.equal(swap.frame().players[0].smashes,1)
  assert.equal(swap.girls[0].stun,0)
})
test('later waves get bounded street surprises away from boss waves',()=>{
  const g=setup('apocalypse')
  for(let wave=1;wave<=25;wave++){
    g.time=(wave-1)*30+11
    g.step(.025)
    assert.equal(!!g.event,wave>=6&&wave%2===0&&wave%5!==0)
    assert.ok(g.schedule.length<=1)
    if(g.event)assert.ok(['rain','jelly','duck','disco','custard','rush','pudding'].includes(g.event.kind))
  }
})

test('replays distinguish a runaway pudding from chocolate rain and celebrate a jelly rescue',()=>{
  for(const [kind,moment] of [['pudding','pudding'],['duck','duck'],['rain','splat']]){
    const f=surprise(kind).frame(),d=new Director()
    d.capture({...f,events:[{id:1,what:'splat',who:0}]})
    assert.equal(d.clip.moment,moment)
  }
  const d=new Director(),f=setup('apocalypse').frame()
  f.team.cheer={who:1,other:0,kind:'Jelly Rescue'}
  d.capture(f)
  d.capture({...f,time:.1})
  assert.equal(d.clip.moment,'jellyRescue')
  assert.equal(d.clip.focus,1)
  assert.equal(d.clip.at,0)
})

test('shared hearts, team healing, no crown, no friendly fire and a final result on early defeat',()=>{
  const g=setup('apocalypse')
  assert.equal(g.team.lives,5)
  place(g.girls[0],0);place(g.girls[1],0)
  place(g.pieces[0],0);place(g.pieces[1],0)
  run(g,.025)
  assert.equal(g.team.lives,4)
  assert.equal(g.holder,-1)
  assert.equal(g.frame().players[0].score,0)
  assert.ok(g.prizes.every(p=>!['chicken','bubble','banana'].includes(p.kind)))
  for(const o of g.pieces.filter(p=>!p.enemy).slice(0,6))place(o,0)
  g.input(1,{type:'dash'})
  run(g,.025)
  // One runner filled the meter. It waits for the other runner to help.
  assert.equal(g.team.snacks,8)
  assert.equal(g.team.lives,4)
  assert.deepEqual(g.team.helpers,[1])
  g.girls[0].stun=0
  place(g.girls[0],-35)
  place(g.pieces.find(p=>p.kind==='apple'),-35)
  run(g,.025)
  assert.equal(g.team.lives,5)
  assert.ok(g.events.some(e=>e.what==='heal'))
  assert.equal(g.frame().players[1].smashes,1)
  run(g,4)
  g.team.lives=1
  place(g.girls[0],0)
  g.girls[0].shield=0
  place(g.pieces[0],0)
  run(g,1)
  const end=g.frame()
  assert.ok(g.time<DURATION&&g.done&&end.done)
  assert.equal(end.team.lives,0)
  assert.equal(end.awards.length,2)
  g.input(0,{type:'dash'});run(g,1)
  assert.deepEqual(g.frame(),end)
})
test('endless waves reuse a fixed pool past two minutes, and the bot helps a solo runner',()=>{
  const g=new Chase(street,seed(1),2,'apocalypse')
  const bot=new Bot(g,1,seed(43))
  const shape=g.frame().pieces.map(p=>p.kind)
  g.time=0
  g.nextDamage=Infinity
  for(let tick=0;tick<12000;tick++){
    bot.update(.025);g.step(.025)
    assert.equal(g.jump,0)
    assert.equal(g.landing,undefined)
    const wave=1+Math.floor((tick+1)/1200)
    assert.equal(g.team.wave,wave)
    if(tick%1200===0)assert.deepEqual(g.frame().pieces.map(p=>p.kind),shape)
  }
  assert.equal(g.done,false)
  assert.equal(g.time,300)
  assert.equal(g.team.wave,11)
  assert.equal(g.holder,-1)
  assert.ok(g.highlights[1].metres>100&&g.highlights[1].count.smash>0)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Chase} from '../build/server/simulation.js'
import {Bot} from '../build/shared/bot.js'
import {waveAt,wavePace,hurtDelay,waveBosses,waveGoal,wavePopulation,bossHealth} from '../build/shared/survival.js'

const street={nodes:[{x:-300,y:0},{x:300,y:0}],edges:[{a:0,b:1}],radius:225}
const seed=n=>()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
const run=(g,s)=>{for(let tick=0;tick<40*s&&!g.done;tick++)g.step(.025)}
function place(p,x){
  return Object.assign(p,{a:0,b:1,x,y:0,rest:0,moving:false,path:[]})
}
function game(count=2,mode='apocalypse'){
  const g=new Chase(street,seed(20),count,mode)
  g.time=0;g.nextHunt=Infinity
  place(g.girls[0],-95);place(g.girls[1],95)
  for(const item of [...g.pieces,...g.prizes])item.rest=Infinity
  return g
}
function jump(g,wave){
  g.time=(wave-1)*30-.025
  run(g,.025)
  assert.equal(g.team.wave,wave)
}

test('wave clock keeps running past two minutes, ends only with the last heart and resets on restart',()=>{
  for(const count of [2,3,4]){
    const g=game(count)
    assert.equal(g.team.lives,5)
    assert.equal(g.team.max,6+count)
    const slots=g.pieces.length
    jump(g,2)
    run(g,1.95)
    assert.ok(g.pieces.filter(p=>p.enemy).every(p=>p.rest>0))
    run(g,.8)
    assert.equal(g.pieces.filter(p=>p.enemy&&!p.rest).length,count+4)
    jump(g,201)
    assert.equal(g.done,false)
    assert.equal(g.jump,0)
    assert.equal(g.frame().awards,undefined)
    assert.equal(g.pieces.length,slots)
    assert.equal(g.team.goal,waveGoal(201,count))
    assert.ok(g.team.goal>8)
    g.girls[0].cooldown=.125
    g.input(0,{type:'dash'})
    run(g,.125)
    assert.equal(g.girls[0].burst,1.5)
    g.team.lives=1
    place(g.pieces[0],g.girls[1].x)
    run(g,.025)
    const final=g.frame()
    assert.ok(final.done)
    assert.equal(final.team.lives,0)
    assert.equal(final.awards.length,count)
    assert.ok(final.time>6000)
    g.step(.025)
    assert.deepEqual(g.frame(),final)
    assert.equal(game(count).team.wave,1)
  }
  for(const wave of [1,5,10,20,100,1000]){
    assert.equal(waveAt(wave*30),wave+1)
    assert.ok(wavePace(wave+1)>wavePace(wave))
    assert.ok(hurtDelay(wave+1)<hurtDelay(wave))
    assert.ok(wavePace(wave)<2&&hurtDelay(wave)>.8)
  }
})

test('a High Five boosts both runners once per crossing, then Heroic Rescue gives extra heart energy',()=>{
  const g=game()
  const [a,b]=g.girls
  place(a,-3).moving=true;place(b,3).moving=true
  run(g,.025)
  assert.equal(g.team.cheer.kind,'High Five')
  assert.equal(g.team.cheer.points,2)
  assert.deepEqual(g.team.helpers,[0,1])
  assert.deepEqual(g.frame().team.energy.map(e=>[e.who,e.amount]),[[0,1],[1,1]])
  assert.equal(a.boost,2.5)
  assert.equal(b.boost,2.5)
  run(g,3)
  assert.equal(a.boost,0)
  assert.equal(b.boost,0)
  assert.equal(g.team.cheer,undefined)
  g.team.lives--
  const before=g.frame()
  place(g.pieces[0],a.x)
  g.input(0,{type:'dash'})
  assert.equal(g.team.cheer.kind,'Heroic Rescue')
  assert.deepEqual(g.team.rescues,[1,0])
  assert.deepEqual(before.team.rescues,[0,0])
  assert.equal(before.team.energy,undefined)
  assert.deepEqual(g.frame().team.energy.map(e=>[e.who,e.amount]),[[0,2],[0,2]])
  assert.equal(g.team.snacks,6)
  assert.equal(g.team.lives,4)
  assert.equal(g.frame().players[0].smashes,1)
})

function trapped(){
  const g=game()
  g.time=35;g.team.wave=2
  place(g.girls[0],0);place(g.girls[1],20)
  place(g.pieces[0],0)
  run(g,.025)
  assert.deepEqual(g.team.jelly,{seat:0,until:39.025})
  assert.equal(g.girls[0].stun,4)
  return g
}
test('a friend can Dash through jelly, the CPU helps, and the trap never lasts over four seconds',()=>{
  const g=trapped()
  const old=g.frame()
  const bot=new Bot(g,1,seed(15))
  for(let i=0;i<40;i++){bot.update(.025);g.step(.025)}
  assert.equal(g.team.jelly,undefined)
  assert.equal(g.team.cheer.kind,'Jelly Rescue')
  assert.deepEqual(g.team.rescues,[0,1])
  assert.equal(g.girls[0].stun,0)
  assert.ok(g.girls[0].immune>0)
  assert.equal(g.team.snacks,0)
  assert.equal(g.team.lives,5)
  assert.equal(g.team.heartsEarned,1)
  assert.equal(g.team.cheer.healed,true)
  assert.equal(g.frame().team.energy,undefined)
  assert.equal(old.team.lives,4)
  assert.equal(old.team.jelly.seat,0)
  const alone=trapped()
  run(alone,4)
  assert.equal(alone.team.jelly,undefined)
  assert.equal(alone.girls[0].stun,0)
  assert.equal(alone.team.lives,4)
})

test('one player can fill a heart but a second helper must finish it, even on the next wave',()=>{
  for(const count of [2,3,4]){
    const g=game(count)
    for(let i=0;i<10;i++)g.restore(0,2,g.girls[0])
    const before=g.frame().team
    assert.equal(before.snacks,8)
    assert.equal(before.energy.length,4)
    assert.equal(before.lives,5)
    assert.deepEqual(before.helpers,[0])
    jump(g,2)
    g.restore(count-1,1,g.girls[count-1])
    assert.equal(g.team.lives,6)
    assert.equal(g.team.snacks,1)
    assert.deepEqual(g.team.helpers,[count-1])
    assert.deepEqual(g.team.healed.helpers,[0,count-1])
    assert.deepEqual(before.helpers,[0])
    assert.equal(before.lives,5)
    for(let i=0;i<8;i++)g.restore(count-1,1,g.girls[count-1])
    assert.equal(g.team.lives,6)
  }
})

test('solo requires the human and a partner on each meter, even when both CPUs contribute',async()=>{
  const {recordedRace}=await import('../build/shared/record.js')
  for(const seat of [0,1]){
    const {match:g}=recordedRace(street,seat,29,'apocalypse')
    assert.equal(g.team.solo,seat)
    for(let i=0;i<8;i++){
      const other=i%2?2:1-seat
      g.restore(other,2,g.girls[other])
    }
    assert.equal(g.team.snacks,8)
    assert.equal(g.team.lives,5)
    g.restore(seat,1,g.girls[seat])
    assert.equal(g.team.lives,6)
    assert.deepEqual(g.team.helpers,[seat])
    assert.equal(g.team.heartsEarned,1)
  }
})

test('with friends CPUs earn points but it takes two people to finish a refill',()=>{
  for(const seats of [[0,1],[0,2,3],[1,3]]){
    const g=game(seats.length===2&&seats[0]===0?3:4)
    const cpu=g.seats.find(i=>!seats.includes(i))
    g.team.people=seats
    for(let i=0;i<4;i++)g.restore(cpu,2,g.girls[cpu])
    assert.equal(g.team.snacks,8)
    g.restore(seats[0],1,g.girls[seats[0]])
    g.cheer('High Five',cpu,g.girls[cpu],seats[0])
    assert.equal(g.team.lives,5)
    g.restore(seats.at(-1),1,g.girls[seats.at(-1)])
    assert.deepEqual(g.team.healed.helpers,[seats[0],seats.at(-1)])
    assert.equal(g.team.lives,6)
    assert.equal(g.team.snacks,1)
    assert.equal(g.team.heartsEarned,1)
  }
})

test('a High Five is a two-person contribution and cannot be farmed by standing together',()=>{
  const g=game(3)
  const [a,b,c]=g.girls
  place(a,-2).moving=true;place(b,2).moving=true;place(c,100)
  g.team.snacks=6;g.team.helpers=[0]
  g.teamStep()
  assert.equal(g.team.lives,6)
  assert.equal(g.team.snacks,0)
  assert.deepEqual(g.team.helpers,[])
  assert.equal(g.team.cheer.points,2)
  g.teamStep()
  assert.equal(g.team.snacks,0)
  place(b,50).moving=true;g.teamStep()
  place(b,2).moving=true;g.teamStep()
  assert.equal(g.team.snacks,0)
  g.time=9;g.teamStep()
  assert.equal(g.team.snacks,0)
  place(b,50).moving=true;g.teamStep()
  place(b,2).moving=true;g.teamStep()
  assert.equal(g.team.snacks,2)
})

test('jelly rescue refunds once, preserves a partial meter and cannot overfill, revive or rescue late',()=>{
  for(const scenario of ['normal','full','out','late']){
    const g=trapped()
    const t=g.team
    t.snacks=3;t.helpers=[0]
    if(scenario==='full'){t.lives=t.max-1}
    if(scenario==='out')t.lives=0
    if(scenario==='late')g.time=t.jelly.until
    place(g.girls[1],g.girls[0].x)
    g.crackJelly(1);g.crackJelly(1)
    assert.equal(t.lives,({normal:5,full:t.max,out:0,late:4})[scenario])
    assert.equal(t.heartsEarned??0,scenario==='late'||scenario==='out'?0:1)
    assert.equal(t.snacks,scenario==='full'?0:3)
    assert.deepEqual(t.helpers,scenario==='full'?[]:[0])
    assert.equal(t.rescues[1],t.heartsEarned??0)
  }
})

test('shields still intercept a sweet and a distant teammate never causes a jelly trap',()=>{
  const g=game()
  g.time=35;g.team.wave=2
  g.girls[0].shield=7
  place(g.pieces[0],g.girls[0].x)
  run(g,.025)
  assert.equal(g.team.lives,5)
  assert.equal(g.girls[0].immune,2.4)
  assert.equal(g.girls[0].shield,0)
  run(g,2.5)
  place(g.pieces[1],g.girls[0].x)
  run(g,.025)
  assert.equal(g.team.jelly,undefined)
  assert.equal(g.girls[0].stun,.8)
  assert.equal(g.team.lives,4)
})

test('boss warnings follow the actual lane, an attack cannot hit twice, Double Trouble splits the Count',()=>{
  const g=game()
  jump(g,5)
  const old=g.frame()
  const preview=old.bosses[0]
  assert.equal(preview.kind,'count')
  assert.equal(preview.warning,2)
  assert.equal(preview.hp,3)
  assert.equal(preview.lane[0].x,preview.x)
  assert.ok(preview.lane.every(p=>p.y===0))
  run(g,1.95)
  assert.equal(g.frame().bosses[0].x,preview.x)
  run(g,.1)
  assert.ok(g.frame().bosses[0].charge)
  const b=g.bosses[0]
  place(g.girls[0],b.x)
  g.input(0,{type:'dash'})
  run(g,.025)
  assert.equal(b.hp,2)
  place(g.girls[1],b.x)
  g.input(1,{type:'dash'})
  assert.equal(g.team.cheer.kind,'Double Trouble')
  assert.equal(g.team.bossesBeaten,1)
  const children=g.frame().bosses
  assert.equal(children.length,2)
  assert.ok(children.every(c=>c.mini&&c.hp===1))
  assert.equal(preview.hp,3)
  jump(g,6)
  assert.equal(g.frame().bosses,undefined)
})

test('later bosses come in pairs, ice slows unprotected runners, and encounters clear at wave end',()=>{
  const g=game(4)
  jump(g,10)
  assert.deepEqual(g.frame().bosses.map(b=>b.kind),['donut','jelly'])
  jump(g,15)
  assert.ok(g.bosses.some(b=>b.boss==='ice'))
  g.nextDamage=Infinity
  run(g,5)
  assert.ok(g.frame().ice.length>0&&g.ice.length<=8)
  const ice=g.ice.at(-1)
  const p=place(g.girls[0],ice.x)
  p.moving=true
  run(g,.025)
  assert.ok(Math.abs(p.x-ice.x)<.7*g.speed*.025)
  jump(g,16)
  assert.equal(g.frame().bosses,undefined)
  assert.equal(g.frame().ice,undefined)
  assert.equal(waveBosses(5000).length,2)
})

test('an occasional Chaos boss uses its own event window and never creates team hearts',()=>{
  const g=game(2,'chaos')
  g.schedule=[{kind:'boss',starts:71,ends:83}]
  g.time=70.975
  run(g,.025)
  assert.equal(g.team,undefined)
  assert.equal(g.frame().bosses[0].warning,1.5)
  assert.equal(g.frame().bosses[0].hp,2)
  const b=g.bosses[0]
  place(g.girls[0],b.x)
  g.input(0,{type:'dash'})
  assert.equal(g.frame().bosses[0].assist,undefined)
  place(g.girls[1],b.x)
  g.input(1,{type:'dash'})
  assert.equal(g.team,undefined)
  run(g,12)
  assert.equal(g.frame().bosses,undefined)
  assert.equal(g.done,false)
})

test('wave previews match population and boss health for every team size',()=>{
  for(const count of [2,3,4]){
    const g=new Chase(street,seed(50),count,'apocalypse')
    // Count slots in the coming pack before a rolling doughnut can hit one.
    const active=()=>g.pieces.filter(p=>p.enemy&&Number.isFinite(p.rest)).length
    assert.equal(active(),wavePopulation(1,count))
    assert.equal(active(),4)
    for(const wave of [2,3,4,5,10,15,30,60]){
      jump(g,wave)
      for(const b of g.bosses)assert.equal(b.max,bossHealth(wave,count))
      assert.equal(active(),wavePopulation(wave,count))
    }
  }
})

test('a defeated boss grants a full heart on top of meter healing, with no bonus for minis',()=>{
  const g=game()
  jump(g,5)
  g.team.lives=4;g.team.snacks=5
  const boss=g.bosses[0]
  for(const p of g.girls)place(p,boss.x)
  g.input(0,{type:'dash'})
  const before=g.frame()
  assert.deepEqual(before.bosses[0].assist,{seat:0,until:121.5})
  g.input(1,{type:'dash'})
  const frame=g.frame()
  assert.equal(frame.team.lives,6)
  assert.equal(frame.team.snacks,1)
  assert.deepEqual(frame.team.energy.map(e=>[e.who,e.amount,e.until]),[[0,2,121.1],[1,2,121.1]])
  assert.deepEqual(frame.team.defeats.map(e=>[e.kind,e.who,e.healed,e.x,e.y,e.until]),
    [['count',1,true,boss.x,boss.y,123]])
  assert.equal(before.team.defeats,undefined)
  assert.equal(before.team.energy.length,1)
  assert.equal(g.bosses.length,2)
  for(const [i,b] of g.bosses.entries())place(g.girls[i],b.x)
  run(g,.025)
  assert.equal(g.bosses.length,0)
  assert.equal(g.team.bossesBeaten,1)
  assert.equal(g.team.defeats.length,1)
  assert.equal(g.team.lives,6)
  assert.equal(g.team.snacks,5)
  run(g,1.2)
  assert.equal(g.frame().team.energy,undefined)
  assert.equal(g.frame().team.defeats.length,1)
  run(g,1.8)
  assert.equal(g.frame().team.defeats,undefined)
  assert.equal(frame.team.defeats.length,1)
  assert.equal(frame.team.energy.length,2)
})

test('simultaneous defeats grant one bonus each up to the cap and report only actual gains',()=>{
  for(const missing of [0,1,2,4]){
    const g=game()
    jump(g,10)
    g.team.lives=g.team.max-missing
    for(const b of g.bosses)place(b,0)
    for(const [i,p] of g.girls.entries()){
      place(p,0)
      g.input(i,{type:'dash'})
    }
    const t=g.frame().team
    assert.equal(t.bossesBeaten,2)
    assert.equal(t.lives,Math.min(t.max,t.max-missing+2))
    assert.equal(t.snacks,missing>2?8:0)
    assert.deepEqual(t.defeats.map(e=>[e.kind,e.healed]),[['donut',missing>=1],['jelly',missing>=2]])
    const ids=[...(t.energy??[]),...t.defeats].map(e=>e.id)
    assert.equal(new Set(ids).size,ids.length)
    if(!missing)assert.equal(t.energy,undefined)
  }
})

test('food gains stay distinct on the same tick and expire without changing earlier frames',()=>{
  const g=game()
  g.team.lives--
  const food=g.pieces.filter(p=>!p.enemy)
  place(food[0],g.girls[0].x)
  place(food[1],g.girls[1].x)
  run(g,.025)
  const snapshot=g.frame().team
  assert.deepEqual(snapshot.energy.map(q=>[q.who,q.amount,q.until]),[[0,1,1.125],[1,1,1.125]])
  assert.ok(snapshot.energy[0].id<snapshot.energy[1].id)
  run(g,1.1)
  assert.equal(g.frame().team.energy,undefined)
  assert.equal(snapshot.energy.length,2)
})

test('Double Trouble lasts exactly 1.5 seconds and only a different runner’s Dash qualifies',()=>{
  for(const elapsed of [1.5,1.525]){
    const g=game()
    jump(g,5)
    const b=g.bosses[0]
    place(g.girls[0],b.x)
    g.input(0,{type:'dash'})
    const old=g.frame()
    run(g,elapsed)
    assert.equal(b.hp,2)
    assert.equal(!!g.frame().bosses[0].assist,elapsed===1.5)
    place(g.girls[1],b.x)
    g.input(1,{type:'dash'})
    assert.equal(g.team.bossesBeaten,elapsed===1.5?1:0)
    assert.equal(old.bosses[0].assist.seat,0)
    assert.equal(old.bosses[0].hp,2)
  }
  const g=game(3)
  jump(g,5)
  const b=g.bosses[0]
  place(g.girls[0],b.x)
  g.input(0,{type:'dash'})
  place(g.girls[1],b.x).effects.giant=3
  run(g,.025)
  assert.equal(b.hp,2)
  assert.equal(g.frame().bosses[0].assist.seat,0)
  place(g.girls[2],b.x)
  g.input(2,{type:'dash'})
  assert.equal(g.team.bossesBeaten,1)
  assert.equal(g.team.cheer.kind,'Double Trouble')
})

test('CPU joins Double Trouble against the right boss of a pair',()=>{
  const g=game()
  jump(g,10)
  const [donut,jelly]=g.bosses
  place(donut,-15);place(jelly,24)
  place(g.girls[0],24);place(g.girls[1],0)
  const bot=new Bot(g,1,seed(30))
  g.input(0,{type:'dash'})
  for(let i=0;i<40;i++){bot.update(.025);g.step(.025)}
  assert.equal(g.team.cheer.kind,'Double Trouble')
  assert.equal(g.team.bossesBeaten,1)
  assert.equal(g.team.defeats[0].kind,'jelly')
  assert.equal(donut.hp,donut.max)
})

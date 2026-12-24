import {test} from 'node:test'
import assert from 'node:assert/strict'
import {example} from '../build/server/maps.js'
import {recordedRace,replay,validRun} from '../build/shared/record.js'
import {DURATION,COUNTDOWN} from '../build/shared/play.js'
import {displayName} from '../build/shared/scores.js'
import {stamp,restore,readTicket,finishTicket} from '../build/server/rankings.js'

test('one short public nickname accepts accented letters and rejects contacts and markup',()=>{
  assert.equal(displayName(' Éloïse '),'Éloïse')
  assert.equal(displayName('紫兎'),'紫兎')
  assert.equal(displayName('Lion-7'),'Lion-7')
  for(const value of [undefined,null,'','1234','abc1234','First Last','a@b.com','www.site','<b>','reallyverylongname'])assert.equal(displayName(value),'')
})
test('the exact map can be opened across sessions, altered map contents fail',async()=>{
  const town=await example(),id=stamp(town)
  const copy=JSON.parse(JSON.stringify(town))
  assert.deepEqual(restore({town:copy,stamp:id}),town)
  copy.nodes[0].x+=1
  assert.throws(()=>restore({town:copy,stamp:id}))
  assert.throws(()=>restore({town}))
})
test('multiplayer score tickets bind one result to the correct category',()=>{
  const ticket=finishTicket(4098,4)
  const row=readTicket(ticket)
  assert.equal(row.points,4098)
  assert.equal(row.mode,4)
  assert.notEqual(readTicket(finishTicket(4098,4)).id,row.id)
  assert.equal(readTicket(ticket.replace('.4098.','.5098.')),undefined)
  assert.equal(readTicket(ticket.replace('.4.','.2.')),undefined)
  assert.equal(readTicket(null),undefined)
})
test('recording validation bounds duration, controls and map path work',()=>{
  const rec={seed:785,seat:0,moves:[]}
  for(const moves of [[[10,{type:'turn',x:Infinity,y:3}]],[[4920,{type:'dash'}]],[[12,{type:'dash'}],[9,{type:'dash'}]],Array.from({length:1201},()=>[0,{type:'go',x:2,y:1}])]){
    assert.equal(validRun({...rec,moves}),false)
  }
  assert.equal(validRun({...rec,seat:3}),false)
  assert.equal(validRun({...rec,moves:[[0,{type:'dash'}]]}),true)
})
test('checking a recorded solo race reproduces time against the same computer',async()=>{
  const town=await example(),seed=587926
  const {match,step}=recordedRace(town,1,seed)
  const moves=[]
  for(let i=0;i<(DURATION+COUNTDOWN)*40;i++){
    if(i%107===0||i%203===0){
      const m=i%107===0?{type:'go',x:match.crown.x,y:match.crown.y}:{type:'dash'}
      match.input(1,m);moves.push([i,m])
    }
    step()
  }
  const points=Math.round(match.frame().players[1].score*100)
  assert.ok(points>0)
  assert.equal(await replay(town,{seat:1,seed,moves}),points)
})

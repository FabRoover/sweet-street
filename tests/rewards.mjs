import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
const root=fileURLToPath(new URL('..',import.meta.url))
const {outputFiles}=await build({stdin:{contents:`export * from './src/maths-pass'
  export * from './src/rewards';export * from './shared/look'`,resolveDir:root},
  bundle:true,write:false,format:'iife',globalName:'game'})
function setup(){
  const db=new Map(),localStorage={getItem:k=>db.get(k)??null,removeItem:k=>db.delete(k),setItem:(k,v)=>db.set(k,v)}
  const open=()=>runInNewContext(outputFiles[0].text+'\ngame',{localStorage})
  return {db,localStorage,open,...open()}
}
const pass=(date,pupil='Clara')=>({date,pupil,perfect:false,best:false})

test('the quiz owner gets the reward on a real finish, including across tabs or a restart',()=>{
  const api=setup()
  assert.equal(api.awardGame(undefined,'chaos',50),undefined)
  api.earnPass('Eloise',145,true,true)
  const abandoned=api.onGameFinish('Eloise')
  const reopened=api.open()
  assert.equal(reopened.readRewards('Eloise').games,0)
  assert.equal(reopened.onGameFinish('Clara')(),undefined)
  const finish=reopened.onGameFinish('Eloise')
  const proof=finish()
  assert.ok(proof.perfect&&proof.best)
  const result=reopened.awardGame(proof,'chaos',0)
  assert.equal(result.total,12+4+4+6)
  assert.equal(result.unlocks[0].id,'frog')
  assert.equal(abandoned(),undefined)
  assert.equal(finish(),undefined)
  assert.equal(api.awardGame(proof,'chaos',25),undefined)
  assert.equal(api.readRewards('Clara').stars,0)
  assert.equal(api.readRewards('Eloise').games,1)
  assert.equal(api.readRewards('Eloise').stars,result.total)
  api.earnPass('Clara',146)
  assert.equal(api.awardGame(api.open().onGameFinish('Clara')(),'chaos',0).total,18)
})

test('each mode pays every medal crossed exactly once, even if a child skips straight to diamond',()=>{
  for(const mode of ['chaos','apocalypse']){
    const api=setup()
    const cap=api.medalGoals[mode][3]
    const first=api.awardGame(pass(1),mode,cap)
    assert.equal(first.total,12+6+10+15+25)
    assert.deepEqual(Array.from(first.unlocks,g=>g.id),['frog','toast','butterfly'])
    assert.equal(api.awardGame(pass(2),mode,cap).total,12)
    assert.equal(api.awardGame(pass(3),mode,cap-1).total,12)
    assert.equal(api.awardGame(pass(4),mode,cap+1).total,17)
    assert.equal(api.readRewards('Clara').best[mode],cap+1)
  }
})

test('daily variety pays on different modes, follows the London day and never resets earned gifts',()=>{
  const api=setup()
  assert.notEqual(api.rewardDay(Date.parse('2026-07-10T22:59:59Z')),api.rewardDay(Date.parse('2026-07-10T23:00:00Z')))
  assert.equal(api.awardGame(pass(1),'chaos',0,'A').total,18)
  assert.equal(api.awardGame(pass(2),'chaos',0,'A').total,12)
  assert.equal(api.awardGame(pass(3),'chaos',0,'A').total,12)
  assert.equal(api.awardGame(pass(4),'apocalypse',1,'A').total,41)
  assert.equal(api.awardGame(pass(5),'apocalypse',1,'A').total,12)
  const next=api.awardGame(pass(6),'chaos',0,'B')
  assert.equal(next.total,12)
  assert.equal(next.data.today.length,1)
  assert.equal(next.data.stars,107)
})

test('retiring a game keeps stars, clothes and current records without blocking the daily bonus',()=>{
  const api=setup()
  api.db.set('street.rewards.1.Clara',JSON.stringify({
    stars:100,games:5,worn:{head:'frog'},today:['ducks'],day:'A',best:{ducks:15,chaos:27}
  }))
  const data=api.readRewards('Clara')
  assert.equal(data.stars,100)
  assert.equal(data.games,5)
  assert.equal(data.worn.head,'frog')
  assert.deepEqual({...data.best},{chaos:27,apocalypse:-1})
  assert.equal(data.today.length,0)
  assert.equal(api.awardGame(pass(1),'chaos',10,'A').total,12)
  assert.equal(api.awardGame(pass(2),'apocalypse',1,'A').total,41)
  assert.equal(api.open().readRewards('Clara').stars,153)
})

test('each gift unlocks once, previews never spend stars and dressing leaves room looks unchanged',()=>{
  const api=setup()
  assert.equal(api.gifts.length,40)
  assert.equal(new Set(api.collection.map(g=>g.id)).size,api.collection.length)
  let i=0
  for(const g of api.gifts){
    assert.equal(api.progress(g.stars-1).next,g)
    assert.equal(api.progress(g.stars-1).remaining,1)
    assert.equal(api.progress(g.stars).level,++i+1)
    assert.equal(api.progress(g.stars).percent,0)
    assert.ok(!api.equip('Eloise',g).worn[g.slot])
  }
  const end=api.gifts.at(-1).stars
  assert.equal(api.progress(end+100).level,42)
  assert.equal(api.progress(end+120).remaining,80)
  api.db.set('street.rewards.1.Clara',JSON.stringify({stars:end}))
  for(const g of api.collection){
    assert.equal(api.equip('Clara',g).worn[g.slot],g.id)
  }
  const {worn,stars}=api.open().readRewards('Clara')
  assert.equal(stars,end)
  assert.equal(Object.keys(worn).length,6)
  const base=api.defaultLook(1),key=api.lookKey(base)
  const copy=api.dress(base,worn)
  assert.equal(copy.headpiece,'dragon')
  assert.equal(copy.footwear,'springs')
  assert.equal(copy.backpiece,'phoenix')
  assert.equal(api.cleanLook(copy),null)
  assert.equal(api.lookKey(base),key)
  assert.equal(api.equip('Clara',api.byId('dragon'),true).worn.head,undefined)
  assert.equal(api.readRewards('Eloise').stars,0)
})

test('bad storage never equips a locked gift, and write failures preserve session progress',()=>{
  const api=setup()
  const k='street.rewards.1.Clara'
  for(const bad of ['null','{','{"stars":-3,"worn":{"head":"dragon","back":"frog","suit":"<script>"}}']){
    api.db.set(k,bad)
    assert.equal(api.readRewards('Clara').stars,0)
    assert.equal(Object.keys(api.readRewards('Clara').worn).length,0)
  }
  const write=api.localStorage.setItem
  api.localStorage.setItem=()=>{throw Error('quota')}
  api.awardGame(pass(1),'chaos',0)
  assert.equal(api.temporaryRewards('Clara'),true)
  assert.equal(api.equip('Clara',api.byId('frog')).worn.head,'frog')
  api.localStorage.setItem=write
  api.awardGame(pass(2),'chaos',0)
  assert.equal(api.open().readRewards('Clara').worn.head,'frog')
  assert.equal(api.open().readRewards('Clara').stars,30)
})

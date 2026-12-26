import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/maths-round.ts',import.meta.url))],
  bundle:true,write:false,format:'iife',globalName:'maths'
})
const load=(localStorage,now=()=>123456789)=>runInNewContext(outputFiles[0].text+'\nmaths',{localStorage,Date:{now}})
const {MathsRound}=load()
const factors=[3,4,5,6,7,8,9,12]
const seed=n=>()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)

for(const [pupil,goal] of [['Clara',3],['Eloise',5]])test(pupil+' needs '+goal+' in a row, including after a mistake at any position',()=>{
  const seen=new Set(),divisions=new Set()
  for(let trial=0;trial<300;trial++){
    const round=new MathsRound(pupil,seed(trial*71))
    const recent=[]
    function check(){
      const {left,right,op,answer}=round.question
      assert.ok(op==='×'||pupil==='Eloise'&&op==='÷')
      assert.equal(answer,op==='×'?left*right:left/right)
      const a=op==='×'?left:answer
      assert.ok(factors.includes(a)&&factors.includes(right))
      seen.add(a);seen.add(right)
      const fact=[a,right].sort().join(',')
      assert.ok(!recent.includes(fact),'the same fact was repeated within five questions')
      recent.push(fact)
      if(recent.length>4)recent.shift()
    }
    for(let n=0;n<trial%goal;n++){
      check()
      assert.ok(round.answer(round.question.answer))
    }
    check()
    assert.equal(round.answer(round.question.answer+1),false)
    assert.equal(round.mistakes,1)
    const ops=[]
    for(let n=0;n<goal;n++){
      assert.equal(round.done,false)
      assert.equal(round.streak,n)
      check()
      ops.push(round.question.op)
      assert.equal(round.answer(round.question.answer),true)
    }
    divisions.add(ops.filter(op=>op==='÷').length)
    if(pupil==='Eloise'){
      assert.notEqual(ops[0],ops[1])
      assert.notEqual(ops[2],ops[3])
    }
    assert.ok(round.done)
    const last=round.question
    assert.equal(round.answer(last.answer),false)
    assert.equal(round.answer(-1),false)
    assert.equal(round.question,last)
    assert.equal(round.streak,goal)
    assert.equal(round.mistakes,1)
  }
  assert.deepEqual(seen,new Set(factors))
  assert.deepEqual(divisions,new Set(pupil==='Clara'?[0]:[2,3]))
})

test('constant draws terminate, even after repeated retries',()=>{
  for(const value of [0,.5,.99999999]){
    const round=new MathsRound('Eloise',()=>value)
    for(let i=0;i<50;i++)assert.equal(round.answer(0),false)
    assert.equal(round.mistakes,50)
    for(let i=0;i<5;i++)round.answer(round.question.answer)
    assert.ok(round.done)
  }
})

function storage(){
  const data=new Map()
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
}
const scores=(api,pupil='Clara')=>Array.from(api.timesFor(pupil),t=>t.ms)

test('Clara’s old five-answer runs stay readable and only three-answer times count towards her new best',()=>{
  const device=storage(),api=load(device)
  const original=JSON.stringify([{date:100,ms:7000},{date:200,ms:6000}])
  device.setItem('street.maths.1.Clara',original)
  device.setItem('street.maths.1.Eloise',original)
  assert.deepEqual(scores(api),[])
  assert.deepEqual(scores(api,'Eloise'),[6000,7000])
  assert.equal(api.archivedTimes('Eloise').length,0)
  const result=api.saveTime('Clara',9000)
  assert.equal(result.best,true)
  assert.equal(result.rank,1)
  assert.equal(result.previous,undefined)
  assert.deepEqual(scores(load(device)),[9000])
  assert.equal(device.getItem('street.maths.1.Clara'),original)
  assert.deepEqual(Array.from(load(device).archivedTimes('Clara'),t=>t.ms),[6000,7000])
  assert.equal(load(device).saveTime('Eloise',8000).rank,3)
})

test('ties share a rank, faster times win and separate profiles keep every attempt across tabs and reloads',()=>{
  const device=storage(),a=load(device),b=load(device)
  const first=a.saveTime('Clara',12000.2)
  assert.equal(first.rank,1)
  assert.equal(first.best,true)
  assert.equal(first.saved,true)
  assert.equal(first.previous,undefined)
  const tie=b.saveTime('Clara',12000)
  assert.equal(tie.rank,1)
  assert.equal(tie.best,false)
  assert.equal(tie.previous,12000)
  const slower=a.saveTime('Clara',12500)
  assert.equal(slower.rank,3)
  const faster=a.saveTime('Clara',10700)
  assert.equal(faster.rank,1)
  assert.equal(faster.previous,12000)
  assert.equal(faster.best,true)
  assert.equal(faster.times[0],faster.entry)
  assert.deepEqual(scores(b),[10700,12000,12000,12500])
  assert.equal(b.saveTime('Eloise',18000).best,true)
  assert.equal(device.data.size,2)
  assert.deepEqual(scores(a,'Eloise'),[18000])
  assert.deepEqual(scores(load(storage())),[])
  for(let i=0;i<120;i++)b.saveTime('Clara',20000+i)
  assert.equal(scores(load(device)).length,124)
})

test('corrupt entries are ignored, malformed storage recovers and invalid times never become records',()=>{
  const device=storage(),api=load(device)
  api.saveTime('Eloise',5000)
  const key=[...device.data.keys()][0]
  device.data.set(key,JSON.stringify([null,0,{},...['4000',-1,0,2.3].map(ms=>({ms,date:30})),
    {ms:20,date:'bad'},{ms:25,date:9e15},{ms:10000,date:200},{ms:9000,date:100}]))
  assert.deepEqual(scores(api,'Eloise'),[9000,10000])
  for(const invalid of [0,-1,NaN,Infinity])assert.throws(()=>api.saveTime('Eloise',invalid),/positive time/)
  for(const invalid of ['{','{}','null']){
    device.data.set(key,invalid)
    assert.deepEqual(scores(api,'Eloise'),[])
    assert.equal(api.saveTime('Eloise',10700).saved,true)
    assert.deepEqual(scores(load(device),'Eloise'),[10700])
  }
})

test('blocked storage preserves session ranks and retries failed writes without losing or duplicating results',()=>{
  const session=load()
  assert.equal(session.saveTime('Clara',9500).saved,false)
  assert.equal(session.saveTime('Clara',11000).rank,2)
  assert.deepEqual(scores(session),[9500,11000])
  assert.deepEqual(scores(session,'Eloise'),[])
  const device=storage(),api=load(device)
  const {setItem,getItem}=device
  api.saveTime('Clara',10000)
  device.getItem=()=>{throw Error('Permission denied')}
  const next=api.saveTime('Clara',10100)
  assert.equal(next.saved,false)
  assert.equal(next.previous,10000)
  device.getItem=getItem
  assert.deepEqual(scores(load(device)),[10000])
  device.setItem=()=>{throw Error('No space')}
  const best=api.saveTime('Clara',9000)
  assert.equal(best.saved,false)
  best.entry.ms=1
  assert.deepEqual(scores(api),[9000,10000,10100])
  device.setItem=setItem
  assert.equal(api.saveTime('Clara',9200).saved,true)
  assert.deepEqual(scores(load(device)),[9000,9200,10000,10100])
})

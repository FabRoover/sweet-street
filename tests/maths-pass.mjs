import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/maths-pass.ts',import.meta.url))],
  bundle:true,write:false,format:'iife',globalName:'maths'
})
function device(){
  const data=new Map()
  const localStorage={
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }
  const open=()=>runInNewContext(outputFiles[0].text+'\nmaths',{localStorage})
  return {open,localStorage}
}

for(const pupil of ['Clara','Eloise'])test(pupil+' keeps one pass across interrupted games and reloads until results',()=>{
  const {open,localStorage}=device()
  const first=open()
  localStorage.setItem('street.maths.1.'+pupil,'[{"ms":789,"date":123}]')
  assert.equal(first.passFor(pupil),undefined)
  first.earnPass(pupil,1234)
  const pass=first.passFor(pupil)
  assert.ok(pass)
  assert.equal(first.passFor(pupil==='Clara'?'Eloise':'Clara'),undefined)
  first.onGameFinish(pupil) // abandoned before results
  const retry=open()
  assert.equal(retry.passFor(pupil),pass)
  const finish=retry.onGameFinish(pupil)
  assert.equal(retry.passFor(pupil),pass)
  finish()
  assert.equal(open().passFor(pupil),undefined)
  assert.equal(first.passFor(pupil),undefined)
  assert.equal(localStorage.getItem('street.maths.1.'+pupil),'[{"ms":789,"date":123}]')
})

test('old or duplicate results cannot spend a new pass, including after a profile change',()=>{
  const {open}=device()
  const a=open(),b=open()
  const unprotected=a.onGameFinish()
  a.earnPass('Clara',101)
  unprotected()
  assert.ok(a.passFor('Clara'))
  const old=a.onGameFinish('Clara')
  b.onGameFinish('Clara')()
  b.earnPass('Clara',102)
  old()
  assert.ok(b.passFor('Clara'))
  b.clearPass()
  assert.equal(a.passFor('Clara'),undefined)
  b.earnPass('Eloise',103)
  old()
  assert.ok(b.passFor('Eloise'))
  assert.equal(a.passFor('Clara'),undefined)
})

test('invalid and old-length passes stay locked and a failed write still unlocks this session',()=>{
  const {open,localStorage}=device()
  const a=open()
  for(const bad of ['Eloise.5.101','Clara.4.101','Eloise.4.','Eloise.4.NaN','Eloise.4.0']){
    localStorage.setItem('street.maths.pass',bad)
    assert.equal(a.passFor('Eloise'),undefined)
    assert.equal(a.passFor('Clara'),undefined)
  }
  localStorage.setItem=()=>{throw Error('storage unavailable')}
  a.earnPass('Eloise',123)
  assert.ok(a.passFor('Eloise'))
  assert.equal(open().passFor('Eloise'),undefined)
  a.onGameFinish('Eloise')()
  assert.equal(a.passFor('Eloise'),undefined)
})

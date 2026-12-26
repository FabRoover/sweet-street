import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/maths-profile.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
})
const {enrolment,newProfile,saveProfile,unlock}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('maths setup is local, protected before changes and independent of each player’s times',async t=>{
  const stored=new Map([['street.maths.1.Clara','[]']])
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)
  }})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage})
  assert.equal(enrolment(),undefined)
  const code='2905'
  const a=await newProfile('Eloise',code)
  const b=await newProfile('Eloise',code)
  assert.notEqual(a.salt,b.salt)
  assert.notEqual(a.check,b.check)
  saveProfile(a)
  assert.deepEqual(Object.keys(enrolment()).sort(),['check','pupil','salt'])
  assert.equal(enrolment().pupil,'Eloise')
  assert.equal(typeof await unlock(a,'0102'),'string')
  assert.deepEqual(await unlock(enrolment(),code),a)
  const now=Date.now()
  t.mock.method(Date,'now',()=>now)
  for(let i=0;i<5;i++)assert.equal(typeof await unlock(enrolment(),'9914'),'string')
  assert.match(await unlock(enrolment(),code),/30s/)
  Date.now.mock.mockImplementation(()=>now+30001)
  const allowed=await unlock(enrolment(),code)
  assert.deepEqual(allowed,a)
  saveProfile({...allowed,pupil:'Clara'})
  assert.equal(enrolment().pupil,'Clara')
  assert.equal(typeof await unlock(a,code),'string')
  saveProfile()
  assert.equal(enrolment(),undefined)
  assert.equal(stored.get('street.maths.1.Clara'),'[]')
})

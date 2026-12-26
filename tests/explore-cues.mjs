import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{contents:"export * from './src/invites'; export * from './src/explore-cues'",resolveDir:fileURLToPath(new URL('../',import.meta.url))},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {roomInvite,invitedRoom,travelCall,travelHint,travelReward,directions}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('WhatsApp and native sharing carry just the private room link, with a manual fallback',()=>{
  const link=roomInvite('https://game.example','/sweet-street/?address=private#name','Z7W2PQ')
  assert.equal(link.url,'https://game.example/sweet-street/?join=Z7W2PQ')
  const whatsapp=new URL(link.whatsapp)
  assert.equal(whatsapp.origin,'https://wa.me')
  assert.equal(whatsapp.searchParams.get('text'),link.text+'\n'+link.url)
  assert.equal(invitedRoom(new URL(link.url)),'Z7W2PQ')
  assert.equal(invitedRoom(new URL('https://game.example/#join=z7w2pq')),'Z7W2PQ')
  assert.equal(invitedRoom(new URL('https://game.example/?join=oops')),'')
  assert.equal(invitedRoom(new URL('https://game.example/?place=abc')),undefined)
})
test('all ten travel mechanics direct a player to the right reward while it is available',()=>{
  assert.deepEqual(Object.values(directions).flat().sort((a,b)=>a-b),Array.from({length:24},(_,i)=>i))
  const frame={time:41,mode:'chaos'}
  for(const [kind,text] of Object.entries({chest:/2 powers/,zone:/double time/,picnic:/heal/,escape:/Dash/,infestation:/green arrow/,gold:/5 points/,gather:/collect the berries/})){
    const f={...frame,trip:{kind,starts:40,ends:53,warningUntil:46}}
    assert.equal(travelCall(f,0).cue,kind)
    assert.match(travelHint(f),text)
    assert.equal(travelCall({...f,time:50},0),undefined)
  }
  assert.equal(travelCall({...frame,landing:{},jump:7,jumpWarning:7},1).cue,'jump')
  const flock={poolBonus:[[true],[false]]}
  assert.equal(travelCall({time:5,flock},0).cue,'pool')
  assert.equal(travelCall({time:5,flock},1),undefined)
  assert.equal(travelCall({time:5,flock:{poolBonus:[[false]]}},0),undefined)
  const t={...frame,trip:{kind:'landmark',starts:40,ends:53}}
  assert.equal(travelCall(t,0).cue,'chaos')
  assert.equal(travelCall({...t,flock},0).cue,'ducks')
  assert.equal(travelCall({...t,team:{lives:2,max:3}},0).cue,'heal')
  assert.equal(travelCall({...t,team:{lives:3,max:3}},0).cue,'speed')
  assert.match(travelReward(t,{points:2},'You'),/2 crown seconds/)
  assert.equal(travelCall({...t,done:true},0),undefined)
})

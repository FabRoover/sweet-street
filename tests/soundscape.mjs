import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/soundscape.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'
})
const {soundscape}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
const board={radius:100,water:[],parks:[],buildings:[]}
const all=rect(-100,-100,200,200)

test('an absent map, a plain legacy map and an invalid elevation survey use city sounds',()=>{
  assert.equal(soundscape(),'city')
  assert.equal(soundscape(board),'city')
  assert.equal(soundscape({...board,scenery:{terrain:{size:2,heights:[0,90,NaN,50]}}}),'city')
})

test('water follows visible area, preserving dry islands and separate inland lakes',()=>{
  const shore=rect(-100,-100,20,200)
  assert.equal(soundscape({...board,water:[shore,shore]}),'city')
  const island={...board,water:[all],waterHoles:{0:[rect(-95,-95,190,190)]},parks:[all]}
  assert.equal(soundscape(island),'park')
  assert.equal(soundscape({...island,water:[all,rect(-50,-50,100,100)]}),'water')
  assert.equal(soundscape({...board,water:[rect(-900,-100,810,200)]}),'city')
})

test('a winding shoreline counts only the area it covers, regardless of direction',()=>{
  const bay=[{x:-100,y:-100},{x:100,y:-100},{x:100,y:-90},{x:-90,y:-90},{x:-90,y:100},{x:-100,y:100}]
  assert.equal(soundscape({...board,water:[bay]}),'city')
  const coast=[{x:-100,y:-100},{x:100,y:100},{x:-100,y:100}]
  assert.equal(soundscape({...board,water:[coast]}),'water')
  assert.equal(soundscape({...board,water:[coast.reverse()]}),'water')
})

test('a sustained climb matters more than elevation, one bad sample or a small pond',()=>{
  const heights=Array.from({length:25},(_,i)=>1000+10*(i%5))
  const hill={...board,scenery:{terrain:{size:5,heights}},parks:[all],water:[rect(-20,-20,40,40)]}
  const original=structuredClone(hill)
  assert.equal(soundscape(hill),'hills')
  assert.deepEqual(hill,original)
  assert.equal(soundscape({...hill,radius:500}),'city')
  assert.equal(soundscape({...hill,water:[all]}),'water')
  heights.fill(1000)
  heights[4]=1800
  assert.equal(soundscape(hill),'park')
})

test('mapped parks, lawns and groves share coverage but avoid roofs and respect holes',()=>{
  const west=rect(-100,-100,40,200),east=rect(60,-100,40,200)
  const green={...board,parks:[west],scenery:{lawns:[[west]],groves:[[west]]}}
  assert.equal(soundscape(green),'city')
  assert.equal(soundscape({...green,parks:[east]}),'park')
  assert.equal(soundscape({...board,scenery:{groves:[[all,rect(-90,-90,180,180)]]}}),'city')
  const roof={...board,buildings:[all],scenery:{lawns:[[all]]}}
  assert.equal(soundscape(roof),'city')
  assert.equal(soundscape({...roof,buildings:[rect(-100,-100,120,200)]}),'city')
  assert.equal(soundscape({...roof,buildingInfo:[{holes:[rect(-80,-80,160,160)]}]}),'park')
})

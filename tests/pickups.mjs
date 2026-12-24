import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {fromScreen} from '../build/shared/play.js'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/pickups.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node',
})
const {pickupLayout,tappedPickup}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const town=(x,y,height)=>({
  nodes:[],edges:[],
  buildings:[[fromScreen(x,y),fromScreen(x+12,y),fromScreen(x+12,y+13),fromScreen(x,y+13)]],
  buildingInfo:[{height}]
})
const prize={x:0,y:0,kind:'vacuum',hidden:false}
const frame={time:8,powers:[prize]}
const pin={x:192,y:355}
const layout=(town,p=pin,hud=[],height=.7)=>pickupLayout(town,frame,()=>p,4,height,390,844,hud,true)[0]

test('only a foreground roof overlapping the badge lifts it, including a corner over the label',()=>{
  const open=layout(town(-6,-16,30))
  const corner=layout(town(5,4,25))
  assert.equal(open.leader,false)
  assert.equal(corner.leader,true)
  assert.ok(corner.y+corner.h < pin.y-30)
  assert.equal(layout(town(5,4,25),pin,[],.23).leader,false)
})

test('a tall building keeps its pointer short, tappable at both ends and tied to the original pickup',()=>{
  const icon=layout(town(-6,4,330))
  assert.equal(icon.leader,true)
  assert.ok(pin.y-icon.y-icon.h<=icon.h*2)
  assert.equal(tappedPickup([icon],frame,icon),prize)
  assert.equal(tappedPickup([icon],frame,pin),prize)
  for(const change of [{hidden:true},{x:1},{kind:'giant'}]){
    assert.equal(tappedPickup([icon],{powers:[{...prize,...change}]},icon),undefined)
  }
})

test('near a screen edge the badge clears the scoreboard without moving its pin',()=>{
  const at={x:12,y:79}
  const icon=layout(town(-6,4,170),at,[{x:195,y:35,w:195,h:35}])
  assert.deepEqual(icon.pin,at)
  assert.ok(icon.x>=icon.w&&icon.y-icon.h>=70)
  assert.equal(tappedPickup([icon],frame,icon),prize)
})

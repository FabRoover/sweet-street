import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {Stride} from './stride'
    export {makeFigure} from './figures'
    export {guest} from './parade'`},
  bundle:true,write:false,format:'esm',platform:'node',
  banner:{js:'const matchMedia=()=>({matches:false});'},
})
const {Stride,makeFigure,guest}=await import(
  'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const point=x=>({x,y:0})

test('repeated renders and a reversal between room updates keep runners and sweets in stride',()=>{
  for(const hz of [60,90,120]){
    const stride=new Stride(point(0))
    assert.equal(stride.sample(point(0),0,16,false),0)
    // Returning through the last sampled coordinate can look like a stop.
    for(const [time,x] of [[.05,.13],[.1,.26],[.25,.26],[.3,.13],[.35,0]]){
      for(let i=0;i<hz/10;i++){
        const weight=stride.sample(point(x),time,1000/hz,false)
        if(time>.05)assert.equal(weight,1)
      }
    }
    assert.equal(stride.sample(point(0),.4,16,false),1)
    const slowing=stride.sample(point(0),.46,16,false)
    assert.ok(slowing>0&&slowing<1)
    assert.equal(stride.sample(point(0),.54,80,false),0)
  }
})

test('countdowns, stuns, reappearances and rewinds clear the walking pose',()=>{
  for(const [time,reset] of [[0,false],[1.1,true],[.8,false]]){
    const stride=new Stride(point(0))
    assert.ok(stride.sample(point(2),1,16,false)>0)
    assert.equal(stride.sample(point(0),time,16,reset),0)
    assert.equal(stride.sample(point(0),time+.05,16,false),0)
  }
})

test('both runners and both basic sweets blend their idle and running poses',()=>{
  for(const kind of ['curl','bob','choco','candy']){
    const fig=makeFigure(kind)
    const pose=weight=>{
      fig.animate(.11,weight)
      return fig.group.children[kind==='curl'||kind==='bob'?0:1].rotation.x
    }
    const rest=pose(0),run=pose(1)
    assert.notEqual(run,rest,kind)
    assert.ok(Math.abs(pose(.5)-(run+rest)/2)<1e-6,kind)
  }
})

test('changing speed or panicking cannot flip a doughnut or jump a marching step',()=>{
  const donut=guest('donut'),mallow=guest('mallow')
  const wheel=donut.group.children[0].children[0],leg=mallow.group.children[1]
  for(let i=0;i<120;i++){
    const before=wheel.rotation.z,previous=leg.rotation.x
    for(const model of [donut,mallow])model.animate(87+i/120,i<90?1:0,i>=50&&i<70,i>=10&&i<40)
    if(i===0)continue
    assert.ok(wheel.rotation.z>before&&wheel.rotation.z-before<=13/120+1e-8)
    if(i<90)assert.ok(Math.abs(leg.rotation.x-previous)<=1.03*24/120+1e-8)
  }
})

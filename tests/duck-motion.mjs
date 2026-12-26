import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {DuckGuide,flockWindows} from './duck-view'
    export {DuckFlock} from './duck-flock'
    export {Group,Matrix4} from 'three'`},
  bundle:true,write:false,format:'esm',platform:'node',
  plugins:[{name:'omit-hud',setup(b){
    b.onResolve({filter:/feedback$/},()=>({path:'feedback',namespace:'mock'}))
    b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export function defenceBadge(){}'}))
  }}]
})
const {DuckGuide,flockWindows,DuckFlock,Group,Matrix4}=await import(
  'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const duck=(id,x,road=5,facing=3.12)=>({id,x,y:0,road,facing})
const snapshot=(time,loose,lines=[])=>({time,flock:{loose,lines,pools:[]}})

test('loose and following ducklings advance between 20 Hz snapshots, including turns',()=>{
  for(const hz of [60,120]){
    const guide=new DuckGuide()
    let prior=guide.frame(snapshot(0,[duck(0,0)],[[duck(1,0)]]),0).flock
    for(let i=1;i<=8;i++){
      const raw=snapshot(i/20,[duck(0,.2*i,6,-3.12)],[[duck(1,i,6,-3.12)]])
      const before=structuredClone(raw)
      for(let j=0;j<hz/20;j++){
        const shown=guide.frame(raw,1000/hz).flock
        for(const [a,b,goal] of [[prior.loose[0],shown.loose[0],.2*i],
          [prior.lines[0][0],shown.lines[0][0],i]]){
          assert.ok(b.x>a.x&&b.x<goal)
          assert.equal(b.road,6)
          assert.ok(Math.abs(a.facing-b.facing)<.05,'shortest turn across ±π')
        }
        prior=shown
      }
      assert.deepEqual(raw,before)
    }
  }
})

test('ducklings keep their own poses when reordered and reset on pickup, delivery and rewind',()=>{
  const guide=new DuckGuide()
  guide.frame(snapshot(1,[duck(0,0),duck(1,4)]),16)
  const next=guide.frame(snapshot(1.05,[duck(1,5),duck(0,1)]),16).flock
  assert.ok(next.loose[0].x>4&&next.loose[1].x<1)
  for(const f of [snapshot(1.1,[],[[duck(0,2),duck(1,3)]]),
    snapshot(1.15,[],[[],[duck(0,4),duck(1,5)]]),
    snapshot(1.2,[duck(0,3),duck(1,6)]),snapshot(1.25,[duck(0,80),duck(1,70)]),
    snapshot(0,[duck(0,79),duck(1,69)])]){
    assert.deepEqual(guide.frame(f,16),f)
  }
})

test('building cutouts and tap targets follow the visible duck, aiming at its current race position',()=>{
  const guide=new DuckGuide()
  const pair=(time,x)=>snapshot(time,[duck(0,x),duck(1,5-x)].map(d=>({...d,gold:true})))
  guide.frame(pair(0,0),10)
  const raw=pair(.05,5).flock
  const shown=guide.frame({time:.05,flock:raw},10).flock
  const project=(p,h=0)=>({x:100+p.x*10,y:100+p.y*10-h*4})
  const windows=flockWindows(shown,project,4,1,390,844)
  const root=new Group(),models=new DuckFlock(root),matrix=new Matrix4()
  models.draw(shown,()=>0,1,2,project,390,844,4)
  const birds=root.children[0].children.at(-1)
  for(const [i,d] of shown.loose.entries()){
    birds.getMatrixAt(i,matrix)
    assert.ok(Math.abs(windows[i].at.x-matrix.elements[12])<1e-5)
    assert.equal(windows[i].at.y,matrix.elements[14])
    assert.equal(guide.tap(project(d,3),raw,project,false,4),raw.loose[i])
    assert.equal(guide.tap(project(d),raw,project,true,4),raw.loose[i])
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('..',import.meta.url)),contents:`
    export {architecture,landmarkHeight} from './src/architecture'
    export {joinLandmarkParts} from './src/join-landmarks'
    export {District} from './src/town-geometry'
    export {buildings} from './src/buildings'`},
  write:false,bundle:true,platform:'node',format:'esm'
})
const {architecture,joinLandmarkParts,landmarkHeight,District,buildings}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const circle=(x,y,r,n=10)=>Array.from({length:n},(_,i)=>({
  x:x+r*Math.cos(i*2*Math.PI/n),y:y+r*Math.sin(i*2*Math.PI/n)}))
const rect=(x,y,w,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:x+a*w/2,y:y+b*d/2}))
const setup=(kind='place_of_worship',height=5)=>{
  const t={radius:180,nodes:[{x:0,y:65},{x:80,y:65}],edges:[{a:0,b:1}],
    landmarks:[{x:2,y:8,kind,building:0,name:'Unnamed'}],
    buildings:[rect(0,0,88,102)],buildingInfo:[{height,kind,landmark:0}]}
  const add=(ring,info)=>{t.buildingInfo.push(info);return t.buildings.push(ring)-1}
  return {t,add}
}
const tops=t=>t.buildings.map((_,i)=>architecture(t,i))
function render(t){
  const world=new District()
  buildings(world,t)
  let peak=0
  for(const m of world.finish().children){
    const {index,attributes:{position,color}}=m.geometry
    assert.ok(index.array.every(i=>i<position.count))
    assert.ok(position.array.every(Number.isFinite)&&color.array.every(Number.isFinite))
    if(m.userData.building&&position.count){
      assert.ok(m.userData.occluder)
      for(let i=0;i<position.count;i++)peak=Math.max(peak,position.getY(i))
    }
  }
  return peak
}

test('detached spires are reconstructed on unnamed saved maps, independent of pin and polygon order',()=>{
  for(const turn of [0,.61,1.39]){
    const {t,add}=setup()
    for(const x of [-28,-10,10,28])add(circle(x,15,3.7),{height:82})
    for(const [height,r] of [[65,12],[80,10],[98,8],[114,5]])add(circle(0,-13,r),{height})
    const tip=add(rect(0,-13,1,2),{base:119,height:120})
    for(const r of t.buildings){
      if(turn)r.reverse()
      for(const p of r)Object.assign(p,{x:p.x*Math.cos(turn)-p.y*Math.sin(turn)-35,y:p.x*Math.sin(turn)+p.y*Math.cos(turn)+22})
    }
    const raw=structuredClone(t),view=joinLandmarkParts(t)
    assert.notEqual(view,t)
    assert.equal(joinLandmarkParts(view),view)
    assert.equal(view.edges,t.edges)
    assert.equal(view.nodes,t.nodes)
    const profiles=tops(view)
    assert.ok(profiles[0].detail.hallHeight>14)
    assert.equal(profiles.filter(p=>p.detail.spire).length,5)
    assert.ok(profiles.some(p=>p.detail.taper))
    assert.equal(profiles[tip].detail.stem,114)
    assert.equal(landmarkHeight(view,view.landmarks[0]),120)
    assert.equal(render(view),120)
    assert.deepEqual(t,raw)
  }
})
test('explicit roofs and exposed heights separate spires and domes from towers supporting them',()=>{
  const {t,add}=setup('mosque',31)
  for(let j=0;j<6;j++)add(circle(-30+j*12,17,5),{height:40})
  add(circle(0,-10,14),{height:47})
  add(circle(0,-10,13),{height:66})
  const flat=add(circle(28,-13,5),{height:45,roofShape:'flat'})
  const pyramid=add(circle(-30,-13,5),{height:100,roofShape:'pyramidal',roofRise:54})
  const view=joinLandmarkParts(t),p=tops(view)
  assert.equal(p.filter(b=>b.form==='dome').length,7)
  for(const b of p.slice(1,7))assert.ok(b.eave>31&&b.eave<40)
  assert.equal(p[7].form,'flat')
  assert.equal(p[flat].form,'flat')
  assert.equal(p[pyramid].eave,46)
  assert.equal(p[0].top,31)
  assert.equal(render(view),100)
})
test('no absorption across courtyards, adjacent buildings, conflicting identities or surveys',()=>{
  const {t,add}=setup('church',16)
  t.buildingInfo[0].holes=[rect(0,0,23,23)]
  for(const x of [-20,20])add(circle(x,12,4),{height:26})
  add(circle(0,0,6),{height:51})
  add(circle(46,10,8),{height:63})
  for(const [i,b] of [{levels:12},{kind:'office'},{material:'glass'},{group:17},{name:'School'},{survey:{height:70}}].entries())
    add(circle(i*10-23,-25,4),{height:65,...b})
  const view=joinLandmarkParts(t)
  assert.equal(view.buildingInfo[1].group,0)
  assert.equal(view.buildingInfo[2].group,0)
  for(let i=3;i<t.buildings.length;i++)assert.equal(view.buildingInfo[i],t.buildingInfo[i])
  add(rect(0,0,79,92),{height:13,kind:'museum'})
  assert.equal(joinLandmarkParts({...t}).buildingInfo[1].group,undefined)
})
test('modern high rises, isolated pieces and industrial stacks do not get inferred sacred architecture',()=>{
  for(const kind of ['hotel','office','apartments','industrial','attraction','commercial']){
    const {t,add}=setup(kind)
    for(const x of [-26,-10,10,26])add(circle(x,0,6),{height:121})
    assert.equal(joinLandmarkParts(t),t)
    for(const p of tops(t).slice(1))assert.equal(p.style,'standard')
  }
  const {t,add}=setup()
  add(circle(4,6,5),{height:87})
  assert.equal(joinLandmarkParts(t),t)
})
test('a civic cap must be supported, while measured roofs and ordinary high rises retain priority',()=>{
  const {t,add}=setup('town_hall',25)
  t.buildingInfo[0].group=0
  for(const [base,height,width] of [[25,38,31],[38,45,29],[45,60,27]])
    add(circle(0,0,width/2,16),{base,height,group:0,kind:'town_hall'})
  add(circle(25,0,9),{base:43,height:51,group:0,kind:'town_hall'})
  const p=tops(t)
  assert.deepEqual(p.map(a=>a.form),['flat','flat','flat','dome','flat'])
  assert.equal(render(t),60)
})
test('unlabelled slender structures stay solid, while towers with real floors keep them',()=>{
  const {t,add}=setup('office')
  add(circle(66,10,2.6),{height:70})
  add(circle(77,10,2.6),{height:70,levels:20})
  add(circle(88,10,2.6),{height:70,roofShape:'pyramidal',roofRise:8})
  const p=tops(t)
  assert.ok(p[1].detail.shaft)
  assert.ok(!p[2].detail?.shaft)
  assert.equal(p[2].levels,20)
  assert.equal(p[3].eave,62)
  assert.ok(p[3].detail.shaft)
})

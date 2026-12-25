import assert from 'node:assert/strict'
import test from 'node:test'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({stdin:{
  resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {bossFigure} from './boss-figures'
    export {BossStage} from './boss-stage'
    export * from './boss-layout'
    export {hazardWindows} from './actor-windows'
    export {Box3,Group,Vector3} from 'three'
    export {TILT} from '../shared/play'
  `},bundle:true,platform:'node',format:'esm',write:false})
const {bossFigure,BossStage,bossBar,bossBounds,bossRadius,bossScale,bossLift,onBoss,hazardWindows,Box3,Group,Vector3,TILT}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

test('all four bosses have animated, lit 3D bodies with shared geometry',()=>{
  for(const kind of ['count','donut','jelly','ice']){
    const {group,pose}=bossFigure(kind),copy=bossFigure(kind).group
    const rest=group.children[0].rotation.x
    pose(.34,true)
    assert.notEqual(group.children[0].rotation.x,rest)
    const size=new Box3().setFromObject(group,true).getSize(new Vector3())
    assert.ok(size.x>1&&size.y>.8&&size.z>.45,kind)
    const parts=g=>{
      const list=[]
      g.traverse(o=>{if(o.isMesh)list.push(o)})
      return list
    }
    const meshes=parts(group),twins=parts(copy)
    assert.ok(meshes.length>=4)
    for(const [i,m] of meshes.entries()){
      assert.ok(m.material.isMeshStandardMaterial&&m.material.vertexColors)
      assert.equal(m.geometry,twins[i].geometry)
      assert.equal(m.material,meshes[0].material)
    }
  }
})

test('split bosses reuse their rigs, follow street height and clear hit flashes and shadows',()=>{
  const layer=new Group(),stage=new BossStage(layer)
  const b={x:12,y:7,road:1,kind:'count'}
  const draw=(bosses,still=false)=>stage.draw({bosses,time:4},4,(_x,_y,road)=>road*8,still)
  draw([b])
  const actor=layer.getObjectByName('boss count'),scale=actor.scale.x
  const body=actor.children[0],mesh=body.children[0],plain=mesh.material
  assert.equal(scale,bossRadius(4)*bossScale/4)
  assert.equal(actor.position.y,8+bossLift*bossRadius(4)/4/Math.cos(TILT))
  draw([{...b,mini:true,blink:1},{...b,mini:true,x:18}])
  assert.equal(layer.children.filter(o=>o.visible).length,4)
  assert.ok(Math.abs(actor.scale.x/scale-.57)<1e-6)
  assert.notEqual(mesh.material,plain)
  draw([])
  assert.ok(layer.children.every(o=>!o.visible))
  draw([b],true)
  assert.equal(layer.children.length,4)
  assert.equal(layer.children.filter(o=>o.visible).length,2)
  assert.equal(mesh.material,plain)
  assert.ok(actor.visible&&actor.scale.x===scale&&body.rotation.z===0)
})

test('boss taps and cutouts follow the bigger silhouette and health clears the runner',()=>{
  const p={x:195,y:505},b={...p,kind:'donut'}
  for(const scale of [2,4,7]){
    const r=bossRadius(scale),box=bossBounds(b,p,scale)
    assert.ok(r>1.3*Math.max(24,Math.min(43,scale*7.6)))
    const [window]=hazardWindows({bosses:[b]},q=>q,scale)
    assert.equal(window.y,box.y)
    assert.ok(window.radius>=box.w&&window.radius>=box.h)
    assert.ok(onBoss(b,p,{x:box.x+r,y:box.y},scale))
    assert.ok(!onBoss({...b,mini:true},p,{x:box.x+r,y:box.y},scale))
    const bar=bossBar(b,p,r,false,[])
    assert.ok(bar.y<box.y-r)
    assert.ok(bossBar(b,p,r,false,[{...bar,w:24,h:30}]).y>p.y)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('..',import.meta.url)),contents:`
    export {archways} from './src/archways'
    export {District} from './src/town-geometry'
    export {Raycaster,Vector3} from 'three'`},
  bundle:true,platform:'node',format:'esm',write:false
})
const {archways,District,Raycaster,Vector3}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

function gate(angle=0){
  const s=Math.sin(angle),c=Math.cos(angle)
  const ring=(x,z,w,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
    const a=x+u*w/2,b=z+v*d/2
    return {x:c*a-s*b,y:c*b+s*a}
  })
  const mark={name:'Test',kind:'monument',building:7,x:0,y:0,footprint:ring(0,0,52,26)}
  const buildings=[],buildingInfo=[]
  function part(r,base,height){
    buildings.push(r)
    buildingInfo.push({group:7,landmark:0,name:mark.name,kind:mark.kind,height,base})
  }
  for(const a of [-1,1])for(const b of [-1,1])part(ring(15*a,7.5*b,18,9),0,32)
  for(const a of [-1,1])part(ring(15*a,0,18,6),18,32)
  part(ring(0,0,12,24),29,32)
  part(ring(0,0,48,24),32,47)
  part(ring(0,0,12,8),47,49)
  return {radius:100,landmarks:[mark],buildings,buildingInfo}
}

test('an anonymous four-pier monument keeps both vaulted routes and the mapped roof',()=>{
  for(const angle of [0,.47,1.68]){
    const town=gate(angle),saved=structuredClone(town),world=new District()
    const ids=archways(world,town,new Set())
    assert.deepEqual([...ids],[0,1,2,3,4,5,6,7])
    assert.deepEqual(town,saved)
    const blocks=world.finish().children.filter(m=>m.userData.building)
    assert.equal(blocks.length,1)
    const mesh=blocks[0]
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    function blocked(x,y,z,dir){
      const rotate=v=>v.applyAxisAngle(new Vector3(0,1,0),-angle)
      const ray=new Raycaster(rotate(new Vector3(x,y,z)),rotate(new Vector3(...dir)))
      return ray.intersectObject(mesh,false).length>0
    }
    assert.ok(!blocked(0,4,-35,[0,0,1]))
    assert.ok(!blocked(-35,4,0,[1,0,0]))
    assert.ok(blocked(0,30,-35,[0,0,1]))
    assert.ok(blocked(-35,21,0,[1,0,0]))
    assert.ok(blocked(12,4,-35,[0,0,1]))
  }
})

test('ordinary buildings, missing sides, protected and clipped monuments keep their own parts',()=>{
  for(const change of [
    t=>t.landmarks[0].kind='library',
    t=>delete t.landmarks[0].footprint,
    t=>t.radius=26,
    t=>t.buildingInfo[0].height=10,
    t=>t.buildings[1]=t.buildings[0],
    t=>t.buildingInfo[4].base=0,
    t=>t.buildingInfo[6].base=0,
    t=>t.buildingInfo[7].base=28,
    (_,protectedParts)=>protectedParts.add(1)
  ]){
    const town=gate(),world=new District(),protectedParts=new Set()
    change(town,protectedParts)
    assert.equal(archways(world,town,protectedParts).size,0,String(change))
    assert.equal(world.finish().children.filter(m=>m.userData.building).length,0)
  }
})

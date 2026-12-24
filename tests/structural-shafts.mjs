import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('..',import.meta.url)),contents:`
    export {drawShaft,structuralShafts} from './src/structural-shafts'
    export {Batch,Frame} from './src/town-geometry'`},
  write:false,bundle:true,platform:'node',format:'esm'
})
const {drawShaft,structuralShafts,Batch,Frame}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

const polygon=(x,r,n=12)=>Array.from({length:n},(_,i)=>{
  const angle=i*2*Math.PI/n+.32
  return {x:x+r*Math.cos(angle),y:r*Math.sin(angle)}
})
function works(){
  return {radius:210,buildings:[polygon(-20,12,4),polygon(20,12,4),polygon(-20,4),polygon(20,4)],
    buildingInfo:[{height:29,group:0},{height:29,group:0},
      {base:26,height:81,group:0},{base:26,height:81,group:0}]}
}
function transmitter(){
  return {radius:180,buildings:[polygon(0,9),polygon(0,22),polygon(0,5),polygon(0,2)],
    buildingInfo:[{height:220},{base:150,height:167,kind:'tower'},
      {base:167,height:246},{base:246,height:273}]}
}

test('paired flues require physical supports, consistent heights and no conflicting map evidence',()=>{
  const t=works()
  assert.deepEqual([...structuralShafts(t)],[[2,'chimney'],[3,'chimney']])
  t.buildings[0]=polygon(70,15,4)
  assert.equal(structuralShafts(t).size,0)
  for(const change of [{height:70},{kind:'church'},{kind:'office'},{roofShape:'flat'},
      {levels:12},{material:'glass'},{survey:{height:81}},{holes:[polygon(-20,1)]}]){
    const town=works()
    Object.assign(town.buildingInfo[2],change)
    assert.equal(structuralShafts(town).size,0)
  }
  const shrine=works()
  shrine.buildingInfo[0].kind='place_of_worship'
  assert.equal(structuralShafts(shrine).size,0)
})

test('a mast requires a tall core, an elevated broad deck and a narrow aerial on the same axis',()=>{
  const t=transmitter()
  assert.deepEqual([...structuralShafts(t)],[[0,'mast'],[2,'mast'],[3,'mast']])
  t.buildings[3]=polygon(30,2)
  assert.equal(structuralShafts(t).size,0)
  const other=transmitter()
  other.buildingInfo[1].kind='apartments'
  assert.equal(structuralShafts(other).size,0)
})

test('structural meshes keep the original footprint and elevations and leave map records intact',()=>{
  for(const town of [works(),transmitter()]){
    const original=JSON.stringify(town)
    for(const [i,type] of structuralShafts(town)){
      const {base=0,height:top}=town.buildingInfo[i]
      const ring=town.buildings[i],batch=new Batch()
      drawShaft(new Frame(batch,0,0),ring,{base,top,wall:0xf4f4ff},type)
      assert.ok(batch.position.every(Number.isFinite)&&batch.color.every(Number.isFinite))
      assert.ok(batch.index.every(j=>j>=0&&j*3<batch.position.length))
      const y=batch.position.filter((_,j)=>j%3===1)
      assert.equal(Math.min(...y),base)
      assert.equal(Math.max(...y),top)
      for(const p of ring)assert.ok(y.some((h,j)=>h===base&&Math.hypot(
        batch.position[j*3]-p.x,batch.position[j*3+2]-p.y)<1e-6))
    }
    assert.equal(JSON.stringify(town),original)
  }
})

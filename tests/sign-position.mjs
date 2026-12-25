import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  entryPoints:[fileURLToPath(new URL('../src/atlas.ts',import.meta.url))],
  bundle:true,platform:'node',format:'esm',write:false
})
const {Atlas}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

// A loop with a single dead-end street heading down from the junction.
const town={
  nodes:[[0,0],[20,0],[20,-20],[0,-20],[0,40]].map(([x,y])=>({x,y})),
  edges:[[0,1],[1,2],[2,3],[3,0],[0,4]].map(([a,b])=>({a,b,width:6,kind:'road'})),
  buildings:[],parks:[],water:[],radius:220
}
const atlas=new Atlas(town)
function signs(...occupied){
  const drawn=[]
  const noop=()=>{}
  const ctx={save:noop,restore:noop,beginPath:noop,ellipse:noop,stroke:noop,
    scale:noop,roundRect:noop,fill:noop,fillRect:noop,translate(x,y){drawn.push({x,y})}}
  atlas.annotate(ctx,p=>({x:195+p.x*5,y:345+p.y*5}),5,390,780,'race',occupied)
  return drawn
}

test('indoor labels yield to the visible landmark, but not to a hidden label or a neighbouring building',()=>{
  const ring=[{x:-50,y:-50},{x:50,y:-50},{x:50,y:50},{x:-50,y:50}]
  const map=new Atlas({...town,edges:[],buildings:[ring],buildingInfo:[{height:25}],landmarks:[
    {x:33,y:27,name:'Balcony',kind:'viewpoint'},
    {x:62,y:8,name:'Outside',kind:'museum'},
    {x:-24,y:-16,name:'Concert hall',kind:'theatre',building:0,footprint:ring}
  ]})
  function draw(offset){
    const names=[]
    const ctx=new Proxy({measureText:name=>({width:name.length*6}),fillText:name=>names.push(name)},
      {get:(t,k)=>t[k]??(()=>{})})
    map.annotate(ctx,(p,h=0)=>({x:offset+p.x*4,y:325+p.y*4-h}),4,800,650,'model')
    return names
  }
  assert.deepEqual(draw(400),['Concert hall','Outside'])
  assert.deepEqual(draw(50),['Outside','Balcony'])
})

test('a warning moves to the opposite verge when the sign or post would cover a name',()=>{
  const [sign]=signs()
  const opposite={x:390-sign.x,y:sign.y}
  assert.notEqual(sign.x,opposite.x)
  assert.deepEqual(signs({...sign,w:12,h:10}),[opposite])
  assert.deepEqual(signs({...sign,y:sign.y+21,w:12,h:2}),[opposite])
})

test('a runner occupying both verges hides the warning only until they move on',()=>{
  const [sign]=signs()
  assert.deepEqual(signs({x:195,y:sign.y,w:22,h:30}),[])
  assert.deepEqual(signs({x:195,y:sign.y-62,w:22,h:30}),[sign])
})

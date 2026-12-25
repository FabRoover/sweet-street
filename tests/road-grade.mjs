import test from 'node:test'
import assert from 'node:assert/strict'
import {relief,groundPoint,pickGround,level} from '../build/shared/relief.js'

const point=(x,y)=>({x,y})
function board(nodes,edges,sample,size=33){
  const radius=160,step=2*radius/(size-1)
  const heights=sample&&Array.from({length:size*size},(_,i)=>sample(i%size*step-radius,Math.floor(i/size)*step-radius))
  return {radius,nodes,edges,scenery:sample?{terrain:{size,heights}}:undefined}
}
function span(sample){
  return board([point(-80,0),point(-22,0),point(11,0),point(80,0),point(0,-90),point(0,90),point(110,0)],
    [{a:0,b:1,bridge:true},{a:2,b:1,bridge:true},{a:2,b:3,bridge:true},{a:4,b:5},{a:3,b:6}],sample)
}
const near=(a,b,tol=.0001)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)

test('plain maps keep level ground. Mapped bridges still rise independently above the street below',()=>{
  assert.equal(relief(board([],[])).height,level)
  const town=span()
  const {height,at,deck,cells,step}=relief(town)
  assert.equal(cells,0)
  assert.equal(step,0)
  assert.equal(height(0,0),0)
  assert.equal(height(0,0,1),4.8)
  assert.equal(at({x:-22,y:0,road:0}),4.8)
  assert.equal(at({x:0,y:0}),0)
  assert.equal(deck(3,0,0),0)
  assert.equal(deck(999,0,0),0)
  assert.equal(deck(0,-80,0),0)
  assert.equal(deck(2,80,0),0)
  for(let x=-80;x< -62;x++)assert.ok(deck(0,x+1,0)>=deck(0,x,0))
})

test('a bridge spans a valley on a smooth chord, keeps a level cross section and lands on both banks',()=>{
  const town=span((x,y)=>.30*Math.abs(x)+.04*x+.08*y)
  const {height,deck}=relief(town)
  assert.ok(deck(1,0,0)>24)
  assert.equal(height(0,0),0)
  for(const y of [-4,-2,0,2,4]){
    near(deck(0,-80,y),height(-80,y))
    near(deck(2,80,y),height(80,y))
    near(deck(1,0,y),deck(1,0,0))
  }
  for(const [i,x] of [[0,-22],[1,11]]){
    near(deck(i,x,0),deck(i+1,x,0))
    const d=.01
    near((deck(i,x,0)-deck(i,x-d,0))/d,(deck(i+1,x+d,0)-deck(i+1,x,0))/d)
  }
})

test('adding, reversing or subdividing bridge segments does not create humps at map vertices',()=>{
  const sample=(x,y)=>x*.05+y*.035
  const {deck}=relief(span(sample))
  const single=relief(board([point(-80,0),point(80,0)],[{a:1,b:0,bridge:true}],sample))
  for(let x=-80;x<=80;x+=.25){
    const i=x< -22?0:x<11?1:2
    near(deck(i,x,0),single.deck(0,x,0))
  }
})

test('elevated junctions share an exact height, normal street connections return to ground',()=>{
  const town=board([point(-50,0),point(0,0),point(0,-40),point(30,40),point(40,45)],[
    {a:0,b:1,bridge:true},{a:1,b:2,bridge:true},{a:3,b:1,bridge:true},{a:3,b:4}
  ],(x,y)=>x*.1+y*.04)
  const {height,deck}=relief(town)
  for(let i=0;i<3;i++)near(deck(i,0,0),4.8)
  near(deck(2,30,40),height(30,40))
  const loop=board(town.nodes.slice(0,3),[{a:0,b:1,bridge:true},{a:1,b:2,bridge:true},{a:2,b:0,bridge:true}])
  assert.ok(relief(loop).deck(0,-25,0)>0)
})

test('ordinary roads limit cliff grades, paths and steps retain progressively steeper climbs',()=>{
  const town=board([point(-150,0),point(150,0)],[{a:0,b:1,kind:'road'}],x=>x*.4)
  const original=structuredClone(town)
  const road=relief(town)
  const path=relief({...town,edges:[{a:0,b:1,kind:'path'}]})
  const steps=relief({...town,edges:[{a:0,b:1,surface:'steps'}]})
  assert.equal(road,relief(town))
  assert.deepEqual(town,original)
  for(let x=-150;x<150;x++){
    near(road.height(x+1,0)-road.height(x,0),.255)
    near(path.height(x+1,0)-path.height(x,0),.31)
    near(steps.height(x+1,0)-steps.height(x,0),.4)
  }
  const diagonal=board([point(-150,-150),point(150,150)],[{a:0,b:1}],(x,y)=>.38*x+.35*y,65)
  const {height}=relief(diagonal)
  for(let i=-150;i<150;i++)assert.ok(Math.abs(height(i+1,i+1)-height(i,i))/Math.SQRT2<.256)
})

test('smoothing affects sharp bends on the route but preserves steady inclines and transverse terraces',()=>{
  const road=sample=>board([point(-140,0),point(140,0)],[{a:0,b:1}],sample)
  const {height}=relief(road((x,y)=>x*.08+y*.39))
  for(let x=-130;x<=130;x+=5)for(let y=-100;y<=100;y+=5)near(height(x,y),x*.08+y*.39)
  const raised=relief(road(x=>x===20?2:0)).height
  assert.ok(raised(20,0)>0&&raised(20,0)<1.9)
  near(raised(20,100),2)
})

test('screen projection and picking agree from either deck, ground or a high detail hillside',()=>{
  const town=span((x,y)=>Math.sin(x/15)*3+y*.07)
  const {height}=relief(town)
  const positions=[{x:-70,y:0,road:0},{x:0,y:0,road:1},{x:70,y:0,road:2},point(0,0),point(23,-46)]
  for(const origin of positions)for(const p of positions){
    const a=groundPoint(origin,height),b=groundPoint(p,height)
    const q=pickGround(b.x-a.x,b.y-a.y,origin,height,p.road)
    near(q.x,p.x,.001)
    near(q.y,p.y,.001)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),contents:`
    export {DuckGuide,flockWindows,berryCall,flatFlock} from './duck-view'
    export {DuckFlock} from './duck-flock'
    export {Group,Matrix4} from 'three'`},
  bundle:true,write:false,format:'esm',platform:'node',
  banner:{js:'class Image { naturalWidth=22 }'},
  plugins:[{name:'omit-hud',setup(b){
    b.onResolve({filter:/feedback$/},()=>({path:'feedback',namespace:'mock'}))
    b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export function defenceBadge(){}'}))
  }}]
})
const {DuckGuide,flockWindows,berryCall,flatFlock,DuckFlock,Group,Matrix4}=await import(
  'data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const duck=(id,x,road=5,facing=3.12)=>({id,x,y:0,road,facing})
const snapshot=(time,loose,lines=[])=>({time,flock:{loose,lines,pools:[]}})

test('loose and following berries advance between 20 Hz snapshots, including turns',()=>{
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

test('berries keep their own poses when reordered and reset on pickup, delivery and rewind',()=>{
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

test('building cutouts and tap targets follow the visible berry, aiming at its current race position',()=>{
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

test('the blender pad, jug and lid share a street target without masking nearby berries',()=>{
  const guide=new DuckGuide(),blender={x:102,y:160},berry=duck(0,122)
  berry.y=130
  const flock={pools:[blender],lines:[],loose:[berry]},project=p=>p
  for(const y of [160,128,106])assert.equal(guide.tap({x:102,y},flock,project,false,4),blender)
  assert.equal(guide.tap(berry,flock,project,false,4),berry)
  assert.equal(guide.tap({x:102,y:106},flock,project,true,4),undefined)
})

test('in the canvas fallback the juice blender appears in front of its pad',()=>{
  const layers=[]
  const c={beginPath(){},ellipse(){},drawImage(){layers.push('jug')},stroke(){layers.push('rim')},fill(){layers.push('pad')}}
  flatFlock(c,{pools:[{x:10,y:10}],loose:[],lines:[]},p=>p,3,1,0)
  assert.deepEqual(layers,['jug','rim','rim','pad'])
})

test('berry calls name the cause and show the right side of a steal or shield block',()=>{
  const names=['Clara','Eloise','Pip']
  const call=(e,seat=0)=>berryCall(e,seat,names)
  const theft={what:'snatch',who:1,target:0,count:1,points:5}
  assert.match(call(theft),/Eloise dashed through your line and stole 1 berry!/)
  assert.match(call(theft,1),/Your Dash stole 1 berry from Clara!/)
  assert.equal(call(theft,2),'')
  assert.match(call({what:'scatter',who:0,count:2}),/sweet hit you! 2 berries.*green/)
  assert.match(call({what:'scatter',who:0,cutLine:true,count:1}),/sweet cut your line! 1 berry.*green/)
  assert.match(call({what:'protect',who:0}),/blocked a sweet/)
  assert.match(call({what:'protect',who:0,target:1}),/stopped Eloise/)
  assert.match(call({what:'protect',who:0,target:1},1),/blocked your Dash/)
})

// Observe the canvas marks rather than relying on internal tracking state.
function draw(guide,time,loose,lines,events,still=false){
  const rings=[],arcs=[],dashes=[],occupied=[]
  const c={
    save(){},restore(){},beginPath(){},stroke(){},fill(){},closePath(){},lineTo(){},moveTo(){},
    translate(){},rotate(){},fillText(){},strokeText(){},
    ellipse(x){rings.push(x)},arc(x,y,r){if(r===9)arcs.push(x)},
    setLineDash(values){if(values.length)dashes.push(values)}
  }
  const players=[{x:0,y:0},{x:170,y:0}]
  const shown=guide.frame({...snapshot(time,loose,lines),players,events},16)
  guide.effects(c,shown,p=>p,4,1,false,still,occupied)
  return {rings,arcs,dashes,ink:c.fillStyle,offset:c.lineDashOffset,occupied}
}

test('a sweet marks only the scattered berries, changes the signal at 1.5s and clears on recapture',()=>{
  const guide=new DuckGuide(),[a,b,c,d]=[1,2,3,4].map(id=>duck(id,20*id))
  draw(guide,1,[a],[[b,c,d],[]],[])
  const events=[{id:1,what:'scatter',who:0,count:2}]
  const show=t=>draw(guide,t,[a,c,d],[[b],[]],events,true)
  const start=show(1.25)
  assert.deepEqual(start.arcs,[60,80])
  assert.deepEqual(start.occupied.map(b=>b.x),start.arcs,'blender signs must leave room for the catch markers')
  assert.deepEqual(show(2.74),start)
  assert.notEqual(show(2.75).ink,start.ink)
  assert.deepEqual(draw(guide,2.8,[a,d],[[b],[c]],events,true).arcs,[80])
  assert.deepEqual(show(4.4).arcs,[])
})

test('a sweet cut marks where the line broke as the loose berries run away',()=>{
  const guide=new DuckGuide(),a=duck(0,20),b=duck(1,40)
  draw(guide,1,[],[[a,b],[]],[])
  const events=[{id:1,who:0,what:'scatter',cutLine:true,at:b,count:1}]
  const show=t=>draw(guide,t,[duck(1,52)],[[a],[]],events,true)
  assert.deepEqual(show(1.05).occupied.map(box=>box.x),[40,52])
  assert.deepEqual(show(2).occupied.map(box=>box.x),[52])
})

test('a Dash links the cut to the new owner and a delivery never creates scattered berries',()=>{
  const guide=new DuckGuide(),a=duck(0,20),b=duck(1,40)
  draw(guide,1,[],[[a,b],[]],[])
  const events=[{id:1,what:'snatch',who:1,target:0,count:1,at:b}]
  const stolen=duck(1,130)
  const shown=draw(guide,1.05,[],[[a],[stolen]],events)
  assert.deepEqual(shown.rings,[130])
  assert.equal(shown.occupied[0].x,b.x,'keep the cut visible')
  assert.equal(shown.dashes.length,1)
  assert.notEqual(shown.offset,0)
  assert.equal(draw(guide,1.1,[],[[a],[stolen]],events,true).offset,0)
  const bank=draw(guide,1.2,[stolen],[[a],[]],[...events,{id:2,who:1,what:'deliver',points:1}],true)
  assert.deepEqual(bank.rings,[])
  assert.deepEqual(bank.arcs,[])
  assert.deepEqual(draw(guide,0,[],[[a,b],[]],[]).dashes,[])
})

test('the local badge follows the displayed runner and counts berries, including a five-point golden one',()=>{
  for(const [w,h,scale] of [[360,780,3.2],[844,390,3.4],[1440,960,7.38]]){
    const me={x:w/2,y:h/2},guide=new DuckGuide(undefined,()=>me)
    const e={what:'snatch',id:1,who:1,target:0,count:1,points:5,at:me}
    const f=guide.frame({...snapshot(1,[],[[],[duck(0,10)]]),events:[e],players:[{x:0,y:0}]},16)
    const s=Math.max(5.4,scale),boxes=[{x:me.x,y:me.y-4*s,w:6*s,h:8*s}]
    const labels=[]
    const c={save(){},restore(){},translate(){},beginPath(){},roundRect(){},
      stroke(){},fill(){},drawImage(){},fillText(label){labels.push(label)}}
    guide.point(c,f,0,p=>p,boxes,w,h,scale)
    assert.deepEqual(labels,['−1'])
    assert.ok(Math.abs(boxes[1].x-me.x)<90&&Math.abs(boxes[1].y-me.y)<60)
  }
})

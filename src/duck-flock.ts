import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Sculpt} from './figures'
import {ANGLE,type Duckling,type Flock} from '../shared/play'
import {seatColors} from '../shared/look'
import type {Ground} from './relief'
import type {Point} from '../shared/types'
import {berryIcon} from './berry-cues'
export {berryIcon}

const white=0xfffdf6,ink=0x281445,tau=2*Math.PI
const wide=[-1,1]
const gloss=new T.MeshStandardMaterial({vertexColors:true,roughness:.44})
const finish=new T.MeshBasicMaterial({vertexColors:true})
export const duckSize=(loose:boolean,gold:boolean,zoom:number)=>(loose?5.3:4.8)*(gold?1.11:1)*Math.min(zoom,loose?1.47:1.23)

function berry(kind:string){
  const s=new Sculpt()
  const golden=kind==='golden-berry',blue=kind==='berry-blue',dark=kind==='berry-black'
  const cluster=dark||kind==='berry-rasp'
  // Sculpt the face around the origin and tilt the whole fruit up towards
  // the camera. The smile stays visible even when following a runner away.
  if(cluster){
    const colours=dark?[0x4926bb,0x5d3bee,0x814af8]:[0xd60d54,0xfc1763,0xff4087]
    s.oval(colours[1],0,0,0,.5,.49,.49,0,0,0,16)
    // Leave the middle smooth for the eyes, dimples and mouth.
    for(const [y,r,n,k] of [[.29,.305,7,1],[.065,.394,9,0],[-.17,.33,8,2],[-.35,.207,5,0]]){
      for(let i=0;i<n;i++){
        const a=tau*(i+(k===1?.5:0))/n
        if(Math.cos(a)>.53&&Math.abs(y)<.27)continue
        s.oval(colours[(i+k)%3],r*Math.sin(a),y,r*Math.cos(a),.178,.177,.18,0,0,0,8)
      }
    }
  }else if(blue){
    s.oval(0x3463fa,0,0,0,.544,.505,.523,0,0,0,18)
    for(const k of wide)s.oval(0x77caff,k*.308,.268,.322,.092,.041,.03,-.51*k,-.52,.7*k)
    for(let i=0;i<5;i++){
      const a=i*tau/5
      s.oval(0x282773,Math.sin(a)*.117,.472,Math.cos(a)*.117,.078,.04,.145,0,.31,a)
    }
  }else{
    const profile:[number,number][]=[[-.54,0],[-.51,.123],[-.378,.291],[-.211,.432],[.03,.529],[.188,.53],[.35,.432],[.428,.273],[.449,0]]
    s.lathe(golden?0xffb400:0xff2257,profile,.968,20)
    for(let i=2;i<=6;i++){
      const [y,r]=profile[i]
      for(let j=0;j<10;j++){
        const a=(j+.5*(i%2))*tau/10
        if(Math.cos(a)>.44&&i>=3&&i<=5)continue
        s.oval(golden?0xfffb95:0xffdb83,r*Math.sin(a),y,r*.968*Math.cos(a),.033,.058,.024,0,.83-i*.205,a,7)
      }
    }
  }

  // A tuft of fresh green leaves frames each berry's silhouette.
  for(const k of wide){
    s.oval(k===1?0x17a746:0x65d920,k*.219,.483,-.04,.277,.112,.12,.45*k)
    s.oval(0xadfc41,k*.212,.525,.029,.19,.036,.036,.457*k)
    if(!blue)s.oval(k===1?0x6ddc18:0x23b524,k*.159,.414,.204,.213,.095,.105,-.19*k,.51)
  }
  if(golden){
    s.add(new T.CylinderGeometry(.267,.212,.169,12),0xff7e0e,0,.514,.017)
    for(let i=0;i<5;i++){
      const a=tau*i/5,x=.211*Math.sin(a),z=.211*Math.cos(a)+.017
      s.add(new T.ConeGeometry(.147,.275,6),0xffdf36,x,.684,z)
      s.oval(0xff2776,x,.811,z,.047)
    }
    s.oval(0xe90064,0,.558,.274,.08)
  }else s.oval(0x65ca21,.025,.551,-.032,.103,.197,.075,-.24)

  const face=cluster?.461:blue?.491:.475
  for(const k of wide){
    // White mitts and wide sparkling eyes distinguish these characters
    // from the smaller fruit that give speed when collected.
    s.oval(white,k*.538,-.18,.107,.115,.119,.125)
    s.oval(white,k*.492,-.124,.167,.071)
    const x=k*.196
    if(dark&&k===1){
      s.line(white,.051,[[.116,.025,.518],[.194,.115,.49],[.304,.019,.407]])
      s.line(ink,.039,[[.125,.028,.557],[.209,.111,.53],[.319,.024,.448]])
    }else{
      s.oval(white,x,.064,face,.131,.157,.076,0,-.055,.4*k)
      s.oval(ink,x,.065,face+.039,.11,.138,.071,0,-.055,.4*k)
      s.oval(white,x-.025,.116,face+.103,.041)
      s.oval(white,x+.036,.023,face+.103,.019)
    }
    s.oval(blue||dark?0xff7daf:0xff9c8c,.308*k,-.117,face-.089,.089,.054,.035,0,.23,.64*k)
  }
  const smile=new T.Shape().moveTo(-.147,.045)
    .quadraticCurveTo(0,-.012,.147,.045)
    .bezierCurveTo(.129,-.188,-.129,-.188,-.147,.045)
  s.add(new T.ShapeGeometry(smile,8),ink,0,-.1,face+.036,0,.329)
  s.oval(0xff698b,0,-.175,face+.016,.079,.037,.013,0,.329)
  const fruit=s.build().rotateX(-.474).translate(0,.676,0)
  // The shoes stay planted beneath the tilted fruit.
  const feet=new Sculpt()
  for(const k of wide){
    feet.oval(ink,k*.209,.085,.105,.166,.081,.207,0,0,k*.29)
    feet.oval(0xffb218,k*.209,.126,.096,.153,.102,.196,0,0,k*.29)
  }
  const result=feet.build()
  return mergeGeometries([fruit,result])
}

function blender(){
  const s=new Sculpt()
  const teal=0x00d3c7,deep=0x106890,pink=0xff287c,glass=0xadfaff,gold=0xffbc17
  // Leave the chevron and the middle of the scoring pad clear.
  s.add(new T.CylinderGeometry(7.72,7.95,.56,36),deep,0,.22,0)
  s.add(new T.CylinderGeometry(7.55,7.72,.29,36),teal,0,.603,0)
  s.add(new T.CylinderGeometry(6.49,6.52,.15,36),0x85fff1,0,.75,0)
  s.add(new T.RingGeometry(6.55,7.07,36),white,0,.81,0,0,-Math.PI/2)
  for(const k of wide){
    s.add(new T.BoxGeometry(3.51,.12,.93),deep,k*1.28,.888,3.4,0,0,-k*.61)
    s.add(new T.BoxGeometry(3.51,.12,.93),white,k*1.28,.916,3.02,0,0,-k*.61)
  }
  // Tip the blender towards the camera so the pitcher, handle and speed
  // dial read even at phone scale. Bake it into the same mesh as the pad.
  const b=new Sculpt()
  b.lathe(ink,[[0,0],[0,4],[.26,4.32],[.66,4.32],[.68,0]],.76)
  b.lathe(teal,[[.55,4.22],[.82,4.38],[2.45,3.94],[3,3.56],[3.1,0]],.76)
  b.lathe(deep,[[3,3.48],[3.38,3.39],[3.5,0]],.76)
  b.oval(ink,0,1.86,3.02,1.34,1.33,.52)
  b.oval(gold,0,1.86,3.23,1.05,1.05,.58)
  b.box(white,.15,2.15,3.82,.28,.87,.14,.07,-.47)
  for(const k of wide)b.oval(white,k*2.38,1.83,2.51,.36,.36,.25)
  // Gasket, loop handle, pouring lip and a jug of frothy berry juice.
  b.lathe(white,[[3.38,3.25],[3.78,3.07],[3.93,2.72]],.76)
  b.line(glass,.59,[[2.91,9.62,0],[5.87,9.62,0],[6.34,8.82,0],[5.7,6.14,0],[4.72,5.54,0],[2.6,5.54,0]])
  b.line(teal,.65,[[6.31,8.91,0],[6.09,7.5,0],[5.68,6.14,0]])
  b.lathe(0xcd1354,[[3.89,2.84],[5.16,3.03]],.76)
  b.lathe(pink,[[5.16,3.03],[8.28,3.51]],.76)
  b.lathe(0xff9dbe,[[8.28,3.51],[8.8,3.6]],.76)
  b.lathe(glass,[[8.8,3.6],[10.47,3.86],[10.47,0]],.76)
  b.add(new T.ConeGeometry(1.32,2.06,8),glass,-4.17,9.81,0,.98)
  b.line(white,.24,[[-2.05,5.61,1.76],[-2.35,7.65,1.96],[-2.54,9.57,2.15]])
  for(let i=0;i<3;i++)b.box(white,1.89+i*.095,6+i*1.07,2.08+i*.1,i===1?.8:1.32,.25,.2,.09)
  for(const [x,y,z,r] of [[-.88,6.9,2.4,.35],[.29,7.8,2.57,.46],[-.61,8.43,2.64,.22]])
    b.oval(0xffbfd7,x,y,z,r,r,r*.55)
  b.lathe(ink,[[10.36,4.14],[10.94,4.14],[10.94,0]],.78)
  b.lathe(teal,[[10.9,4.05],[11.57,3.64],[11.74,2.83],[11.74,0]],.78)
  b.lathe(gold,[[11.7,1.64],[12.31,1.51],[12.48,1.25],[12.48,0]],.83)
  s.add(new T.CylinderGeometry(3.02,3.43,1.1,24),deep,-.91,1.35,-3.5)
  return mergeGeometries([s.build(),b.build().rotateX(-.44).translate(-.91,1.48,-2.2)])
}
function pad(){
  const s=new Sculpt()
  s.add(new T.RingGeometry(.887,1,25),ink,0,0,0,0,-Math.PI/2)
  s.add(new T.RingGeometry(.629,.899,25),white,0,0,0,0,-Math.PI/2)
  return s.build()
}
const reusable=new T.Object3D()
const shade=new T.Color()
const shadow=new T.MeshBasicMaterial({color:0x492138,transparent:true,opacity:.24,depthWrite:false})
type Batch=T.InstancedMesh
// Reuse a small number of draw calls on phones, even for a very long line.
export class DuckFlock {
  private layer=new T.Group()
  private batches=new Map<string,Batch>()
  constructor(root:T.Group){root.add(this.layer)}
  private place(name:string,colour?:string){
    let m=this.batches.get(name)
    if(!m){
      const g=name==='blender'?blender():name==='shadow'?new T.CircleGeometry(1,18).rotateX(-Math.PI/2):name==='pad'?pad():berry(name)
      m=new T.InstancedMesh(g,name==='shadow'?shadow:name==='pad'?finish:gloss,name==='blender'?8:64)
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      m.count=0
      m.frustumCulled=false
      this.layer.add(m)
      this.batches.set(name,m)
    }
    if(m.count>=m.instanceMatrix.count)return
    reusable.updateMatrix()
    if(colour)m.setColorAt(m.count,shade.set(colour))
    m.setMatrixAt(m.count++,reusable.matrix)
  }
  draw(f:Flock|undefined,height:Ground,zoom:number,t:number,project:(q:Point)=>Point,w:number,h:number,scale:number){
    this.layer.visible=!!f
    if(!f)return
    for(const m of this.batches.values())m.count=0
    const visible=(q:Point)=>{
      const {x,y}=project(q),pad=13*scale
      return x>=-pad&&x<w+pad&&y>=-pad&&y<h+pad
    }
    for(const p of f.pools){
      if(!visible(p))continue
      reusable.position.set(p.x,height(p.x,p.y,p.road)+.35,p.y)
      reusable.scale.setScalar(1)
      reusable.rotation.set(0,ANGLE,0)
      this.place('blender')
    }
    const render=(d:Duckling,owner?:number)=>{
      if(!visible(d))return
      const size=duckSize(owner===undefined,!!d.gold,zoom)
      const ground=height(d.x,d.y,d.road)
      const step=t?Math.sin(t*(owner===undefined?9:14)+d.id*2.49):0
      reusable.position.set(d.x,ground+.39,d.y)
      reusable.scale.setScalar(size*.56)
      reusable.rotation.set(0,0,0)
      this.place('shadow')
      if(owner!==undefined){
        reusable.position.y=ground+.45
        this.place('pad',seatColors[owner])
      }
      const bounce=Math.abs(step),squash=t?.055*(1-2*bounce):0
      reusable.position.y=ground+.76+.157*size*bounce
      reusable.scale.set(size*(1+squash),size*(1-squash),size)
      reusable.rotation.set(-.096,ANGLE+.593*Math.sin(d.facing-ANGLE),.143*step,'YXZ')
      this.place(berryIcon(d))
    }
    for(const d of f.loose)render(d)
    for(const [i,line] of f.lines.entries())for(const d of line)render(d,i)
    for(const m of this.batches.values()){
      m.visible=m.count>0
      if(!m.visible)continue
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
  }
}

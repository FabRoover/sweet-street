import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {Sculpt} from './figures'
import {ANGLE,type Duckling,type Flock} from '../shared/play'
import {seatColors} from '../shared/look'
import type {Ground} from './relief'
import type {Point} from '../shared/types'

const white=0xfffdf6,ink=0x281445,tau=2*Math.PI
const wide=[-1,1]
const gloss=new T.MeshStandardMaterial({vertexColors:true,roughness:.44})
const finish=new T.MeshBasicMaterial({vertexColors:true})
// Both renderers must show the same berry, even when a line is reordered.
const berries=['berry-buddy','berry-blue','berry-rasp','berry-black'] as const
export const berryIcon=(d:Duckling)=>d.gold?'golden-berry':berries[d.id%berries.length]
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

function stand(){
  const s=new Sculpt()
  const teal=0x00d3c7,deep=0x106890,pink=0xff287c,cream=0xfff1af
  // The open front is the scoring spot. Keep the stall behind the
  // junction so a runner can cross the centre of the pad in plain view.
  s.add(new T.CylinderGeometry(7.72,7.95,.56,36),deep,0,.22,0)
  s.add(new T.CylinderGeometry(7.55,7.72,.29,36),teal,0,.603,0)
  s.add(new T.CylinderGeometry(6.49,6.52,.15,36),0x85fff1,0,.75,0)
  s.add(new T.RingGeometry(6.55,7.07,36),white,0,.81,0,0,-Math.PI/2)
  for(const k of wide){
    s.add(new T.BoxGeometry(3.51,.12,.93),deep,k*1.28,.888,3.4,0,0,-k*.61)
    s.add(new T.BoxGeometry(3.51,.12,.93),white,k*1.28,.916,3.02,0,0,-k*.61)
  }
  // Counter, wooden canopy supports and two baskets of berries.
  s.box(deep,0,1.99,-3.36,11.22,2.63,3.89,.45)
  s.box(0xffb428,0,2.28,-3.08,11.47,1.98,3.66,.34)
  s.box(cream,0,3.35,-3.27,12.54,.53,4.57,.239)
  for(const k of wide){
    s.add(new T.CylinderGeometry(.342,.342,4.15,10),deep,k*5.3,5.41,-4.18)
    s.box(0xc95529,k*3.39,3.997,-2.23,3.81,.84,1.94,.253)
    for(let i=0;i<3;i++)s.oval(k===1?0x5331e0:0xee185d,k*3.39+(i-1)*1.03,4.46,-2.15,.588,.603,.59)
    s.oval(0x79d518,k*3.58,4.99,-2.1,.753,.316,.379,.421*k)
  }
  // Peppermint stripes with a scalloped valance.
  for(let i=-3;i<=3;i++){
    const colour=i%2?white:pink,x=i*2.05
    s.add(new T.BoxGeometry(2.05,.6,6.45),colour,x,7.374,-3.509,0,.293)
    s.oval(colour,x,6.137,-.439,1.034,.887,.448)
  }
  // Oversize smoothie sign. The straw and lid stay legible from above.
  s.add(new T.CylinderGeometry(2.44,1.73,4.26,20),pink,0,9.92,-3.28)
  s.add(new T.CylinderGeometry(2.11,2.049,.391,20),white,0,9.85,-3.28)
  s.add(new T.CylinderGeometry(2.61,2.61,.57,20),white,0,12.066,-3.28)
  s.oval(0xff96c9,0,12.35,-3.28,2.335,.991,2.335,0,0,0,16)
  s.line(deep,.414,[[.297,12.27,-3.64],[.999,14.11,-3.64],[1.52,14.664,-3.64],[3.32,14.983,-3.64]])
  s.line(white,.422,[[1.906,14.779,-3.64],[2.355,14.863,-3.64]])
  s.oval(0xf11653,-1.366,13.172,-3.388,.879,.948,.865)
  s.oval(0x52d125,-1.81,13.97,-3.35,.788,.341,.405,-.518)
  return s.build()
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
      const g=name==='stand'?stand():name==='shadow'?new T.CircleGeometry(1,18).rotateX(-Math.PI/2):name==='pad'?pad():berry(name)
      m=new T.InstancedMesh(g,name==='shadow'?shadow:name==='pad'?finish:gloss,name==='stand'?8:64)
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
      this.place('stand')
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

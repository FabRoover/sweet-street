import * as T from 'three'
import {Sculpt} from './figures'
import {ANGLE,type Duckling,type Flock} from '../shared/play'
import {seatColors} from '../shared/look'
import type {Ground} from './relief'
import type {Point} from '../shared/types'

const white=0xfffdf6,ink=0x281445,tau=2*Math.PI
const wide=[-1,1]
const plumage=new T.MeshStandardMaterial({vertexColors:true,roughness:.47})
const finish=new T.MeshBasicMaterial({vertexColors:true})
const costumes=['tuft','bow','shades','tuft','helmet','topper','tuft','bow','pirate']
const costume=(d:Duckling)=>d.gold?'gold':costumes[d.id%costumes.length]
export const duckSize=(loose:boolean,gold:boolean,zoom:number)=>(loose?5.3:4.8)*(gold?1.11:1)*Math.min(zoom,loose?1.47:1.23)

// Face the head a little towards the camera. The bill should be just as
// recognisable when the duckling is running north as when it runs south.
function bird(kind:string){
  const s=new Sculpt()
  const golden=kind==='gold'
  const yellow=golden?0xff9c08:0xffdd22,light=golden?0xffca1b:0xffec41
  // A pear-shaped body, curled tail and the two webbed feet.
  s.oval(yellow,0,.451,-.085,.46,.36,.585,0,0,0,14)
  s.oval(light,0,.579,-.537,.226,.156,.23,0,.54)
  s.oval(0xffee8a,0,.377,.184,.38,.28,.313)
  for(const k of wide){
    s.oval(0xff7516,k*.172,.075,.139,.16,.068,.249,0,0,.29*k)
    s.oval(light,k*.379,.493,-.118,.152,.183,.347,-.15*k,.3)
  }

  // Tilt the face up to the isometric camera.
  s.oval(light,0,.914,.142,.503,.469,.474,0,0,0,18)
  for(const k of wide){
    s.oval(0xff7952,k*.305,.952,.492,.1,.058,.049,0,0,.63*k)
    if(kind==='shades'){
      s.oval(ink,k*.21,1.116,.554,.206,.143,.051,0,-.4,.33*k)
      s.oval(0x8267eb,k*.22,1.159,.587,.093,.023,.017,.38,-.4,.33*k)
    }else{
      const patch=kind==='pirate'&&k===1
      s.oval(ink,k*.199,1.087,.544,patch?.171:.092,.126,.06,0,-.51,.4*k)
      if(!patch)s.oval(white,k*.199-.023,1.139,.591,.035)
    }
  }
  if(kind==='shades')s.oval(ink,0,1.12,.586,.138,.028,.038)
  if(kind==='pirate')s.line(ink,.027,[[-.32,1.3,.213],[.01,1.225,.512],[.352,1.034,.45],[.473,.911,.287]])
  s.oval(0xb72b14,0,.861,.609,.204,.091,.21,0,-.19)
  s.oval(0xff6909,0,.823,.627,.189,.061,.186,0,-.12)
  s.oval(0xff8c0a,0,.936,.636,.237,.083,.201,0,-.18)
  s.oval(0xffcc5a,-.061,1.001,.713,.095,.024,.036)
  switch(kind){
    case 'gold':
      s.add(new T.CylinderGeometry(.294,.21,.179,12),0xf99000,0,1.385,.06)
      for(let i=0;i<6;i++){
        const a=i*tau/6,x=.239*Math.sin(a),z=.239*Math.cos(a)+.06
        s.add(new T.ConeGeometry(.138,.272,5),0xffe04f,x,1.552,z)
        s.oval(0xff3049,x,1.676,z,.05)
      }
      s.oval(0xff1973,0,1.442,.34,.085)
      break
    case 'bow':
      for(const k of wide)s.oval(0xff1f75,.18+.154*k,1.358,.195,.188,.154,.079,.34*k)
      s.oval(0xff8ede,.18,1.348,.229,.116)
      break
    case 'helmet':
      s.oval(0x4689dc,0,1.209,.083,.457,.252,.428)
      s.oval(0x736fff,0,1.219,.093,.48,.088,.442)
      for(const k of wide)s.line(white,.065,[[.37*k,1.284,.091],[.541*k,1.335,.074],[.596*k,1.496,.052]])
      break
    case 'topper':
      s.oval(ink,0,1.297,.134,.386,.062,.34)
      s.add(new T.CylinderGeometry(.247,.205,.341,12),ink,0,1.49,.135)
      s.add(new T.CylinderGeometry(.233,.215,.088,12),0xe93065,0,1.378,.135)
      break
    default:
      s.oval(yellow,-.061,1.369,.087,.085,.175,.095,.612)
      s.oval(light,.073,1.341,.085,.077,.126,.086,-.68)
  }
  return s.build()
}

function pool(){
  const s=new Sculpt()
  const rim=(r:number,t:number,h:number,c:number,parts=1)=>{
    for(let i=0;i<parts;i++){
      const ring=new T.TorusGeometry(r,t,10,parts>1?5:44,tau/parts)
      s.add(ring,i%2?white:c,0,h,0,tau*i/parts,-Math.PI/2)
    }
  }
  rim(6.68,1.33,1.05,0x1763d8)
  rim(6.71,1.41,2.34,0x04cbff,10)
  s.add(new T.CylinderGeometry(6.51,6.51,.7,36),0x03e1ef,0,1.78,0)
  for(const k of wide)s.line(0xd9feff,.181,[[-2.8*k,2.155,1.12*k],[-1.3*k,2.155,1.37*k],[.48*k,2.155,.89*k],[2.22*k,2.155,1.15*k]])
  s.oval(0x7bfbff,3.77,2.134,.242,.38,.05,.27)
  s.oval(0x74fbff,-2.47,2.134,2.79,.42,.05,.34)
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
      const g=name==='pool'?pool():name==='shadow'?new T.CircleGeometry(1,18).rotateX(-Math.PI/2):name==='pad'?pad():bird(name)
      m=new T.InstancedMesh(g,name==='shadow'?shadow:name==='pad'?finish:plumage,name==='pool'?8:64)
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
      this.place('pool')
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
      reusable.position.y=ground+.47+.47*Math.abs(step)
      reusable.scale.setScalar(size)
      reusable.rotation.set(-.15,ANGLE+.99*Math.sin(d.facing-ANGLE),.123*step,'YXZ')
      this.place(costume(d))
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

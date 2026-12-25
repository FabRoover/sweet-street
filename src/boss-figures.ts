import * as T from 'three'
import type {BossKind} from '../shared/survival'
import {part,type Sculpt} from './figures'
import {treatBody} from './boss-treats'

const ink=0x270f30,cream=0xfffcde,gold=0xffba17,lemon=0xffed76,cherry=0xf52058
const {sin,cos,PI}=Math
const sides=[-1,1]

// Raised gold points around a real circlet. Keep the stones big enough
// to catch the light at the scale of the street view.
function tiara(s:Sculpt,x:number,y:number,r:number,stone:number){
  const band=new T.CylinderGeometry(r*1.05,r,.092,24)
  s.add(band,0xe7810e,x,y,0)
  for(const offset of [-.035,.042])s.add(new T.TorusGeometry(r+.003,.018,7,24),gold,x,y+offset,0,0,PI/2)
  for(let i=0;i<8;i++){
    const a=i*PI/4,h=i%2?.108:.164
    s.add(new T.ConeGeometry(r*.44,h,6).scale(1,1,.56),gold,x+sin(a)*r,y+.034+h/2,cos(a)*r,0,.13,a)
    s.oval(lemon,x+sin(a)*(r+.01),y+h+.035,cos(a)*(r+.01),.023)
    if(!(i%2))s.oval(stone,x+sin(a)*(r+.012),y+.03,cos(a)*(r+.012),.046,.058,.03,0,0,a)
  }
}

function cocoa(s:Sculpt){
  s.box(0x461629,0,0,0,.81,.90,.39,.072)
  for(const x of [-.254,0,.254])for(const y of [-.29,0,.29]){
    s.box(0x8e3822,x,y,.168,.244,.28,.15,.044)
    s.box(0xb85427,x,y+.01,.235,.186,.211,.042,.023)
    s.box(0xeb8949,x,y+.094,.26,.148,.021,.012,.005)
  }
  // The Count's high vampire collar, satin sash and ruby clasp.
  for(const k of sides){
    s.oval(0x511039,k*.36,.025,-.15,.17,.415,.08,-k*.55)
    s.oval(0xd30742,k*.375,.04,-.105,.135,.36,.072,-k*.59)
    s.box(cream,k*.168,-.35,.264,.338,.098,.085,.028,k*.48)
    s.oval(0xc60046,k*.091,-.406,.314,.093,.065,.06,-k*.2)
  }
  s.oval(gold,0,-.41,.37,.077,.079,.04)
  s.oval(cherry,0,-.41,.405,.053,.056,.028)
  s.oval(cream,-.016,-.387,.428,.014)
  tiara(s,0,.463,.205,cherry)
}

function cape(s:Sculpt){
  // Flared, scalloped hem with a gold selvedge and deep pleats.
  const shape=new T.Shape()
  shape.moveTo(-.37,.15)
  shape.quadraticCurveTo(-.65,-.02,-.69,-.51)
  shape.bezierCurveTo(-.49,-.38,-.29,-.615,0,-.51)
  shape.bezierCurveTo(.29,-.615,.49,-.38,.69,-.51)
  shape.quadraticCurveTo(.65,-.02,.37,.15)
  shape.closePath()
  s.add(new T.ExtrudeGeometry(shape,{depth:.028,bevelThickness:.012,bevelSize:.018,bevelSegments:2,curveSegments:6}),0xb00036)
  for(const k of sides){
    s.line(gold,.017,[[k*.38,.14,.03],[k*.566,-.102,.038],[k*.693,-.517,.038]])
    s.oval(0xe50d41,k*.47,-.201,.021,.069,.26,.042,-k*.27)
  }
}

function jelly(s:Sculpt){
  // Fluted raspberry jelly mould. The scallops taper continuously into
  // the dome, with a darker foot and translucent-looking candy highlights.
  const g=new T.LatheGeometry([[-.48,0],[-.48,.40],[-.44,.474],[-.35,.487],[-.23,.461],[.12,.39],
    [.23,.358],[.29,.316],[.333,.234],[.35,0]].map(([y,r])=>new T.Vector2(r,y)),64)
  const p=g.getAttribute('position')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),a=Math.atan2(x,z)
    const f=1+.074*cos(8*a)*Math.min(1,(.36-p.getY(i))*2.9)
    p.setXYZ(i,x*f,p.getY(i),z*f*.88)
  }
  g.computeVertexNormals()
  s.add(g,0xca21d9)
  for(let i=0;i<10;i++){
    const a=i*PI/5
    s.oval(0x9922bc,.379*sin(a),-.419,.329*cos(a),.154,.104,.145)
  }
  for(const k of sides){
    s.oval(0xff78f2,k*.283,.164,.198,.049,.15,.051,-k*.46)
    s.oval(0x00bba1,k*.115,-.373,.431,.133,.091,.067,k*.28)
    s.oval(0x37ffcd,k*.125,-.354,.459,.108,.058,.056,k*.29)
  }
  s.oval(gold,0,-.372,.498,.068)
  s.oval(lemon,-.014,-.35,.549,.026)
  tiara(s,0,.366,.19,0x18efdc)
}

function glare(s:Sculpt,kind:BossKind){
  const [eyes,z,mouth,mz]={
    count:[.054,.264,-.184,.267],jelly:[.039,.343,-.177,.414],
    donut:[.145,.248,-.189,.256],ice:[.09,.333,-.121,.283]
  }[kind]
  const ring=kind==='donut'
  for(const k of sides){
    const x=k*(ring?.181:.164)
    s.oval(ink,x,eyes,z,.175,.159,.079,k*.18,0,0,20)
    s.oval(0xffef91,x,eyes,z+.024,.155,.139,.082,k*.18,0,0,20)
    s.oval(ink,x-k*.026,eyes-.005,z+.095,.079,.105,.037,.07*k,0,0,16)
    s.oval(0xfffaf7,x-k*.026-.021,eyes+.038,z+.131,.028)
    s.oval(cream,x-k*.026+.029,eyes-.049,z+.128,.012)
    s.line(ink,.042,[[k*.028,eyes+.062,z+.125],[k*.149,eyes+.128,z+.113],[k*.337,eyes+.197,z+.047]])
    if(kind==='jelly')s.line(ink,.02,[[k*.29,eyes+.044,z+.047],[k*.355,eyes+.079,z+.032],[k*.388,eyes+.117,z]])
  }
  s.oval(ink,0,mouth,mz,.185,.102,.058,.05,0,0,20)
  s.oval(0xf7265b,0,mouth-.047,mz+.037,.10,.044,.027,.057)
  for(const k of sides)s.add(new T.ConeGeometry(.042,.111,9),cream,k*.114,mouth+.006,mz+.058,PI+.14*k)
}

// The same rig is used on the street, in replays and to bake small UI portraits.
// Mesh buffers and the lit vertex-colour material are shared between instances.
export function bossFigure(kind:BossKind){
  const group=new T.Group(),body=new T.Group()
  group.name='boss '+kind
  group.add(body)
  const cloak=kind==='count'?part(body,'boss cape',[0,0,-.22],cape):undefined
  const move=kind==='donut'||kind==='ice'?treatBody(body,kind):undefined
  if(!move)part(body,'boss '+kind+' body',[0,0,0],kind==='count'?cocoa:jelly)
  part(body,'boss '+kind+' face',[0,0,0],s=>glare(s,kind))
  const limbs=sides.map(k=>{
    const x=kind==='donut'?.45:kind==='ice'?.39:.38
    const glove=part(body,'boss glove '+k,[x*k,-.065,.025],s=>{
      s.oval(ink,k*.068,-.078,0,.064,.153,.066,k*.7)
      s.oval(gold,k*.134,-.137,.058,.105,.056,.098,k*.54)
      s.oval(0xffefdf,k*.172,-.194,.099,.122,.128,.119)
      s.oval(cream,k*.11,-.182,.186,.068,.065,.064)
    })
    const boot=kind==='count'?part(body,'boss boot '+k,[k*.195,-.386,0],s=>{
      s.oval(ink,0,-.102,0,.079,.146,.072)
      s.oval(0x341534,0,-.172,.073,.152,.091,.174)
      s.oval(0xb71a4e,0,-.219,.077,.153,.054,.178)
    }):undefined
    return {k,glove,boot}
  })
  function pose(t:number,charge=false,warning=false,hit=false){
    const phase=t*(charge?20:12),step=sin(phase)
    const wave=sin(t*7),squash=hit?.145:kind==='jelly'?.068*wave:warning?.025:.012*step
    body.scale.set(1+squash*.65,1-squash,1+squash*.35)
    body.rotation.x=-.50+(charge?.09:0)+.023*wave
    body.rotation.z=hit?-.16:warning?.059*sin(24*t):.045*step
    body.position.y=.021*step*step+(kind==='ice'?.036*wave:0)-.37*squash
    move?.(t,charge)
    if(cloak)cloak.rotation.x=.28+.13*wave+(charge?.38:0)
    for(const {k,glove,boot} of limbs){
      glove.rotation.z=k*(warning?1.41:charge?.79:.13+.16*wave)
      glove.rotation.x=charge?-1.02:-.22-k*.46*step
      if(boot)boot.rotation.x=k*.94*step
    }
  }
  pose(0)
  return {group,pose}
}

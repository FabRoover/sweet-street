import * as T from 'three'
import {part,type Sculpt} from './figures'

const {sin,cos,PI}=Math
const tau=2*PI
const cream=0xfff9eb

// A rounded lip rolls back into the pastry at both edges. Vary how far
// the glaze runs over the outside of the ring without distorting the hole.
function icing(){
  const positions:number[]=[],indices:number[]=[]
  const sides=96
  for(let i=0;i<sides;i++){
    const a=i*tau/sides
    const outer=.84+.09*sin(5*a)-.53*(.5+.5*sin(9*a+.7*sin(3*a)))**2
    const inner=2.78+.13*cos(7*a)
    const profile=[
      [outer+.12,.193],[outer,.211],[outer+.036,.223],
      ...Array.from({length:11},(_,j)=>[outer+.118+(inner-outer-.236)*j/10,.227]),
      [inner-.036,.223],[inner,.211],[inner-.12,.193]
    ]
    for(const [j,[b,tube]] of profile.entries()){
      const radius=.345+tube*cos(b)
      positions.push(cos(a)*radius,sin(a)*radius,tube*1.08*sin(b))
      if(!j)continue
      const u=i*profile.length+j,v=((i+1)%sides)*profile.length+j
      indices.push(u-1,v-1,v,u-1,v,u)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function doughnut(s:Sculpt){
  s.add(new T.TorusGeometry(.345,.205,16,48),0xd4681c)
  s.add(new T.TorusGeometry(.345,.211,10,48).scale(1,1,.69),0xffaf3c)
  s.add(icing(),0xff3987)
  // Keep the sprinkles outside the face as the wheel turns underneath it.
  const colours=[0xffda23,0x43fced,cream,0x572255,0xa088ff]
  for(let i=0;i<24;i++){
    const a=i*tau/24+.025*sin(i*3),r=.438+.028*sin(i*2.3)
    const z=1.08*Math.sqrt(.227**2-(r-.345)**2)
    s.oval(colours[i%colours.length],r*cos(a),r*sin(a),z+.009,.022,.052,.022,a+.77*sin(i*4),0,0,8)
  }
  for(const a of [0,PI*.61,PI*1.44]){
    s.oval(0xffb6cf,.346*cos(a),.346*sin(a),.245,.013,.051,.008,a)
    s.oval(0xffb6cf,.346*cos(a+.22),.346*sin(a+.22),.245,.012)
  }
}

function iceCream(s:Sculpt){
  s.add(new T.ConeGeometry(.305,.51,24).scale(1,1,.8),0xc5611b,0,-.355,0,PI)
  // Opposing spirals embedded in the cone form raised waffle diamonds.
  for(const d of [-1,1])for(let j=0;j<8;j++){
    s.line(0xffac3f,.012,Array.from({length:8},(_,i)=>{
      const h=.072+.06*i,a=j*tau/8+d*2.67*h/.51
      return [.6*h*sin(a),h-.61,.48*h*cos(a)]
    }))
  }
  s.add(new T.TorusGeometry(.27,.032,7,24).scale(1,.8,1),0xffbf50,0,-.16,0,0,PI/2)
  s.oval(0x39cfee,0,.13,0,.475,.376,.35,0,0,0,28)
  for(let i=1;i<12;i++){
    const a=i*tau/12
    s.oval(0x37bbed,.282*sin(a),-.116+.014*sin(3*a),.188*cos(a),.116,.099,.081)
  }
  s.oval(0x47dbef,-.256,-.214,.152,.045,.1,.045)
  s.oval(cream,0,.342,0,.412,.182,.324,0,0,0,24)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    s.oval(cream,.325*sin(a),.345+.015*sin(3*a),.263*cos(a),.101,.088,.08,0,0,0,12)
  }
  s.oval(0xfffeef,-.405,.148,.182,.024,.049,.012,-.12,0,-.74)
  s.oval(0xc2fff3,-.416,.072,.159,.017)
}

function cherry(s:Sculpt){
  s.oval(0xdb063a,0,.065,0,.118,.108,.109,0,0,0,16)
  s.line(0x702327,.014,[[0,.14,0],[.024,.208,0],[.081,.222,0]])
  s.oval(0x3cd466,.114,.196,0,.102,.046,.041,-.4)
  s.oval(0xffdfba,-.04,.118,.086,.027,.018,.012,.44)
}

export function treatBody(parent:T.Group,kind:'donut'|'ice'){
  if(kind==='ice'){
    part(parent,'boss:ice:scoop',[0,0,0],iceCream)
    const fruit=part(parent,'boss:ice:cherry',[0,.473,.044],cherry)
    return (t:number,charge:boolean)=>{
      fruit.rotation.z=(charge?.26:.13)*sin(6*t)
    }
  }
  const wheel=part(parent,'boss:donut:wheel',[0,0,0],doughnut)
  wheel.scale.set(1.08,1.08,1)
  let last=0
  return (t:number,charge:boolean)=>{
    if(t===0)wheel.rotation.z=0
    else wheel.rotation.z+=(charge?8:1.7)*Math.min(.1,Math.max(0,t-last))
    last=t
  }
}

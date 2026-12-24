import {Frame,type District,type XYZ} from './town-geometry'
import type {Pantheon} from './pantheon'

const {PI,sin,cos}=Math
const brick=0xcb7752,terra=0xb96746,lime=0xffdbac,stone=0xf8c991,lead=0xa6afb8
const circle=(r:number,y:number,a:number):XYZ=>[r*sin(a),y,r*cos(a)]

// Sweep a section around the vertical axis. The top of the drum, ledges,
// stepped rings, and the bronze lip are annuli, leaving a real opening.
function band(f:Frame,r:number,y:number,R:number,Y:number,ink:number,shade=1,n=80){
  const d=Math.hypot(Y-y,r-R),s=(Y-y)/d,v=(r-R)/d
  for(let i=0;i<n;i++){
    const a=2*PI*i/n,b=2*PI*(i+1)/n,t=(a+b)/2
    const light=f.light(s*sin(t),v,s*cos(t))*shade
    f.quad(ink,circle(r,y,a),circle(r,y,b),circle(R,Y,b),circle(R,Y,a),light*.96,light)
  }
}

function cupola(f:Frame){
  band(f,29.5,29,25,29.35,0xb69f8a)
  for(let i=0;i<6;i++){
    const r=25-i*1.14,y=29.35+i*1.08
    band(f,r,y,r,y+.87,0x786f69)
    band(f,r,y+.87,r-1.14,y+1.08,0xc3b5a1)
  }
  // Shallow exposed cap. Narrow standing seams run down the lead sheets.
  const profile=(r:number)=>44.05-.0264*(r*r-4.6*4.6)
  const count=32
  for(let j=0;j<8;j++){
    const r=18.16-j*1.695,R=r-1.695,y=profile(r),Y=profile(R)
    for(let i=0;i<count;i++){
      const a=i*2*PI/count,b=(i+1)*2*PI/count,t=(a+b)/2
      const angle=Math.atan(.0528*(r+R)/2),s=sin(angle)
      // The curved lead roof catches a broad patch of sun on one side.
      const glint=Math.exp(-((r*sin(t)+8)**2+(r*cos(t)+2)**2)/95)
      const light=f.light(s*sin(t),cos(angle),s*cos(t))*(1.14-r*.021)+glint*.9
      f.quad(lead,circle(r,y,a),circle(r,y,b),circle(R,Y,b),circle(R,Y,a),light*.95,light*1.04)
      f.quad(0x647380,circle(r,y+.04,a-.16/r),circle(r,y+.20,a),circle(R,Y+.20,a),circle(R,Y+.04,a-.16/R),light)
      f.quad(0xd5d8d5,circle(r,y+.2,a),circle(r,y+.04,a+.105/r),circle(R,Y+.04,a+.105/R),circle(R,Y+.2,a),light)
    }
    if(j===2||j===5)band(f,r,y+.028,r-.095,profile(r-.095)+.028,0x6a7983)
  }
  band(f,5.23,43.87,5.23,44.42,0x815031)
  band(f,5.23,44.42,4.43,44.45,0xf2c182)
  band(f,4.43,44.45,4.43,43.53,0x7b472d)
  band(f,4.43,43.53,6.7,40.2,0x583437,.85)
  // The dark soffit is visible down through the oculus from above.
  band(f,6.7,40.2,12.5,32,0x352130,.55)
  f.disk(0x211b2a,0,31.9,0,12.8,12.8,64)
}

// Pairs of relieving arches follow the cylinder, with a recessed brick
// field behind the curved courses. No pattern of rectangular windows.
function drum(f:Frame){
  const r=28.8
  for(const [y,h] of [[0,10],[10,20],[20,28.45]]){
    band(f,r,y,r,h,brick)
    const e=h===28.45?29.5:29.12
    band(f,r,h-.77,e,h-.59,0x9f513a)
    band(f,e,h-.59,e,h+.02,stone)
    band(f,e,h+.02,r,h+.1,lime)
  }
  band(f,29.5,28.47,29.5,29,0xf5d4a1)
  band(f,29.08,0,29.08,1.32,0xb86343)
  band(f,29.08,1.32,r,1.55,stone)
  function arch(t:number,y:number,w:number,h:number){
    const light=f.light(sin(t),.27,cos(t))
    function at(a:number,offset:number,z:number){
      return circle(r+z,y+(h+offset)*sin(a),t+(w+offset)*cos(a)/r)
    }
    for(let i=0;i<16;i++){
      const a=PI*i/16,b=PI*(i+1)/16
      const bottom=(v:number)=>circle(r+.09,y,t+w*cos(v)/r)
      f.quad(0xae593f,bottom(a),bottom(b),at(b,0,.09),at(a,0,.09),light*1.17,light*.82)
      f.quad(0x883e31,at(a,0,.14),at(b,0,.14),at(b,.26,.14),at(a,.26,.14),light)
      f.quad(i%3===1?0xf6b47a:0xed965e,at(a,.26,.16),at(b,.26,.16),at(b,.76,.16),at(a,.76,.16),light)
      f.quad(0x9e4733,at(a,.76,.15),at(b,.76,.15),at(b,.95,.15),at(a,.95,.15),light)
    }
  }
  for(let i=0;i<16;i++){
    const t=2*PI*i/16
    arch(t,20.3,4.39,i%2?3.7:4.7)
    if(i%2===0)arch(t,10.2,8.2,7.48)
    if(i%2){
      const g=f.shift(0,0,t)
      g.front(0x542d2b,0,25.95,r+.07,1.2,1.74)
      g.front(stone,0,25.03,r+.13,1.4,.19)
    }
  }
}

function porch(f:Frame){
  const g=f.shift(0,0,PI)
  g.box(terra,0,14.35,26.4,35.8,28.7,12.6)
  g.box(lime,0,28.65,26.4,36.2,.66,12.96)
  for(let i=0;i<3;i++)g.box(stone,0,.16+i*.31,39.7,37.4-i*.6,.32,22.6-i*.55)
  g.front(lime,0,7.2,32.75,35.75,12.6)
  g.front(0x694337,0,6.05,32.83,7.8,10.6)
  g.front(0x362a2a,0,5.38,32.87,6.15,9)
  for(let j=0;j<3;j++)for(let i=0;i<8;i++){
    if(j&&![0,2,5,7].includes(i))continue
    const x=(i-3.5)*4.8,z=48-j*4.8,p=g.shift(x,z)
    p.box(lime,0,1.2,0,2.18,.57,2.18)
    band(p,.91,1.45,.76,11.7,j?0xc28772:0xc9baa6,1,10)
    band(p,.77,11.7,1.11,12.68,lime,1,10)
    p.box(lime,0,12.87,0,2.31,.47,2.31)
  }
  g.box(stone,0,14,40.7,36.9,2,18.6)
  g.box(lime,0,15.05,40.7,37.8,.53,19.3)
  for(const side of [-1,1]){
    const x=side*18.9
    g.quad(0xd5af86,[0,15,50],[x,15,50],[0,20.36,50],[0,20.36,50])
    g.quad(lead,[0,20.43,31.9],[0,20.43,50.4],[x,15.4,50.4],[x,15.4,31.9],side<0?1.2:.8)
    g.quad(lime,[0,19.79,50.4],[0,20.43,50.4],[x,15.4,50.4],[x,14.76,50.4])
  }
}

// Remains of the Basilica of Neptune against the back of the rotunda.
// The roof follows the curve of the drum and stays outside it.
function rear(f:Frame){
  const depth=33.15
  for(let i=-12;i<12;i++){
    const a=i*2,b=a+2
    const edge=(u:number)=>Math.sqrt(28.76**2-u*u)
    f.quad(0xcc7753,[a,17,edge(a)],[b,17,edge(b)],[b,16.3,depth],[a,16.3,depth],i%3===0?1.13:1)
  }
  f.front(0xc57652,0,8.14,depth,48,16.32)
  for(const s of [-1,1]){
    const x=24*s
    f.quad(terra,[x,0,15],[x,0,depth],[x,16.3,depth],[x,17,15],f.light(s,0,0))
  }
  for(const x of [-20,-11,0,11,20]){
    const w=x===0?5:3.18
    f.front(0x884635,x,4.6,depth+.07,w*2,9.2)
    for(let i=0;i<12;i++){
      const pt=(k:number,r:number):XYZ=>[x+r*cos(k*PI/12),9.2+r*sin(k*PI/12),depth+.07]
      f.quad(0x884635,pt(i,w),pt(i+1,w),[x,9.2,depth+.07],[x,9.2,depth+.07],.91)
      f.quad(i%2?0xe89462:0xf2ae7e,pt(i,w),pt(i+1,w),pt(i+1,w+.68),pt(i,w+.68))
    }
  }
  for(const x of [-15.8,-6.6,6.6,15.8]){
    const h=x===6.6?12.3:x===-15.8?9.6:6.3
    const g=f.shift(x,depth+.57)
    g.box(lime,0,1.05,0,2.17,2.1,2.12)
    band(g,.86,2.1,.73,h,lime,1,10)
    g.disk(lime,0,h,0,.74)
    if(h>10)g.box(lime,0,h+.38,0,2.3,.81,2.2)
  }
  f.box(0xefbd8a,0,16.22,depth,48.3,.45,.71)
}

export function buildPantheon(world:District,p:Pantheon){
  world.anchor([p])
  const f=world.building(p.x,p.y).shift(p.x,p.y,p.angle)
  drum(f)
  porch(f)
  rear(f)
  cupola(f)
  world.shadow(p.x+3,p.y+2,33,32,.45)
}

export function macuteo(world:District,p:{x:number;y:number}){
  world.anchor([p])
  const f=world.building(p.x,p.y).shift(p.x,p.y,-.061)
  f.disk(0xebe1bf,0,.25,0,4.87,4.87,12)
  f.disk(0x53d5df,0,.31,0,4.43,4.43,12)
  f.box(stone,0,1,0,3.4,2,3.4)
  f.box(lime,0,2.84,0,2.52,2,2.52)
  f.box(stone,0,4,0,3,.46,3)
  for(let i=0;i<4;i++){
    const g=f.shift(0,0,PI*i/2)
    g.oval(lime,0,1.1,2,1.14,1.03,1)
    g.quad(terra,[-.72,4,.72],[.72,4,.72],[.47,10,.47],[-.47,10,.47],g.light(0,0,1))
    g.quad(stone,[-.47,10,.47],[.47,10,.47],[0,11,0],[0,11,0],g.light(0,.5,1))
  }
  f.oval(0xffc038,0,11.14,0,.46,.49,.46)
  f.box(0x543937,0,12,0,.23,1.56,.23)
  f.box(0x543937,0,12.21,0,1.03,.2,.21)
}

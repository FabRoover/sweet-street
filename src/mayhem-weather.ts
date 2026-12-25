import type {Point} from '../shared/types'
import type {Frame,Happening} from '../shared/play'
import {art} from './mayhem-art'

type C=CanvasRenderingContext2D
type Project=(p:Point,h?:number)=>Point
const tau=Math.PI*2
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const tones:Record<Happening,string>={
  rain:'#7b3a34',disco:'#241165',frenzy:'#ffab10',jelly:'#ff50a6',tiny:'#60d4ff',duck:'#2ecbe6',
  custard:'#ffcf2f',peas:'#8ebb23',mirage:'#bf65fc',rush:'#ff4583',pudding:'#90412a',
  rebellion:'#2ab24c',shrink:'#ffbe20',swap:'#6852c7',boss:'#b00c38'
}
const frac=(n:number)=>n-Math.floor(n)
function dot(c:C,x:number,y:number,r:number,colour:string){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=colour;c.fill()
}
function glint(c:C,x:number,y:number,r:number){
  c.beginPath();c.moveTo(x-r,y)
  c.quadraticCurveTo(x,y,x,y-r*1.36);c.quadraticCurveTo(x,y,x+r,y)
  c.quadraticCurveTo(x,y,x,y+r*1.36);c.quadraticCurveTo(x,y,x-r,y)
  c.fillStyle='white';c.fill()
}
function mirrorBall(c:C,t:number,x:number,y:number,r:number){
  c.save();c.translate(x,y)
  c.fillStyle='#2b1e4a';c.fillRect(-2,-y,4,y-r*.8)
  dot(c,0,0,r+2.5,'#2a1758');dot(c,0,0,r+1.2,'white');dot(c,0,0,r,'#443b96')
  c.clip()
  const tiles=['#ff92fc','#4deaff','#8d8dff','#fff','#ffe669','#69ffc9']
  for(let j=-4;j<4;j++){
    const b=Math.sin(j*Math.PI/8)*r,h=Math.sin((j+1)*Math.PI/8)*r-b
    const width=r*Math.cos((j+.5)*Math.PI/8)
    for(let i=0;i<16;i++){
      const phase=i*Math.PI/8+t
      if(Math.cos(phase)<0)continue
      const a=Math.sin(phase-Math.PI/16)*width,d=Math.sin(phase+Math.PI/16)*width-a
      if(d<.4)continue
      c.fillStyle=tiles[(j+24+i*5)%tiles.length]
      c.fillRect(a,b,Math.max(.1,d-.7),h-.65)
    }
  }
  const glass=c.createRadialGradient(-.4*r,-.55*r,.1*r,0,0,r)
  glass.addColorStop(0,'#ffffffb0');glass.addColorStop(.44,'#ffffff00');glass.addColorStop(1,'#2e0066a0')
  c.fillStyle=glass;c.fillRect(-r,-r,2*r,2*r)
  c.restore()
  glint(c,x-.52*r,y-.6*r,r*.43);glint(c,x+r*.73,y+r*.31,r*.28)
}
function disco(c:C,t:number,w:number,h:number){
  const x=w*.81,r=Math.max(16,Math.min(w,h)*.042),y=Math.max(97,h*.20)
  c.fillStyle='#2e116633';c.fillRect(0,0,w,h)
  c.save()
  c.globalCompositeOperation='screen'
  const colours=['#46ecff','#fe30bc','#ffd555','#6affce','#835aff']
  for(const [i,col] of colours.entries()){
    const aim=w*(i*.25+.22*Math.sin(t*1.75+i*1.15))
    const shaft=c.createLinearGradient(x,y,aim,h)
    shaft.addColorStop(0,col+'96');shaft.addColorStop(.6,col+'35');shaft.addColorStop(1,col+'0d')
    c.fillStyle=shaft
    c.beginPath();c.moveTo(x,y);c.lineTo(aim-w*.1,h);c.lineTo(aim+w*.1,h);c.closePath();c.fill()
  }
  const size=Math.min(w,h)*.043
  for(let i=0;i<32;i++){
    const a=frac(i*.618+t*.061)*w,b=frac(i*.325+t*.026)*h
    c.beginPath();c.ellipse(a,b,size,size*.56,0,0,tau)
    c.fillStyle=colours[i%colours.length]+'65';c.fill()
  }
  c.restore();mirrorBall(c,t,x,y,r)
}
function chocolate(c:C,t:number,w:number,h:number){
  c.beginPath();c.moveTo(0,0)
  const steps=Math.ceil(w/39),dx=w/steps
  for(let i=0;i<steps;i++){
    const x=i*dx,dip=10+17*(.5+.5*Math.sin(i*1.42+t*2))
    c.lineTo(x,5)
    c.bezierCurveTo(x+dx*.22,5,x+dx*.16,dip,x+dx*.46,dip)
    c.bezierCurveTo(x+dx*.72,dip,x+dx*.64,5,x+dx,5)
  }
  c.lineTo(w,0);c.closePath()
  c.fillStyle='#8e4325';c.fill();c.lineWidth=3;c.strokeStyle='#462036';c.stroke()
  for(let i=0;i<steps;i+=2)dot(c,i*dx+dx*.4,5,2,'#ffb376')
  // Thin syrup streaks are deliberately confined to the screen edges.
  for(let i=0;i<14;i++){
    const x=(i%2===0?0:w)+(i%2===0?1:-1)*(.016+.11*frac(.56*i))*w
    const y=frac(t*.49+.311*i)*h
    c.beginPath();c.moveTo(x,y);c.lineTo(x+2,y+16)
    c.strokeStyle='#812c26b5';c.lineCap='round';c.lineWidth=3;c.stroke()
  }
}
function juice(c:C,t:number,w:number,h:number){
  // Citrus wheels drift up either side, leaving the race area clear.
  for(let i=0;i<14;i++){
    const u=frac(i*.357-t*.16),x=(i%2?0:w)+Math.sin(i+t*2)*12
    const y=u*(h+70)-35,r=14+8*Math.cos(i*1.5)
    const lime=(i%3===1)
    dot(c,x,y,r+2,'#2d185b');dot(c,x,y,r,'#ffffdf');dot(c,x,y,r*.83,lime?'#9ae537':'#ff9322')
    c.beginPath()
    for(let j=0;j<6;j++){
      const a=t*(i%2?1:-1)+tau*j/6
      c.moveTo(x,y);c.lineTo(x+Math.cos(a)*r*.86,y+Math.sin(a)*r*.86)
    }
    c.lineWidth=1.8;c.strokeStyle='#fff8c2';c.stroke()
    dot(c,x,y,r*.19,'#fff8ca')
  }
  const confetti=['#de285d','#fffd40','#81fb80','#fff']
  for(let i=0;i<34;i++){
    const x=frac(.1781*i+.022*Math.sin(t*4+i))*w,y=h*frac(.618*i-t*.22)
    if(x>w*.21&&x<w*.79&&y>h*.18&&y<h*.82)continue
    c.save();c.translate(x,y);c.rotate(i+t*5)
    c.fillStyle=confetti[i%4];c.fillRect(-2,-4,4,8);c.restore()
  }
}
function jelly(c:C,t:number,w:number,h:number){
  for(const side of [1,-1]){
    c.save();c.translate(0,side===1?0:h);c.scale(1,side)
    c.beginPath();c.moveTo(0,0)
    for(let x=0;x<=w+8;x+=8){
      const y=14+8*Math.sin(x*.051+t*3.7)+4*Math.sin(x*.028-t*5.7)
      c.lineTo(x,y)
    }
    c.lineTo(w,0);c.fillStyle='#f42787ad';c.fill()
    c.strokeStyle='#ffdbef';c.lineWidth=2;c.stroke()
    c.restore()
  }
  // Soft elliptical ripples make the bouncing roofs and runners read as
  // a town-wide effect instead of a camera shake.
  for(let i=0;i<3;i++){
    const phase=frac(t*.58+i/3),radius=Math.hypot(w,h)*phase
    c.beginPath();c.ellipse(w*.5,h*.51,radius,radius*.66,0,0,tau)
    c.strokeStyle='rgba(255,130,214,'+Math.sin(phase*Math.PI)*.35+')'
    c.lineWidth=6;c.stroke()
  }
}
function clouds(c:C,t:number,w:number,h:number){
  for(let i=0;i<26;i++){
    const a=tau*i/26,r=.45+frac(i*.31-t*.7)*.18
    c.beginPath();c.moveTo(w*(.5+r*Math.cos(a)),h*(.5+r*Math.sin(a)))
    c.lineTo(w*(.5+(r+.09)*Math.cos(a)),h*(.5+(r+.09)*Math.sin(a)))
    c.lineWidth=2;c.strokeStyle='#ffffff99';c.stroke()
  }
  for(let i=0;i<12;i++){
    const x=i%2===0?w:0,y=frac(.271*i+t*.031)*h
    const r=Math.min(w,h)*.06
    dot(c,x,y,r,'#ffffffd6')
    dot(c,x,y-r*1.14,r*.61,'#ffffffd6')
    dot(c,x,y+r*1.29,r*.53,'#ffffffd6')
  }
}
function bath(c:C,t:number,w:number,h:number){
  for(let i=0;i<17;i++){
    const r=5+8*frac(i*.31)
    const x=(i%2===0?0:w)+(i%2===0?1:-1)*(.022+.095*frac(.536*i))*w+7*Math.sin(i+t*2)
    const y=frac(.271*i-t*.093)*h
    dot(c,x,y,r,'#87eeff62');c.lineWidth=1.65;c.strokeStyle='#fff9';c.stroke()
    dot(c,x-r*.32,y-r*.4,r*.23,'#ffffffcb')
  }
}
function direction(c:C,w:number,h:number,at:Point,kind:'duck'|'pudding'){
  const dx=at.x-w*.5,dy=at.y-h*.51
  const k=Math.max(Math.abs(dx)/(w*.49),Math.abs(dy)/(h*.48))
  if(k<=1)return
  // Always show where the giant hazard is when it's off screen.
  const x=w*.5+dx*.72/k,y=h*.51+dy*.64/k
  c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx))
  c.beginPath();c.moveTo(22,0);c.lineTo(11,-9);c.lineTo(11,9);c.closePath()
  c.fillStyle='#ffd334';c.strokeStyle='#42205e';c.lineWidth=2;c.fill();c.stroke();c.restore()
  dot(c,x,y,14,'#321a66')
  c.drawImage(art(kind),x-15,y-15,30,30)
}
function rush(c:C,t:number,w:number,h:number){
  const colours=['#fffbde','#ffaddb','#d6feff']
  c.save();c.translate(w*.5,h*.5)
  for(let i=0;i<45;i++){
    const a=i*tau/45,r=.4+.19*frac(i*.82+t*1.1)
    const x=w*Math.cos(a),y=h*Math.sin(a)
    c.beginPath();c.moveTo(r*x,r*y)
    c.lineTo((r+.1)*x,(r+.1)*y)
    c.strokeStyle=colours[i%3]+'ba';c.lineWidth=1+i%4;c.stroke()
  }
  c.restore()
}
function shimmer(c:C,t:number,w:number,h:number){
  for(let i=0;i<18;i++){
    const x=(i%2?0:w)+(i%2?1:-1)*(.02+.11*frac(.45*i))*w
    const y=h*frac(i*.248-t*.071)
    glint(c,x,y,5+4*Math.sin(i+t*4))
  }
}
export function drawWeather(c:C,f:Frame,project:Project,_scale:number,w:number,h:number){
  const e=f.event
  if(!e||f.time<e.starts||f.time>=e.ends)return
  const intro=f.time-e.starts,exit=e.ends-f.time
  const t=reduced.matches?0:intro
  c.save()
  c.globalAlpha*=Math.min(1,intro*2.5,exit*2.5)
  // Keep the middle clear, particularly on narrow phones.
  c.save();c.translate(w/2,h/2);c.scale(w*.72,h*.72)
  const edge=c.createRadialGradient(0,0,.36,0,0,.94)
  edge.addColorStop(0,tones[e.kind]+'00');edge.addColorStop(1,tones[e.kind]+'ca')
  c.fillStyle=edge;c.fillRect(-1,-1,2,2);c.restore()
  switch(e.kind){
    case 'rain':chocolate(c,t,w,h);break
    case 'duck':bath(c,t,w,h);if(f.duck)direction(c,w,h,project(f.duck),'duck');break
    case 'pudding':if(f.rolling?.[0])direction(c,w,h,project(f.rolling[0]),'pudding');break
    case 'rush':rush(c,t,w,h);break
    case 'shrink':case 'mirage':shimmer(c,t,w,h);break
    case 'rebellion':
      for(const p of f.pieces)if(!p.hidden&&(p.kind==='broccoli'||p.kind==='carrot')){
        const q=project(p,9)
        glint(c,q.x+9,q.y,5+2*Math.sin(t*6))
        glint(c,q.x-9,q.y-6,4+2*Math.sin(t*6+2))
      }
      break
    case 'frenzy':juice(c,t,w,h);break
    case 'disco':disco(c,t,w,h);break
    case 'tiny':clouds(c,t,w,h);break
    case 'jelly':jelly(c,t,w,h);break
  }
  c.restore()
}

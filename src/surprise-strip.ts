import type {Happening} from '../shared/play'
import type {BossKind} from '../shared/survival'
import {art,type Art} from './mayhem-art'
import {portraitScene} from './survival'

let closeup:HTMLCanvasElement|undefined
const sprites=new Map<string,HTMLImageElement>()
const still=matchMedia('(prefers-reduced-motion: reduce)')
type Stamp=Art|'curl'|'candy'|'crown'|'broccoli'|'apple'|'choco'
export function drawStrip(c:CanvasRenderingContext2D,kind:Happening,seconds:number,boss:BossKind='count'){
  const t=still.matches?.55:(seconds/1.9)%1
  c.clearRect(0,0,128,58)
  c.save();c.lineCap='round';c.lineJoin='round'
  if(kind==='boss'){
    if(!closeup){closeup=document.createElement('canvas');closeup.width=220;closeup.height=188}
    portraitScene(closeup.getContext('2d')!,boss,t*2.6)
    c.drawImage(closeup,8,-15,112,90);c.restore();return
  }
  const icon=(key:Stamp,x:number,y:number,size:number,turn=0)=>{
    let image:CanvasImageSource
    if(['curl','broccoli','candy','choco','crown','apple'].includes(key)){
      let a=sprites.get(key)
      if(!a){a=new Image();a.src='./icons/'+key+'.png';sprites.set(key,a)}
      if(!a.naturalWidth)return
      image=a
    }else image=art(key as Art)
    c.save();c.translate(x,y);c.rotate(turn);c.drawImage(image,-size/2,-size/2,size,size);c.restore()
  }
  const trail=(x:number,y:number,s:string)=>{
    c.strokeStyle=s;c.lineWidth=3
    for(let j=0;j<3;j++){
      c.beginPath();c.moveTo(x-15,y+j*5);c.lineTo(x-28+(j%2)*7,y+j*5);c.stroke()
    }
  }
  const arc=Math.sin(t*Math.PI),bob=Math.abs(Math.sin(6*Math.PI*t))
  const run=(x:number,size=30,y=33)=>icon('curl',x,y-4*bob,size,.1*Math.sin(t*19))
  const path=(pts:number[][])=>{
    c.beginPath();for(const [x,y] of pts)c.lineTo(x,y)
    c.lineWidth=11;c.strokeStyle='#4b2152';c.stroke()
    c.lineWidth=2;c.strokeStyle='#fff7b8';c.setLineDash([3,5]);c.stroke();c.setLineDash([])
  }
  path([[6,46],[122,46]])
  const x=16+96*t,hit=t>.6
  switch(kind){
    case 'rain':case 'duck':
      if(kind==='rain'){
        icon('target',48,43,26)
        icon(t<.68?'bar':'splat',48,Math.min(42,t*80-12),32)
      }else icon('duck',32+20*t,27,49,.13*Math.sin(13*t))
      trail(40+67*t,28,'#ffed71');run(40+67*t);break
    case 'mirage':
      icon('decoy',20,26+3*bob,34,-.15);icon('decoy',108,26-3*bob,34,.15)
      icon('crown',64,19,35+4*arc);run(24+40*Math.min(t*1.6,1),23,47);break
    case 'jelly':case 'rush':
      path([[72,44],[72,14],[122,14]])
      if(kind==='rush'){
        const h=t*134
        const step=Math.min(h,56)+16+Math.max(0,h-86)
        const y=39-Math.max(0,Math.min(h-56,26))
        trail(step,y-4,'#ffec67');run(step,25,y)
      }else run(x+Math.sin(t*14)*6,32+6*Math.sin(t*14),32+Math.sin(14*t)*6)
      break
    case 'custard':case 'pudding':
      if(kind==='custard')for(const q of [45,64,81])icon('custard',q,41,33)
      else icon('pudding',96-54*t,29,36,-6*t)
      trail(x,27,'#6cfcff');run(x);break
    case 'peas':case 'rebellion':
      if(t<.73)icon('candy',100,34,26)
      else icon('splat',102,44,24)
      run(x*.78-4,26);icon(kind==='peas'?'pea':'broccoli',x*.78+31,28,37,kind==='peas'?t*7:.14*bob);break
    case 'tiny':case 'swap':
      if(!hit)icon('candy',63+22*t,38,23)
      else icon('splat',75,42,27)
      run(x,kind==='tiny'?46:30,kind==='tiny'?26:34);break
    case 'disco':
      icon('candy',76+Math.floor(t*3)*12,34,27)
      c.font='bold 26px sans-serif';c.fillStyle='#5dffef'
      c.fillText('♫',64,23-3*bob);run(x*.55);break
    case 'shrink':case 'frenzy':
      if(kind==='shrink')icon('crown',89,25,48)
      else for(const a of [46,76,106])if(x<a)icon('apple',a,32,24)
      if(hit)trail(x,31,'#ffdf41')
      run(x,kind==='shrink'?19:31)
  }
  c.restore()
}

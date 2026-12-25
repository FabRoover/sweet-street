import type {Power} from '../shared/play'

// The sticker, queued button, guide and in-race prompts use the same name.
export function powerName(kind:Power){
  return kind.charAt(0).toUpperCase()+kind.slice(1)
}

// All street stickers have a bold silhouette at phone size. Draw them once,
// then use the same artwork for the help cards, Three sprites and flat view.
export const powerColour:Record<Power,string>={
  banana:'#fff54a', chicken:'#ffaf48', toot:'#bdff45', giant:'#ff84a3',
  bubble:'#59faff', vacuum:'#ff86fc', clones:'#a8adff'
}
const bases:Record<Power,string>={
  banana:'#ff9429', chicken:'#f34830', toot:'#1db172', giant:'#ab1366',
  bubble:'#164de9', vacuum:'#9122d1', clones:'#5236df'
}
type C=CanvasRenderingContext2D
type Paint=string|CanvasGradient
const ink='#26153c',white='#fff',tau=Math.PI*2
function paint(c:C,fill:Paint,stroke:Paint,width:number){
  if(fill){c.fillStyle=fill;c.fill()}
  if(width){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function path(c:C,d:string,fill:Paint,line=ink,width=5){
  const p=new Path2D(d)
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(width){c.strokeStyle=line;c.lineWidth=width;c.stroke(p)}
}
function oval(c:C,x:number,y:number,w:number,h:number,fill:Paint,line=ink,width=0){
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau);paint(c,fill,line,width)
}
function shade(c:C,top:string,bottom:string){
  const g=c.createLinearGradient(0,-60,0,60)
  g.addColorStop(0,top);g.addColorStop(1,bottom);return g
}
function eye(c:C,x:number,y:number,r=8){
  oval(c,x,y,r,r*1.25,ink)
  oval(c,x-r*.22,y-r*.45,r*.37,r*.37,white)
}
function peel(c:C){
  path(c,'M-6 -11 Q-11 -28 -5 -51 L8 -52 L11 -14 Q16 5 38 7 Q54 7 57 16 Q35 35 12 23 Q12 39 3 53 Q-19 48 -19 24 Q-43 37 -58 23 Q-53 13 -33 9 Q-9 2 -6 -11Z',shade(c,'#ffff98','#ffba03'),ink,7)
  path(c,'M-5 -47 L8 -48','',ink,8)
  path(c,'M-23 26 Q-15 20 -12 9 M17 25 Q8 20 8 11','',ink,5)
  path(c,'M-42 19 Q-13 10 -6 -7 L1 -34 M-9 19 Q-8 34 2 39','',white,6)
}
function bird(c:C){
  path(c,'M-23 -19 C-52 -34 -31 -59 -14 -43 C-11 -70 20 -62 16 -42 C39 -50 42 -23 23 -16Z','#ff2b3c',ink,6)
  oval(c,0,6,48,40,shade(c,white,'#ffebd2'),ink,7)
  eye(c,-21,1);eye(c,21,1)
  path(c,'M-17 18 Q0 -3 17 18 L0 33Z','#ffb400')
  oval(c,-32,16,8,5,'#ff847a');oval(c,32,16,8,5,'#ff847a')
}
function toot(c:C){
  path(c,'M-54 28 Q-36 28 -34 13 Q-67 -9 -32 -25 Q-22 -63 10 -40 Q38 -48 37 -19 Q70 -6 47 17 Q40 49 15 33 Q-7 51 -17 31 Q-36 41 -54 28Z',shade(c,'#efff95','#46d54f'),ink,7)
  path(c,'M-33 -8 Q-19 -7 -19 -21 Q-16 -35 -3 -29','',white,8)
  path(c,'M-56 -31 L-43 -23 M-53 1 L-42 4 M-31 50 L-19 41','',ink,6)
  eye(c,2,-8,6);eye(c,31,-6,6)
  path(c,'M-4 8 Q10 25 26 10 M-1 2 L-8 10','')
}
function giant(c:C){
  // A huge stomping trainer.
  path(c,'M-39 -27 L-33 -45 L-2 -45 L22 -7 Q61 -7 53 25 L-47 25 Z','#ff344f',ink,7)
  path(c,'M-42 -34 L-38 -52 L1 -51 L3 -31Z',white)
  path(c,'M-49 9 Q-27 2 -6 11 Q20 20 53 10 L53 28 Q29 37 -2 30 Q-24 24 -49 28Z','#ffe151')
  path(c,'M-2 -16 L6 -20 M5 -5 L14 -9','',white,6)
  path(c,'M-45 39 L-56 50 M-23 38 L-24 51 M33 43 L42 54','',ink,7)
}
function bubble(c:C,x:number,y:number,r:number){
  const g=c.createRadialGradient(x-r*.4,y-r*.45,r*.07,x,y,r)
  g.addColorStop(0,'#94f7ff');g.addColorStop(.68,'#257bff')
  g.addColorStop(.91,'#dc8bff');g.addColorStop(1,'#fff')
  oval(c,x,y,r,r,g,ink,5)
  c.beginPath();c.arc(x,y,r*.74,3.58,4.6);c.lineWidth=r*.22;c.strokeStyle=white;c.stroke()
}
function twin(c:C,offset:number,colour:string){
  c.save();c.translate(offset,offset*.36)
  oval(c,0,4,37,34,colour,ink,6)
  path(c,'M-28 -12 L-24 -40 L-3 -27 L6 -25 L27 -39 L30 -9',colour,ink,6)
  eye(c,-15,3,6);eye(c,13,3,6)
  path(c,'M-8 17 Q0 23 8 17','')
  c.restore()
}
function vacuum(c:C){
  path(c,'M-48 -16 L-25 -17 L13 20 L5 43 L-55 43Z','#ff4160',ink,7)
  path(c,'M-27 -16 Q-35 -52 0 -46 Q33 -44 19 -3 L36 9','',ink,18)
  path(c,'M-27 -16 Q-35 -52 0 -46 Q33 -44 19 -3 L36 9','',white,7)
  path(c,'M4 25 L20 1 L47 -4 L56 18 L25 34Z','#ffe357')
  oval(c,-30,28,17,17,'#5bc9ff',ink,6)
  oval(c,-32,26,6,6,white)
  path(c,'M42 -16 L49 -32 M32 -17 L32 -26','',ink,6)
}
function sticker(c:C,kind:Power,caption:boolean){
  const fill=powerColour[kind]
  c.save()
  if(caption){c.translate(0,-24);c.scale(.88,.88)}
  c.rotate(Math.PI/6)
  c.beginPath()
  for(let i=0;i<6;i++){
    const a=i*tau/6
    c.lineTo(82*Math.cos(a),82*Math.sin(a))
  }
  c.closePath();c.rotate(-Math.PI/6)
  paint(c,shade(c,fill,bases[kind]),ink,18)
  c.strokeStyle=white;c.lineWidth=7;c.stroke()
  switch(kind){
    case 'banana':peel(c);break
    case 'chicken':bird(c);break
    case 'toot':toot(c);break
    case 'giant':giant(c);break
    case 'bubble':
      bubble(c,-9,8,44);bubble(c,35,-36,20)
      eye(c,-21,9,6);eye(c,9,9,6);oval(c,-7,26,7,8,ink)
      break
    case 'vacuum':vacuum(c);break
    case 'clones':twin(c,-20,'#60f5ff');twin(c,19,'#ffe2e2');break
  }
  c.restore()
  if(!caption)return
  c.font='42px "Lilita One", sans-serif'
  const title=powerName(kind)
  const w=Math.min(198,c.measureText(title).width+32)
  c.beginPath();c.roundRect(-w/2,41,w,57,26)
  paint(c,ink,fill,6)
  c.fillStyle=white;c.textAlign='center';c.textBaseline='middle';c.fillText(title,0,72,w-18)
}
function bar(c:C){
  c.save();c.rotate(.34)
  path(c,'M-51 -72 H46 L57 -62 V68 L46 78 H-48 L-56 70 V-62Z','#4d201e',ink,9)
  for(const y of [-47,0,47])for(const x of [-24,24]){
    c.beginPath();c.roundRect(x-21,y-20,42,40,6);paint(c,'#b85736','#58212c',4)
    c.beginPath();c.roundRect(x-15,y-14,30,26,4);paint(c,'#8a3926','#803122',3)
    path(c,`M${x-15} ${y-10} v-4 h26`,'','#ffb66c',5)
  }
  c.restore()
}
function duck(c:C){
  c.save();c.translate(0,11);c.rotate(-.09)
  path(c,'M-89 -14 Q-61 14 -38 -10 Q14 -49 64 -10 C106 36 46 85 -24 67 Q-90 57 -89 -14Z',shade(c,'#fffb6c','#ffad01'),ink,7)
  path(c,'M-62 4 Q-5 -31 14 13 C17 54 -41 64 -62 4Z','#ffed46')
  oval(c,27,-33,49,49,shade(c,'#fff986','#ffbf00'),ink,7)
  path(c,'M-4 -59 Q5 -72 24 -71','',white,8)
  eye(c,40,-44,10)
  oval(c,17,-24,11,6,'#ff8e4f')
  path(c,'M57 -28 Q63 -35 84 -34 Q109 -28 82 -13 Q65 -2 53 -17Z','#ff792c',ink,6)
  c.translate(12,-80);c.rotate(-.22)
  oval(c,0,-9,17,14,white,ink,4)
  oval(c,0,-22,6,6,'#fc3656',ink,4)
  path(c,'M-22 -6 H22 L25 3 H-24Z','#338dff',ink,4)
  c.restore()
}
function bullseye(c:C){
  oval(c,0,0,94,94,'#ff202d52',ink,9)
  c.setLineDash([26,17])
  oval(c,0,0,88,88,'','#fffabe',13)
  c.setLineDash([])
  oval(c,0,0,34,34,'#ed3141',white,7)
  path(c,'M0 -18 V3 M0 16 V17','',white,10)
}
function puddle(c:C){
  path(c,'M-59 -7 C-92 -83 -32 -35 -23 -66 Q0 -106 40 -58 Q105 -56 67 9 C106 61 72 75 35 50 Q-11 98 -39 52 C-85 62 -97 17 -59 -7Z',shade(c,'#bd6a4d','#572019'),ink,6)
  path(c,'M-38 -38 Q-20 -35 -7 -59 M17 -57 L24 -50','','#f7b58b',8)
}

function custard(c:C){
  path(c,'M-88 -24 C-102 -54 -59 -77 -32 -66 Q-20 -99 33 -84 Q66 -80 62 -58 C102 -52 104 -4 82 9 Q97 50 58 53 C32 103 -18 99 -45 71 C-87 79 -102 31 -80 19 Q-112 6 -88 -24Z',shade(c,'#fffc98','#ffb019'),'#ce6b0d',7)
  path(c,'M-70 -28 Q-67 -48 -31 -45 Q-17 -76 17 -67 M31 -65 L36 -63','',white,9)
  path(c,'M-45 43 Q-27 66 4 59 M18 52 L22 49','','#f29500',8)
  oval(c,42,-18,15,10,'#ffb50d')
  oval(c,40,-22,12,8,'#fffdd2')
  oval(c,60,12,6,5,white)
}
function decoy(c:C){
  c.rotate(.1)
  path(c,'M-74 49 L-90 -49 L-37 -15 L0 -74 L37 -15 L90 -49 L74 49 Q0 74 -74 49Z',shade(c,'#fff873','#ff8d0a'),ink,9)
  for(const [x,y] of [[-90,-49],[0,-74],[90,-49]])oval(c,x,y,13,13,'#ffec4f',ink,6)
  path(c,'M-74 46 Q0 64 74 46 L74 70 Q0 91 -74 70Z','#ffee4c',ink,7)
  path(c,'M0 46 L14 64 L0 83 L-14 64Z','#7ae4ff',ink,5)
  path(c,'M-55 59 L-42 62 M42 62 L55 59 M-74 -23 L-67 15','',white,8)
  eye(c,-38,11,12)
  path(c,'M45 -1 L26 9 L45 17 M-13 23 Q-4 40 14 23','',ink,8)
}
function roller(c:C,pudding:boolean){
  const g=c.createRadialGradient(-35,-40,16,0,12,89)
  const cols=pudding?['#e88354','#a54c31','#5d1d32']:['#eaff7c','#9ed724','#128345']
  g.addColorStop(0,cols[0]);g.addColorStop(.72,cols[1]);g.addColorStop(1,cols[2])
  c.translate(0,8);oval(c,0,0,87,87,g,ink,7)
  if(pudding){
    path(c,'M-84 -30 Q-72 -85 0 -87 Q75 -83 84 -30 Q69 -39 63 -22 Q54 -5 39 -20 Q34 -42 19 -27 Q9 -10 -4 -20 Q-21 -47 -36 -21 Q-57 -5 -63 -30 Q-66 -40 -84 -30Z',shade(c,white,'#ffd388'),ink,6)
    path(c,'M0 -82 Q7 -109 28 -105','','#5f4e0a',6)
    oval(c,0,-85,19,19,'#ff3151',ink,5);oval(c,-5,-93,5,5,white)
    path(c,'M-52 -7 L-23 3 M23 3 L52 -7','',ink,8)
  }else{
    path(c,'M-14 -66 Q-52 -64 -58 -100 Q-12 -104 2 -77 Q15 -112 58 -100 Q51 -62 7 -67 Q1 -54 -14 -66Z','#54ce46',ink,6)
    path(c,'M-57 -27 Q-54 -41 -36 -49','',white,9)
  }
  for(const side of [-1,1]){
    eye(c,side*36,12,12)
    oval(c,side*53,31,12,7,pudding?'#ff7556':'#ee8b58')
  }
  path(c,'M-17 30 Q0 38 17 30 Q15 62 0 59 Q-17 57 -17 30Z',ink,ink,5)
  oval(c,0,49,9,6,'#ff6494')
}
export type Art=Power|'peel'|'duck'|'bar'|'target'|'splat'|'shadow'|'custard'|'decoy'|'pea'|'pudding'
const images=new Map<Art,HTMLCanvasElement>()
function illustration(kind:Art,caption:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=kind==='duck'?432:216
  const c=canvas.getContext('2d')!
  if(kind==='duck')c.scale(2,2)
  c.translate(108,108);c.lineCap=c.lineJoin='round'
  switch(kind){
    case 'peel':c.scale(1.6,1.6);peel(c);break
    case 'duck':duck(c);break
    case 'bar':bar(c);break
    case 'target':bullseye(c);break
    case 'splat':puddle(c);break
    case 'custard':custard(c);break
    case 'decoy':decoy(c);break
    case 'pea':case 'pudding':roller(c,kind==='pudding');break
    case 'shadow':oval(c,0,0,98,98,'#38163f50');break
    default:sticker(c,kind,caption)
  }
  return canvas
}
export function art(kind:Art){
  if(!images.has(kind))images.set(kind,illustration(kind,true))
  return images.get(kind)!
}
const icons=new Map<Power,string>()
export function powerIcon(kind:Power){
  if(!icons.has(kind))icons.set(kind,illustration(kind,false).toDataURL())
  return icons.get(kind)!
}

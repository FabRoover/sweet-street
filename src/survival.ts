import type {Frame, Seat} from '../shared/play'
import type {Point} from '../shared/types'
import type {Box} from './landing'
import {bossBar,bossLift,bossRadius,bossScale} from './boss-layout'
import {bossNames,doubleTroubleWindow,defeatLife,type BossKind,type Boss} from '../shared/survival'

type Pen=CanvasRenderingContext2D
const ink='#391639', cream='#fff9e6', tau=Math.PI*2

export function survivalHint(f:Frame):string{
  if(f.done||f.time<0)return ''
  const t=f.team
  const boss=!t&&f.bosses?.find(b=>!b.mini&&b.warning)
  if(boss)return bossNames[boss.kind]+' · Dodge the red lane!'
  if(f.bosses?.length&&f.time%7<3){
    if(f.bosses.some(b=>b.kind==='ice'))return 'Dash across ice to avoid slowing down!'
    return t?'Dash at the boss together!':'Dash into the boss to smash it!'
  }
  return ''
}

// Return a 58 × 64 tap target so the same go-to-street input works on
// the portrait. Keep the left side free of persistent controls.
export function drawRescueArrow(c:Pen,f:Frame,seat:Seat,project:(p:Point)=>Point,w:number,h:number,used:Box[]):Box|undefined{
  const trapped=f.team?.jelly
  if(!trapped||trapped.seat===seat||trapped.until<=f.time)return
  const at=project(f.players[trapped.seat])
  const clear=(x:number,y:number,rx:number,ry:number)=>
    x>=rx&&x<=w-rx&&y>=ry&&y<=h-ry&&!used.some(b=>Math.abs(x-b.x)<b.w+rx&&Math.abs(y-b.y)<b.h+ry)
  if(clear(at.x,at.y-20,14,18))return
  const origin=project(f.players[seat])
  const direction=Math.atan2(at.y-origin.y,at.x-origin.x)
  // Sample around all four edges. A blocked corner should push the
  // indicator along the edge rather than onto the player.
  let x=0,y=0,best=Infinity
  function consider(px:number,py:number){
    if(!clear(px,py,36,42))return
    const angle=Math.atan2(py-origin.y,px-origin.x)
    const cost=(1-Math.cos(direction-angle))*w+Math.hypot(at.x-px,at.y-py)
    if(cost<best){x=px;y=py;best=cost}
  }
  for(let dy=46;dy<h-44;dy+=10){consider(40,dy);consider(w-40,dy)}
  for(let dx=40;dx<w-39;dx+=10){consider(dx,48);consider(dx,h-54)}
  if(!Number.isFinite(best))return
  const img=document.querySelector<HTMLImageElement>('#p'+trapped.seat+' img')
  const left=trapped.until-f.time
  c.save()
  c.translate(x,y-5)
  c.lineJoin='round'
  c.save()
  c.rotate(Math.atan2(at.y-y+5,at.x-x))
  path(c,'M18 -12 L35 0 L18 12Z','#ffeb4a',ink,4)
  c.restore()
  oval(c,0,0,23,23,'#9b1b85',ink,4)
  c.beginPath();c.arc(0,0,21,-tau/4,tau*(left/4-.25))
  c.strokeStyle='#fff06b';c.lineWidth=4;c.stroke()
  if(img?.naturalWidth)c.drawImage(img,-17,-18,34,34)
  box(c,-22,14,44,21,10,left<1?'#ba1248':'#531059',cream,1.8)
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=cream
  c.font='15px "Lilita One",sans-serif'
  c.fillText((Math.ceil(left*10-1e-8)/10).toFixed(1)+'s',0,25)
  c.restore()
  return {x,y,w:29,h:32}
}

function fill(c:Pen,paint:string|CanvasGradient,line=ink,width=3){
  c.fillStyle=paint;c.fill()
  if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke()}
}
function oval(c:Pen,x:number,y:number,w:number,h:number,paint:string|CanvasGradient,line='',width=3){
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau);fill(c,paint,line,width)
}
function box(c:Pen,x:number,y:number,w:number,h:number,r:number,paint:string|CanvasGradient,line='',width=3){
  c.beginPath();c.roundRect(x,y,w,h,r);fill(c,paint,line,width)
}
function path(c:Pen,data:string,paint:string,line=ink,width=3){
  const p=new Path2D(data)
  if(paint){c.fillStyle=paint;c.fill(p)}
  if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke(p)}
}
function tint(c:Pen,top:string,mid:string,base:string){
  const light=c.createLinearGradient(-8,-30,8,31)
  light.addColorStop(0,top);light.addColorStop(.46,mid);light.addColorStop(1,base)
  return light
}
function sprinkles(c:Pen){
  for(let i=0;i<17;i++){
    c.save();c.rotate(i*tau/17);c.translate(0,-25-(i%3));c.rotate(i*1.4)
    box(c,-3,-1.5,6,3,1.5,['#ffdc43','#8affee','#faf0fa','#d41e66'][i%4])
    c.restore()
  }
}
// Rendered from the live rigs by art/boss-portraits.mjs. The vector
// fallback keeps a threat visible even during a slow or failed download.
const sheet=typeof Image!=='undefined'?new Image():undefined
if(sheet)sheet.src='./icons/bosses.webp'
const rows={count:0,donut:1,jelly:2,ice:3}
export function villain(c:Pen,b:Pick<Boss,'kind'|'charge'>,clock:number){
  if(sheet?.naturalWidth){
    const frame=Math.floor(clock*(b.charge?15:9))%12
    const side=34*1.7*bossScale
    c.drawImage(sheet,frame*160,rows[b.kind]*160,160,160,-side/2,-side/2,side,side)
    return
  }
  if(b.kind==='count'){
    path(c,'M-20 -9 L-39 -19 Q-33 -5 -39 29 Q-18 21 0 33 Q18 21 39 29 Q33 -5 39 -19 L20 -9Z','#ba104c')
    box(c,-23,-32,46,61,6,tint(c,'#f8bc72','#ab503a','#52223a'),ink,3.5)
    for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
      box(c,i*14-6,j*18-10,12,16,2,'#64273a')
      box(c,i*14-6,j*18-10,12,13,2,j===-1?'#be673e':'#9e402c')
      box(c,i*14-5,j*18-9,9,2,1,'#ffbd80')
    }
    path(c,'M-23 14 L-3 25 L-16 32Z M23 14 L3 25 L16 32Z',cream,ink,2)
    oval(c,0,26,6,6,'#ff3470','#ffd351',2.5)
    path(c,'M-15 -26 L-20 -39 L-8 -33 L0 -43 L8 -33 L20 -39 L15 -26Z','#ffda4e')
    oval(c,0,-33,3,3,'#eb2863')
  }else if(b.kind==='donut'){
    c.save();c.rotate(clock*(b.charge?9:2))
    oval(c,0,0,34,34,tint(c,'#ffefa1','#ffad37','#b64027'),ink,4)
    oval(c,0,-2,30,30,tint(c,'#ffd1e0','#ff73ac','#e82974'),'#cf235a',1.7)
    oval(c,0,0,10,10,'#6b2838','#e43572',2)
    sprinkles(c)
    c.restore()
    path(c,'M-16 -19 Q-10 -26 0 -25','','#fff4e8',3)
  }else if(b.kind==='ice'){
    path(c,'M-20 0 L0 37 L20 0Z','#f09b32')
    path(c,'M-10 14 L3 2 M-4 25 L15 5 M8 18 L-7 3 M14 10 L6 1','','#ffdd83',2)
    oval(c,0,-9,27,25,tint(c,'#f2fffb','#79e9f4','#5b63de'),ink,3.5)
    path(c,'M-23 -22 Q-18 -32 0 -33 Q20 -34 24 -19 Q21 -12 14 -18 Q8 -10 0 -17 Q-7 -13 -14 -19 Q-23 -12 -23 -22Z','#fff4fc','#5b63de',1.5)
    path(c,'M-18 2 Q-26 20 -16 17 Q-13 15 -12 7','#84ecef',ink,2)
    path(c,'M-2 -33 Q1 -43 12 -42','','#4c9854',3)
    oval(c,-1,-34,7,7,'#ef204b',ink,2);oval(c,-3,-36,2,2,cream)
    c.translate(0,-5)
  }else{
    c.beginPath();c.moveTo(-31,16)
    c.bezierCurveTo(-25,-18,-26,-29,0,-29);c.bezierCurveTo(26,-29,25,-18,31,16)
    c.bezierCurveTo(37,27,21,35,14,25);c.bezierCurveTo(9,34,-9,34,-14,25)
    c.bezierCurveTo(-21,35,-37,27,-31,16)
    fill(c,tint(c,'#ffcbfe','#dd48ee','#8010ad'),ink,3.5)
    path(c,'M-18 -11 Q-17 -21 -9 -21','','#ffedff',4)
    path(c,'M-13 19 L0 25 L13 19 L13 30 L0 25 L-13 30Z','#47f4ca',ink,2)
    oval(c,0,25,4,4,'#fff25c',ink,1.8)
    path(c,'M-11 -26 L-16 -37 L-6 -32 L0 -41 L6 -32 L16 -37 L11 -26Z','#ffd035')
  }
  for(const sign of [-1,1]){
    c.save();c.scale(sign,1)
    oval(c,11,-4,10,9,cream,ink,2)
    oval(c,8,-2,5,6,ink)
    oval(c,10,-4,1.8,1.8,cream)
    path(c,'M1 -7 L22 -15','',ink,4.5)
    c.restore()
  }
  path(c,'M-12 9 Q0 5 12 9 Q0 25 -12 9Z',ink)
  path(c,'M-11 9 L-5 9 L-7 15Z M11 9 L5 9 L7 15Z',cream,'')
}
// The same four villains perform their signature move in the warning card.
export function portraitScene(c:Pen,kind:BossKind,t:number,victory=false){
  c.clearRect(0,0,c.canvas.width,c.canvas.height)
  c.save();c.scale(c.canvas.width/110,c.canvas.height/94);c.translate(55,47)
  c.lineCap='round';c.lineJoin='round'
  const u=t%2.6/2.6,move=Math.sin(Math.PI*u)**2
  const face=(x:number,y:number,s:number)=>{
    c.save();c.translate(x,y);c.scale(s,s);villain(c,{kind,charge:true},t);c.restore()
  }
  if(victory){
    c.save();c.rotate(t*.25)
    for(let i=0;i<12;i++){
      c.rotate(tau/12)
      path(c,'M-5 -22 L0 -45 L5 -22Z',i%2?'#fff176':'#ffbf23','')
    }
    c.restore()
    c.rotate(-.2*Math.cos(8*t));face(0,0,.78)
  }else if(t>2.3){
    // Show the first Dash, then a different runner hitting the same target.
    const hit=t-2.3
    face(0,-3,.86-.17*Math.max(0,1-6*Math.min(Math.abs(hit-.35),Math.abs(hit-.88))))
    for(const side of [-1,1]){
      const phase=hit-(side===1?.53:0)
      if(phase<0||phase>.54)continue
      c.save();c.translate(side*(64-107*phase),0);c.scale(-side,1)
      path(c,'M-16 -18 L20 0 L-16 18 L-9 0Z',side===1?'#6bf7ff':'#ff68a0',cream,4)
      c.restore()
    }
    if(hit>.88){
      oval(c,12,22,30,22,'#ffdf4e',ink,4)
      c.fillStyle=ink;c.font='38px "Lilita One",sans-serif';c.textAlign='center';c.textBaseline='middle'
      c.fillText('×2',12,24)
    }
  }else if(kind==='count'||kind==='jelly'){
    const k=Math.min(1,Math.max(0,(move-.6)*4))
    face(0,1,.94*(1-k)+.02)
    if(k>0)for(const d of [-1,1])face(d*28*k,d*6*k,.61*k)
  }else{
    const ice=kind==='ice',x=t?72*move-36:0
    if(ice){
      for(let i=0;i<4;i++)oval(c,x-16-i*12,30-i%2*4,15,6,'#5ee0ff','#e0ffff',2)
    }else{
      box(c,-53,-10,106,23,8,'#ff496a','#fff6cd',2)
      for(let i=-48;i<50;i+=17)box(c,i,-1,8,3,1,cream)
    }
    face(x*.7,Math.sin(t*7)*3,ice?.85:.81)
  }
  c.restore()
}
function stampBoss(c:Pen,b:Boss,p:Point,r:number,t:number,crowded=false){
  c.save();c.translate(p.x,p.y)
  oval(c,0,0,r*.8,r*.32,'#51213855')
  c.translate(0,-r*(bossLift+(b.escaping?.24*Math.abs(Math.sin(t*10)):0)))
  c.scale(r/34,r/34)
  if(crowded)c.globalAlpha*=.57
  if(b.blink)c.globalAlpha*=.55
  c.rotate((b.escaping?.24:b.warning?.07:.035)*Math.sin(t*(b.escaping?10:b.warning?24:4)))
  villain(c,b,t)
  c.restore()
}

// In the non-WebGL renderer, paint these before the runners and crown.
export function drawFlatBosses(c:Pen,f:Frame,project:(p:Point)=>Point,scale:number){
  if(!f.bosses?.length)return
  const t=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:f.time
  for(const b of f.bosses)stampBoss(c,b,project(b),bossRadius(scale,b.mini),t)
}

type StreetOverlay={avoid:Box[];occupied:Box[]}
function clearFaces(c:Pen,street?:StreetOverlay){
  for(const q of street?.avoid??[]){
    c.beginPath()
    c.rect(-200,-200,c.canvas.width+400,c.canvas.height+400)
    c.moveTo(q.x+q.w,q.y)
    c.ellipse(q.x,q.y,q.w,q.h,0,0,tau)
    c.clip('evenodd')
  }
}

function drawHealth(c:Pen,b:Boss,p:Point,r:number,assisted:boolean,street?:StreetOverlay){
  if(b.mini)return
  const bar=bossBar(b,p,r,assisted,street?.avoid??[])
  street?.occupied.push(bar)
  const width=bar.width
  c.save();c.translate(bar.x,bar.y)
  box(c,-width/2-2,-5,width+4,10,5,'#411431',cream,1.5)
  const segment=(width+1)/b.max
  for(let i=0;i<b.hp;i++)box(c,-width/2+i*segment,-3,segment-1,6,2,'#ff4e67')
  if(b.warning){
    oval(c,width/2+5,0,10,10,'#f12b46',cream,2)
    c.font='16px "Lilita One",sans-serif';c.fillStyle=cream;c.fillText('!',width/2+5,1)
  }
  c.restore()
}

function lane(c:Pen,points:Point[],scale:number,t:number){
  c.save()
  c.beginPath()
  for(const p of points)c.lineTo(p.x,p.y)
  c.strokeStyle='#ffefda99';c.lineWidth=scale*3.6;c.stroke()
  c.strokeStyle='#f52744ac';c.lineWidth=scale*3;c.stroke()
  c.setLineDash([5,11]);c.lineDashOffset=-42*t;c.strokeStyle='#fffef4';c.lineWidth=3;c.stroke()
  c.setLineDash([])
  const p=points.at(-1)!
  oval(c,p.x,p.y,9,9,'#df1334',cream,2)
  c.fillStyle=cream;c.font='16px "Lilita One",sans-serif';c.fillText('!',p.x,p.y+1)
  c.restore()
}
function trapped(c:Pen,p:Point,r:number,left:number,t:number){
  c.save();c.translate(p.x,p.y)
  c.scale(r/34,r/34)
  c.beginPath();c.moveTo(-32,-6)
  c.bezierCurveTo(-30,-47,-21,-63,0,-63);c.bezierCurveTo(21,-63,30,-47,32,-6)
  c.bezierCurveTo(35,5,-35,5,-32,-6);c.closePath()
  fill(c,'#f53ec23d','#ad127c',5);c.strokeStyle='#ffbaf8';c.lineWidth=2.5;c.stroke()
  path(c,'M-19 -45 Q-16 -55 -10 -55','','#fff1ff',4)
  for(let i=0;i<3;i++)oval(c,18+i*4,-9-i*6+Math.sin(t*6+i),1.8,1.8,'#ffeafb')
  box(c,-23,2,46,6,3,ink)
  box(c,-21,3,Math.max(0,Math.min(42,42*left/4)),4,2,'#fd90fa')
  c.restore()
}
// The team hint already names the play. Celebrate on the street without
// covering either runner's name, the boss bar or the next turn.
function cheer(c:Pen,p:Point,age:number,r:number){
  if(age<0||age>=.8)return
  const phase=age/.8,radius=r*(.65+phase*.88)
  c.save();c.translate(p.x,p.y-r*.84)
  c.globalAlpha*=Math.min(1,(1-phase)*2.5)
  for(let i=0;i<12;i++){
    const angle=tau*i/12+phase*.4
    oval(c,Math.cos(angle)*radius,Math.sin(angle)*radius-phase*r*.35,
      3.4-phase,3.4-phase,['#fb50ac','#37f1cc','#ffe761'][i%3],cream,1)
  }
  c.restore()
}

// A mint star is meter energy. Only the solid pink heart awards a life.
// Keep these at shoe level, clear of faces, labels and boss warnings.
function prize(c:Pen,p:Point,points:number,heart:boolean,pop:number){
  c.save();c.translate(p.x,p.y);c.scale(pop,pop)
  if(heart){
    path(c,'M0 15 C-29 -2 -12 -22 0 -10 C12 -22 29 -2 0 15Z','#ff3471',ink,3)
    path(c,'M-11 -5 Q-10 -10 -6 -9','',cream,2.5)
  }else{
    path(c,'M0 -17 L6 -9 L17 -7 L12 3 L11 14 L0 11 L-11 14 L-12 3 L-17 -7 L-6 -9Z','#63ffcf','#164657',3)
    path(c,'M-11 -5 L-4 -7 L0 -12','',cream,2)
  }
  if(points){
    c.font='17px "Lilita One",sans-serif'
    if(heart){c.strokeStyle='#a20e4f';c.lineWidth=2;c.strokeText('+1',0,1)}
    c.fillStyle=heart?cream:ink;c.fillText('+'+points,0,1)
  }else{
    // Still boost both runners when there is no room for more energy.
    path(c,'M-7 -4 L-2 1 L-7 6 M1 -4 L6 1 L1 6','',ink,3)
  }
  c.restore()
}

function highFive(c:Pen,a:Point,b:Point,age:number,moving:boolean,street:StreetOverlay){
  // The link stretches with both runners, then dissolves before it can
  // span the playfield or look like a route to follow.
  const d=Math.hypot(a.x-b.x,a.y-b.y)
  if(d>245)return
  c.save()
  clearFaces(c,street)
  c.globalAlpha*=Math.min(1,(245-d)/75)
  const bend=Math.min(28,d*.29)
  c.beginPath();c.moveTo(a.x,a.y)
  c.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+bend,b.x,b.y)
  c.strokeStyle='#104553';c.lineWidth=8;c.stroke()
  c.strokeStyle='#38e8c2';c.lineWidth=5;c.stroke()
  c.strokeStyle=cream;c.lineWidth=1.6;c.stroke()
  const u=moving?Math.min(1,age*1.15):.33
  for(const t of [u,1-u]){
    c.save()
    c.translate(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t+2*t*(1-t)*bend)
    path(c,'M0 -9 L3 -3 L9 0 L3 3 L0 9 L-3 3 L-9 0 L-3 -3Z','#fff181','#164657',1.6)
    c.restore()
  }
  c.restore()
}

function teamwork(c:Pen,f:Frame,project:(p:Point)=>Point,r:number,moving:boolean,street?:StreetOverlay){
  const event=f.team?.cheer
  if(!event||event.kind==='Boss Down'||event.until<=f.time)return
  const age=Math.max(0,1.8+f.time-event.until)
  if(event.kind==='Double Trouble'){
    if(moving)cheer(c,project(event),age,r)
    return
  }
  const pair=event.kind==='High Five',jelly=event.kind==='Jelly Rescue'
  const a=project(f.players[event.who]),b=event.other===undefined?undefined:project(f.players[event.other])
  const occupied=street?.occupied??[]
  // Most waves have no boss, so the view hasn't needed face boxes yet.
  const avoid=street?.avoid.length?street.avoid:f.players.map(p=>{
    const {x,y}=project(p)
    return {x,y:y-r*.8,w:r*.74,h:r*.93}
  })
  function position(p:Point,side:number,shift=0){
    const mark={x:p.x,y:p.y+24,w:19,h:18}
    const blocked=(q:Box)=>Math.abs(mark.x-q.x)<q.w+mark.w&&Math.abs(mark.y-q.y)<q.h+mark.h
    for(const offset of [side*shift,side*24,-side*24,side*44,-side*44]){
      mark.x=p.x+offset
      if(!avoid.some(blocked)&&!occupied.some(blocked))break
      mark.x=p.x+side*shift
    }
    occupied.push(mark)
    return mark
  }
  c.save()
  c.globalAlpha*=Math.min(1,(1.8-age)*3)
  const pop=moving?1+.18*Math.sin(Math.PI*Math.min(1,age*3.2)):1
  const points=event.points??0
  if(pair&&b){
    // Split the pair evenly while both runners are on the same spot.
    const side=a.x<=b.x?-1:1,spread=Math.max(0,46-Math.abs(a.x-b.x))/2
    const first=position(a,side,spread),second=position(b,-side,spread)
    highFive(c,first,second,age,moving,{avoid,occupied})
    prize(c,first,points>0?1:0,false,pop)
    prize(c,second,points>1?1:0,false,pop)
  }else{
    if(moving)cheer(c,project(event),age,r)
    if(jelly&&event.healed)prize(c,position(b??project(event),1),1,true,pop)
    else if(points)prize(c,position(a,-1),points,false,pop)
  }
  c.restore()
}

function fireworks(c:Pen,p:Point,age:number,r:number){
  const u=Math.min(1,age/1.45)
  if(u<=0||u>=1)return
  c.save();c.translate(p.x,p.y-r);c.globalAlpha=Math.min(1,(1-u)*3)
  for(let i=0;i<30;i++){
    const a=i*2.4,d=r*(.9+(i%5)*.7)*(1-(1-u)**3)
    c.save();c.translate(d*Math.cos(a),d*Math.sin(a)+r*(2.9*u*u-2*u));c.rotate(a+u*4)
    box(c,-2,-4,4,8,1,['#ff4578','#ffd93d','#64fddd','#ffffff'][i%4]);c.restore()
  }
  c.restore()
}
export function drawSurvival(c:Pen,f:Frame,project:(p:Point)=>Point,scale:number,seat?:Seat,
    street?:StreetOverlay){
  const team=f.team
  if(!f.chaosWin&&!team?.jelly&&!team?.cheer&&!team?.defeats?.length&&!f.bosses?.length&&!f.ice?.length)return
  const t=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?0:f.time
  const r=Math.min(43,Math.max(24,scale*7.6))
  const size=street?bossRadius(scale):Math.min(r,34)
  c.save()
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineCap='round'
  for(const spot of f.ice??[]){
    const p=project(spot)
    oval(c,p.x,p.y,scale*5,scale*3,'#68e6ff8b','#cdfffe',2)
    c.save();c.translate(p.x,p.y)
    path(c,'M-4 3 L1 -3 M1 3 L4 -1','','#fffdff',2)
    c.restore()
  }
  if(f.bosses?.length){
    c.save()
    clearFaces(c,street)
    for(const b of f.bosses){
      if(b.lane)lane(c,b.lane.map(q=>project(q)),scale,t)
      if(b.charge||b.warning){
        const p=project(b)
        oval(c,p.x,p.y,size,size*.4,'#ff355033','#fff4be',2)
      }
    }
    c.restore()
  }
  for(const b of f.bosses??[]){
    const p=project(b),r=b.mini?size*.57:size
    if(!street){
      const close=f.players.some(q=>{
        const v=project(q)
        return Math.abs(v.x-p.x)<1.55*r&&Math.abs(v.y-p.y)<1.7*r
      })
      stampBoss(c,b,p,r,t,close)
    }
    const assist=b.assist&&b.assist.seat!==seat&&b.assist.until>f.time?b.assist:undefined
    drawHealth(c,b,p,r,!!assist,street)
    if(assist){
      // Circle the exact boss the teammate hit, even when the pair crosses.
      const left=(assist.until-f.time)/doubleTroubleWindow
      c.save()
      clearFaces(c,street)
      c.beginPath();c.arc(p.x,p.y-r*bossLift,r*1.26,-tau/4,tau*(left-.25))
      c.strokeStyle=ink;c.lineWidth=7;c.stroke()
      const pulse=t?(1+Math.sin(t*13))*.5:0
      c.strokeStyle='#fff34f';c.lineWidth=4+2*pulse;c.stroke()
      c.restore()
      const side=[1,-1].find(k=>!street?.avoid.some(v=>
        Math.abs(p.x+k*r-v.x)<v.w+19&&Math.abs(p.y-v.y)<v.h+16))??1
      const x=p.x+side*r
      street?.occupied.push({x,y:p.y,w:19,h:16})
      c.save()
      c.translate(x,p.y);c.scale(1+pulse*.16,1+pulse*.16)
      oval(c,0,0,16,13,'#ffeb4a',ink,2)
      c.fillStyle=ink;c.font='17px "Lilita One",sans-serif';c.fillText('×2',0,1)
      c.restore()
    }
  }
  if(t&&f.chaosWin){
    const d=f.chaosWin,age=f.time-d.until+4,p=project(d)
    if(age<.64){
      const u=age/.64
      c.save();c.translate(p.x+65*u,p.y-size-88*Math.sin(Math.PI*u));c.rotate(9*u)
      c.scale((1-u)*size/34,(1-u)*size/34);villain(c,{kind:d.kind,charge:true},t);c.restore()
    }
    if(age<defeatLife)fireworks(c,p,age,r)
    if(age>.24&&age<defeatLife+.24)fireworks(c,project(f.players[d.who]),age-.24,r*.8)
  }
  if(t)for(const d of team?.defeats??[])fireworks(c,project(d),f.time-d.until+defeatLife,r)
  if(team?.jelly)trapped(c,project(f.players[team.jelly.seat]),r,team.jelly.until-f.time,t)
  if(team?.cheer)teamwork(c,f,project,r,!!t,street)
  c.restore()
}

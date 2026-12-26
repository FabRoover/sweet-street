import type {Point} from '../shared/types'
import type {Roads} from '../shared/roads'
import {zoneRadius,infestationRadius,type Frame,type Seat,type Trip} from '../shared/play'
import type {Box} from './landing'
import {streetBand,tripSpot,tapTrip,type Project,type TripMarker} from './trip-layout'

type Pen=CanvasRenderingContext2D
const ink='#2d154e',cream='#fffee6',gold='#ffdd34',mint='#5bff9b',red='#ff3651',tau=2*Math.PI
const accent:Record<Trip['kind'],string>={
  gold,gather:'#50e8ff',picnic:'#b8ff61',chest:gold,infestation:mint,landmark:'#ff9fc3',zone:gold,escape:'#ff899b'
}
const icons:Partial<Record<Trip['kind'],string>>={
  gold:'golden-berry.svg',gather:'berry-buddy.svg',picnic:'apple.png',zone:'crown.png',escape:'candy.png'
}
const pictures=new Map<string,HTMLImageElement>()

function disk(c:Pen,x:number,y:number,r:number,fill:string,outline=ink,width=2){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill()
  c.lineWidth=width;c.strokeStyle=outline;c.stroke()
}
function icon(c:Pen,trip:Trip,x:number,y:number,size:number,arrow=false){
  c.save();c.translate(x,y);c.scale(size/32,size/32)
  c.lineCap='round';c.lineJoin='round'
  const file=icons[trip.kind]
  if(file){
    let img=pictures.get(file)
    if(!img){
      img=new Image()
      img.src='./icons/'+file
      pictures.set(file,img)
    }
    if(img.naturalWidth)c.drawImage(img,-16,-16,32,32)
    else disk(c,0,0,8,accent[trip.kind])
  }else if(trip.kind==='chest'){
    c.beginPath();c.roundRect(-14,-10,28,22,4);c.fillStyle='#d01768';c.fill()
    c.strokeStyle=ink;c.lineWidth=3;c.stroke()
    c.strokeStyle=gold;c.beginPath()
    for(const dx of [-9,9]){c.moveTo(dx,-9);c.lineTo(dx,10)}
    c.moveTo(-13,-1);c.lineTo(13,-1);c.stroke()
    disk(c,0,0,5,gold)
    disk(c,0,0,1,'#4dfaff')
  }else if(trip.kind==='landmark'){
    c.beginPath();c.arc(0,-4,10,Math.PI*.81,Math.PI*2.19);c.lineTo(0,15);c.closePath()
    c.fillStyle='#ff2465';c.fill();c.strokeStyle=ink;c.lineWidth=2.6;c.stroke()
    disk(c,0,-4,5,gold,cream)
  }else{
    disk(c,0,0,14,mint)
    c.beginPath()
    if(arrow){
      c.moveTo(-7,0);c.lineTo(7,0)
      c.moveTo(1,-6);c.lineTo(7,0);c.lineTo(1,6)
    }else{
      c.moveTo(-7,-1);c.lineTo(-2,5);c.lineTo(7,-6)
    }
    c.strokeStyle=ink;c.lineWidth=4;c.stroke()
  }
  c.restore()
}

export function tripLabel(trip:Trip,f:Frame){
  switch(trip.kind){
    case 'gold':return ['Gold berry','5 pts']
    case 'gather':return ['Berry bunch','Collect']
    case 'picnic':return ['Picnic','Eat up']
    case 'chest':return ['Treasure','2 powers']
    case 'zone':return ['Gold street',trip.active?'Scoring ×2':'Crown ×2']
    case 'escape':return ['Boss dash','Chase']
    case 'infestation':return ['Run here!','Escape']
    case 'landmark':return [trip.name||'Landmark',f.team?f.team.lives===f.team.max?'Speed':'Heal +2':f.flock?'+2 pts':'+2s']
  }
}

function caption(c:Pen,text:string,width:number){
  if(c.measureText(text).width<=width)return text
  const chars=Array.from(text).slice(0,32)
  while(chars.length&&c.measureText(chars.join('')+'…').width>width)chars.pop()
  return chars.join('').trimEnd()+'…'
}

// The countdown always uses server time. For a swarm show the warning
// countdown first, then time remaining until that street clears.
function timer(trip:Trip,t:number){
  const before=trip.kind==='infestation'&&trip.warningUntil&&t<trip.warningUntil
  const end=before?trip.warningUntil!:trip.ends
  const from=!before&&trip.kind==='infestation'?trip.warningUntil??trip.starts:trip.starts
  const left=end-t
  return {left,seconds:Math.max(1,Math.ceil(left))+'s',fraction:Math.max(0,Math.min(1,left/(end-from||1)))}
}

function badge(c:Pen,at:Point,mark:TripMarker,f:Frame,trip:Trip){
  const {x,y,w}=mark,small=w===21,colour=accent[trip.kind]
  const {seconds,left,fraction}=timer(trip,f.time)
  c.save()
  c.translate(x,y)
  c.lineJoin='round'
  const angle=Math.atan2(at.y-y,at.x-x)
  const dir=Math.cos(angle),slope=Math.sin(angle),end=w-21
  const length=Math.abs(slope)*end>Math.abs(dir)*21?21/Math.abs(slope):
    end*Math.abs(dir)+Math.sqrt(Math.max(0,441-end*end*slope*slope))
  c.save()
  c.rotate(angle)
  c.beginPath();c.moveTo(length-8,-10);c.lineTo(length+10,0);c.lineTo(length-8,10);c.closePath()
  c.strokeStyle=ink;c.lineWidth=4;c.stroke();c.fillStyle=colour;c.fill()
  c.restore()
  c.beginPath();c.roundRect(-w,-21,w*2,42,21)
  c.fillStyle=ink;c.fill();c.lineWidth=5;c.strokeStyle=ink;c.stroke()
  c.lineWidth=2.5;c.strokeStyle=colour;c.stroke()
  const ox=-w+21
  disk(c,ox,0,16,cream,'#775096')
  c.beginPath();c.arc(ox,0,16,-Math.PI/2,tau*(fraction-.25))
  c.lineWidth=3.5;c.strokeStyle=left<=3?red:colour;c.stroke()
  if(trip.kind==='infestation'){
    c.save()
    c.translate(ox,small?-4:0);c.rotate(angle)
    icon(c,trip,0,0,small?21:27,true)
    c.restore()
  }else icon(c,trip,ox,small?-4:0,small?21:27)
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle=cream
  c.font='15px "Lilita One",sans-serif'
  if(small){
    c.lineWidth=4;c.strokeStyle=ink
    c.strokeText(seconds,ox,10);c.fillText(seconds,ox,10)
  }else{
    const [name,reward]=tripLabel(trip,f)
    c.fillText(caption(c,name,w*2-52),15,-7)
    c.fillStyle=left<=3?'#ffa4aa':colour
    c.font='14px "Lilita One",sans-serif'
    c.fillText(reward+' · '+seconds,15,9,w*2-48)
  }
  c.restore()
}

function streets(c:Pen,paths:Point[][],project:Project,scale:number,t:number,danger:boolean){
  c.beginPath()
  for(const path of paths)for(const [i,p] of path.entries()){
    const at=project(p)
    if(i)c.lineTo(at.x,at.y)
    else c.moveTo(at.x,at.y)
  }
  c.lineJoin='round';c.lineCap='round'
  c.lineWidth=scale*5.7;c.strokeStyle=danger?'#ae043bc9':'#ff8900bb';c.stroke()
  c.lineWidth=scale*4.4;c.strokeStyle=danger?'#ff2649bb':'#fff134dd';c.stroke()
  c.setLineDash([4,10]);c.lineDashOffset=-t*22
  c.lineWidth=Math.max(2,scale*.8);c.strokeStyle=cream;c.stroke()
  c.setLineDash([])
}

export class TripGuide{
  private marker?:TripMarker
  private band?:{source:Point;paths:Point[][]}
  constructor(private roads:Roads){}

  tap(f:Frame,tap:Point,project:Project,mini:boolean,scale:number){
    return tapTrip(f,tap,this.marker,project,mini,scale)
  }

  // Keep the mini-map legible even while several runners converge. Draw
  // the destination first and the players on top in their normal colours.
  mini(c:Pen,f:Frame,local:Project){
    const goal=f.trip
    if(!goal)return
    const p=local(goal)
    c.save()
    if(goal.danger){
      const at=local(goal.danger)
      disk(c,at.x,at.y,7,red,cream,1)
      c.fillStyle=cream;c.font='13px "Lilita One",sans-serif'
      c.textAlign='center';c.textBaseline='middle';c.fillText('!',at.x,at.y+1)
    }
    for(const food of goal.trail??[]){
      const q=local(food)
      disk(c,q.x,q.y,3.3,mint,ink,1)
    }
    disk(c,p.x,p.y,9,accent[goal.kind],ink,2)
    icon(c,goal,p.x,p.y,16)
    c.restore()
  }

  // Ground rings, snack trail and the exact streets affected by a zone.
  world(c:Pen,f:Frame,project:Project,scale:number,still:boolean,flat:boolean){
    const goal=f.trip
    if(!goal||f.time>=goal.ends)return
    const t=still?0:f.time
    c.save()
    // Keep faces and outfits visible on top of the highlighted road.
    for(const player of f.players){
      if(player.hidden)continue
      const feet=project(player),head=project(player,11)
      c.beginPath();c.rect(-100,-100,c.canvas.width+200,c.canvas.height+200)
      c.moveTo(head.x+scale*5.7,head.y);c.ellipse(head.x,head.y,scale*5.7,feet.y-head.y+2,0,0,tau)
      c.clip('evenodd')
    }
    const colour=accent[goal.kind],at=project(goal)
    const centre=goal.danger??(goal.kind==='zone'?goal:undefined)
    if(centre){
      const p=this.band?.source
      if(!p||p.x!==centre.x||p.y!==centre.y||p.road!==centre.road){
        this.band={source:centre,paths:streetBand(this.roads,centre,goal.danger?infestationRadius:zoneRadius)}
      }
      streets(c,this.band!.paths,project,scale,t,!!goal.danger)
    }
    if(goal.danger){
      const q=project(goal.danger)
      const warning=(goal.warningUntil??0)-f.time
      disk(c,q.x,q.y,16+1.5*Math.sin(t*8),red,ink,3)
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=cream
      c.font='20px "Lilita One",sans-serif';c.fillText(warning>0?Math.ceil(warning)+'s':'!',q.x,q.y+1)
    }
    const pulsing=1+.08*Math.sin(6*t)
    for(const p of goal.trail?.length?goal.trail:[goal]){
      const q=project(p),r=scale*(goal.kind==='picnic'?5:7.7)*pulsing
      // Show only the front rim so the circle never crosses a berry’s
      // eyes or the face of a snack, even on the smallest screen.
      c.beginPath();c.ellipse(q.x,q.y,r,r*.61,0,-.17,Math.PI+.17)
      c.lineCap='round'
      c.strokeStyle=ink;c.lineWidth=5;c.stroke()
      c.strokeStyle=colour;c.lineWidth=3;c.stroke()
    }
    if((flat&&(goal.kind==='chest'||goal.kind==='landmark'))||goal.kind==='infestation'){
      icon(c,goal,at.x,at.y-4*scale,scale*11)
    }
    c.restore()
  }

  point(f:Frame,seat:Seat,project:Project,used:Box[],w:number,h:number){
    this.marker=undefined
    const goal=f.trip
    if(!goal||f.time>=goal.ends||f.done)return
    const at=project(goal),origin=project(f.players[seat])
    // Avoid covering a collectible if there's a clear alternative. On a
    // crowded street the controls, players and their names have priority.
    const soft:Box[]=[]
    const avoid=(p:Point)=>{
      const v=project(p,5)
      if(v.x>-20&&v.x<w+20&&v.y>-20&&v.y<h+20)soft.push({...v,w:15,h:17})
    }
    for(const p of f.pieces)if(!p.hidden)avoid(p)
    for(const p of f.flock?.loose??[])avoid(p)
    const width=goal.kind==='landmark'?Math.min(93,w*.23):71
    const clear=tripSpot(at,origin,w,h,[...used,...soft],width)
    const spot=clear&&clear.w>21?clear:tripSpot(at,origin,w,h,used,width)
    if(!spot)return
    this.marker={...spot,kind:goal.kind,starts:goal.starts}
    used.push({...spot,w:spot.w+8,h:spot.h+7})
  }

  draw(c:Pen,f:Frame,project:Project){
    const {trip}=f
    if(this.marker&&trip)badge(c,project(trip),this.marker,f,trip)
  }
}

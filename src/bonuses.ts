import * as T from 'three'
import {level} from './relief'
import type {Frame, Notice} from '../shared/play'
import type {Point} from '../shared/types'

type Brush=CanvasRenderingContext2D
type Snack=NonNullable<Notice['snack']>
type Flight={from:Point,who:number,snack:Snack,time:number}
type VisualFrame=Frame & {pulls?:Flight[]}
type Paint=(snack:Snack,p:Point,height:number,px:number)=>void
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const images=new Map<Snack,HTMLImageElement>()
const sprites=new Map<Snack,T.SpriteMaterial>()
function snackImage(k:Snack){
  let pic=images.get(k)
  if(!pic){
    pic=new Image();pic.src='./icons/'+k+'.png'
    images.set(k,pic)
  }
  return pic
}

export class Pulls {
  private pickups:Flight[]=[]
  constructor(load=false){
    if(load)for(const snack of ['apple','berry','carrot','broccoli'] as const)snackImage(snack)
  }
  collect(e:Notice,f:Frame){
    if(e.snack&&e.at&&!reduced.matches)this.pickups.push({snack:e.snack,who:e.who,from:e.at,time:f.time})
  }
  frame(f:Frame):VisualFrame{
    if(!this.pickups.length)return f
    this.pickups=this.pickups.filter(a=>f.time-a.time<.46)
    return {...f,pulls:this.pickups}
  }
}

// Royal Vacuum pulls snacks along the street, behind foreground buildings.
function paint(f:VisualFrame,scale:number,draw:Paint){
  for(const a of f.pulls??[]){
    const u=Math.max(0,Math.min(1,(f.time-a.time)/.46))
    const g=f.players[a.who],v=u*u
    draw(a.snack,{road:v<.5?a.from.road:g.road,x:a.from.x+(g.x-a.from.x)*v,y:a.from.y+(g.y-a.from.y)*v},
      5+Math.sin(u*Math.PI)*7,Math.max(22,scale*6)*(1-.55*u))
  }
}
export function drawPulls(ctx:Brush,f:Frame,project:(p:Point,h?:number)=>Point,scale:number){
  paint(f,scale,(kind,p,h,px)=>{
    const at=project(p,h),image=snackImage(kind)
    if(image.width)ctx.drawImage(image,at.x-px/2,at.y-px/2,px,px)
  })
}
export function updatePulls(group:T.Group,f:Frame,scale:number,height=level){
  let n=0
  paint(f,scale,(kind,p,h,px)=>{
    let material=sprites.get(kind)
    if(!material){
      const image=snackImage(kind)
      if(!image.width)return
      const map=new T.CanvasTexture(image)
      map.colorSpace=T.SRGBColorSpace
      material=new T.SpriteMaterial({map,depthTest:true,depthWrite:false,transparent:true,alphaTest:.04})
      sprites.set(kind,material)
    }
    let sprite=group.children[n++] as T.Sprite
    if(!sprite){sprite=new T.Sprite(material);group.add(sprite)}
    sprite.material=material
    sprite.visible=true
    sprite.position.set(p.x,height(p.x,p.y,p.road)+h,p.y)
    sprite.scale.setScalar(px/scale)
  })
  for(;n<group.children.length;n++)group.children[n].visible=false
}

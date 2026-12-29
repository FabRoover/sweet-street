import {Group,Mesh} from 'three'
import {defaultLook,type Look} from '../shared/look'
import {render} from './portrait'
import {makeFigure,part} from './figures'
import {drawBackpiece,drawFootwear,drawHeadpiece} from './costume-parts'
import type {Backpiece,Footwear,Headpiece} from './costume-parts'
import {dressingFriend} from './dressing-friends'
import {dressingScene} from './dressing-scenes'
import {dress,type Gift} from './rewards'

export const star='<svg class="rxStar" aria-hidden="true" viewBox="0 0 36 36"><path fill="#ffae22" stroke="#6c3018" stroke-width="2" d="M15 4Q18-1 21 4L25 11 33 13Q37 14 34 18L28 24 29 31Q29 36 25 34L18 30 11 34Q6 36 7 31L8 24 2 18Q-1 14 3 13L11 11Z"/><path fill="#ffe655" d="M18 3 24 13 33 15 25 21 26 30 18 25 9 30 11 21 3 15 13 13Z"/><path d="M16 10 14 15 9 16" fill="none" stroke="white" stroke-linecap="round" stroke-width="2.3"/></svg>'
export const giftBox='<svg class="rxGift" aria-hidden="true" viewBox="0 0 56 56"><g stroke="#50215c" stroke-width="2.5" stroke-linejoin="round"><path fill="#ffca2c" d="M27 18C-3 14 15 -10 27 11 41 -10 57 14 27 18Z"/><rect x="7" y="18" width="42" height="34" rx="5" fill="#e33273"/><rect x="3" y="14" width="50" height="14" rx="4" fill="#ff6b97"/><path fill="#ffe660" d="M22 14H34V52H22Z"/><path d="M12 31V45H19M8 19H18" stroke="#ffabd9" stroke-linecap="round" fill="none"/></g></svg>'
export function model(look:Look,back:boolean){
  const figure=makeFigure('curl',look)
  figure.animate(.11,.14)
  return render(figure.group,true,false,back?Math.PI+.24:.23,true)
}

// Isolated shapes from the actual game models. Render once per item, only
// when the tile scrolls into view. The wardrobe never starts a WebGL context.
const images=new Map<string,string>()
export function itemArt(item:Gift){
  const {slot,id}=item
  if(slot==='scene')return dressingScene(id)
  if(slot==='friend')return dressingFriend(id)
  let url=images.get(id)
  if(!url){
    let g=new Group()
    if(slot==='suit'){
      const fig=makeFigure('curl',dress(defaultLook(0),{suit:id}))
      fig.animate(0,0)
      g=fig.group
      const jacket=g.children[0]
      // Show the actual jacket without the runner's head, hands or feet.
      for(const child of [...jacket.children]){
        jacket.remove(child)
        if(child instanceof Mesh)child.geometry.dispose()
      }
      const color=Number('0x'+dress(defaultLook(0),{suit:id}).color.slice(1))
      part(jacket,'runner:sleeves',[0,0,0],s=>{
        for(const d of [-1,1]){
          s.oval(color,d*.265,.016,0,.12,.179,.11,d*.74)
          s.oval(0xfff6de,d*.345,-.065,0,.107,.031,.108,d*.74)
        }
      })
    }else if(slot==='feet'){
      for(const d of [-1,1])part(g,'runner:shoe',[d*.185,0,-.065*d],s=>drawFootwear(s,id as Footwear,d))
    }else if(slot==='head')part(g,'runner:hat',[0,0,0],s=>drawHeadpiece(s,id as Headpiece))
    else part(g,'runner:wings',[0,0,0],s=>drawBackpiece(s,id as Backpiece))
    url=render(g,true,true,slot==='back'?Math.PI:slot==='feet'?-.59:.2).toDataURL()
    images.set(id,url)
  }
  return '<img draggable="false" alt="" src="'+url+'">'
}

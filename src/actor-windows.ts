import type {Piece,Frame} from '../shared/play'
import type {Point} from '../shared/types'
import {bossBounds} from './boss-layout'

// The largest flock adds 36 ducklings and five pools to the sweets and
// snacks. Only actors actually on screen contribute to the shader loop.
export const maxActorWindows=64
export type ActorWindow=Point & {at:Point; radius:number; lift:number}

// Centre each local cutout on the hazard above the street.
export function hazardWindows(f:Frame,project:(p:Point,h?:number)=>Point,s:number){
  const out:ActorWindow[]=[]
  if(f.trip?.kind==='chest'||f.trip?.kind==='landmark'){
    const at=f.trip,q=project(at,5)
    out.push({...q,at,radius:Math.max(26,s*9.4),lift:project(at).y-q.y})
  }
  for(const at of f.bosses??[]){
    const p=project(at),box=bossBounds(at,p,s)
    out.push({x:box.x,y:box.y,at,radius:box.w*1.25,lift:p.y-box.y})
  }
  for(const [items,h,r] of [[f.rolling,10,14],[f.fakes,5,8],[f.custard,1,7]] as const){
    for(const at of items??[]){
      const q=project(at,h)
      out.push({...q,at,radius:Math.max(16,r*s),lift:project(at).y-q.y})
    }
  }
  return out
}

export function pieceSize(piece:Piece,pixelsPerMetre:number){
  return Math.max(18,pixelsPerMetre*7)*(piece.enemy==='mini'?.78:piece.enemy?1.55:1)
}

// A window follows the centre of the rendered face. In 3D the
// interpolated position can trail the network frame when turning a corner.
export function actorWindows(pieces:readonly Piece[],project:(p:Point)=>Point,pixelsPerMetre:number,
    width:number,height:number,position?:(i:number)=>Point){
  const out:ActorWindow[]=[]
  for(const [i,piece] of pieces.entries()){
    if(piece.hidden)continue
    const at=position?position(i):piece
    const p=project(at)
    const size=pieceSize(piece,pixelsPerMetre)
    const radius=size*.96
    const lift=size*(position && !piece.enemy ? .51 : .41)
    const x=p.x,y=p.y-lift
    if(x+radius<=0||x-radius>=width||y+radius<=0||y-radius>=height)continue
    out.push({x,y,at,radius,lift})
  }
  return out
}

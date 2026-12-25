import type {Piece,Frame} from '../shared/play'
import type {Point} from '../shared/types'

// The most crowded scene is Fruit Frenzy: six sweets and 12 + 20 snacks.
export const maxActorWindows=38
export type ActorWindow=Point & {at:Point; radius:number; lift:number}

// Centre each local cutout on the hazard above the street.
export function hazardWindows(f:Frame,project:(p:Point,h?:number)=>Point,s:number){
  const out:ActorWindow[]=[]
  for(const [items,h,r] of [[f.rolling,10,14],[f.fakes,5,8],[f.custard,1,7],[f.bosses,8,13]] as const){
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

import type {Piece} from '../shared/play'
import type {Point} from '../shared/types'

// The most crowded scene is Fruit Frenzy: six sweets and 12 + 20 snacks.
export const maxActorWindows=38
export type ActorWindow=Point & {at:Point; radius:number; lift:number}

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

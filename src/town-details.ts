import { District, Frame } from './town-geometry'

const leaves = [0x8bd953,0x56ce74,0x4abd7d,0xabe35d,0x5ee28c,0x56cb69,0xfca1b9,0xf7ca54]
export type Random = () => number

export function tree(world: District, f: Frame, size: number, rnd: Random, colour?:number) {
  const ink = colour??leaves[Math.floor(rnd()*leaves.length)]
  const r = size*(.32+rnd()*.11)
  world.shadow(f.x+size*.22,f.z-size*.18,r*1.61,r*1.57,.66)
  world.shadow(f.x,f.z,r*.86,r*.69,.61)
  f.box(0x986044,0,size*.2,0,r*.42,size*.43,r*.45)
  f.oval(ink,0,size*.62,0,r,size*.42,r*.94)
  if (rnd()>.4) {
    f.oval(ink,-r*.61,size*.52,.12*r,r*.63,r*.65,r*.66,7,4)
    f.oval(ink,r*.57,size*.55,.38*r,r*.66,r*.63,r*.65,7,4)
  } else if (rnd()>.55) {
    const fruit = rnd()<.75 ? 0xff6b49 : 0xffda42
    for (const [x,y,z] of [[.26,.47,.82],[-.48,.56,.77],[-.25,.81,.66],[.79,.74,.46]]) {
      f.oval(fruit,r*x,size*y,z*r,.36,.35,.37,5,3)
    }
  }
}

export function shrub(world: District, f: Frame, rnd: Random) {
  const color = leaves[Math.floor(rnd()*5)]
  world.shadow(f.x+.6,f.z-.51,2.98,1.96,.41)
  f.oval(color,0,.88,0,1.71,1.51,1.44,7,4)
  f.oval(color,1.53,.74,.12,1.21,.97,1.07,6,4)
  if (rnd()<.64) {
    const ink = rnd()>.5 ? 0xffcd52 : 0xff7998
    for(const [x,y,z] of [[.58,1.78,1],[-.6,1.44,1.16],[1.71,1.44,.77]]) {
      f.oval(ink,x,y,z,.33,.33,.34,5,3)
    }
  }
}

import { District, Frame } from './town-geometry'

const ivory = 0xfff8da, ink = 0x464461
const roofs = [0xf46551,0xee6650,0xf4974a,0xb76086,0x7484bc,0x328ca5,0xed5a78,0x9573b5]
const walls = [0xffe9bf,0xfff8cf,0xffdaa5,0xffefd3,0xfcc9be,0xc3e9de,0xffedb3]
const leaves = [0x8bd953,0x56ce74,0x4abd7d,0xabe35d,0x5ee28c,0x56cb69,0xfca1b9,0xf7ca54]
const { PI } = Math
export type Random = () => number

function glazing(f: Frame, x: number, y: number, z: number, w: number, h: number) {
  const shade = f.light(0,.35,1)
  f.front(ivory,x,y,z+.025,w+.43,h+.5,shade)
  f.front(ink,x,y,z+.04,w,h,shade)
  f.front(0x72cee5,x,y-.13,z+.06,w-.32,h-.4,shade)
  f.front(0xb4f2f2,x,y+.09*h,z+.08,w-.32,h*.21,shade)
  f.front(ivory,x,y,z+.1,.15,h,shade)
  f.floor(ivory,x,y-h*.5-.19,z+.13,w+.6,.32)
}

function planter(f:Frame, x:number, z:number) {
  f.box(0xad5b55,x,1.07,z+.29,2.63,.46,.75)
  f.oval(0x53ab55,x,1.42,z+.44,1.31,.39,.54,6,3)
  for(const i of [-1,0,1]) f.oval(i===0 ? 0xff83ab : 0xed477e,
    x+i*.74,1.64-Math.abs(i)*.11,z+.74,.42,.35,.35,5,3)
}

function clockTower(f:Frame, high:number, roof:number) {
  const left = 1.47, y=high+.97
  f.box(0xffdea0,0,y-.41,0,left*2,3.21,left*2)
  f.box(ivory,0,y-1.1,0,3.18,.25,3.18)
  f.box(ivory,0,y+1.12,0,3.46,.32,3.46)
  f.box(roof,0,y+1.37,0,3.81,.25,3.81)
  for(let i=0; i<4; i++) {
    const g=f.shift(0,0,PI*.5*i)
    g.oval(ivory,0,y,left,.91,.91,.15,8,4)
    g.front(ink,0,y+.28,left+.17,.16,.69)
    g.front(ink,.21,y,left+.18,.55,.16)
    g.quad(roof,[-1.9,y+1.48,1.9],[1.9,y+1.48,1.9],[0,y+3.13,0],[0,y+3.13,0],
      g.light(0,.62,.73),1.16)
  }
  f.oval(0xffbe40,0,y+3.21,0,.39,.41,.39,7,4)
}

export function house(world: District, f: Frame, width: number, depth: number, rnd: Random) {
  const h = 3.85+rnd()*1.2
  const w = width/2, d = depth/2
  const cafe = rnd()<.33 && width>10
  const color = walls[Math.floor(rnd()*walls.length)]
  const roof = roofs[Math.floor(rnd()*roofs.length)]
  const door = [0x227e8d,0xb54955,0xf78951,0x7280b5][Math.floor(rnd()*4)]
  world.footprint(f,w,d)
  f.box(color,0,h*.5,0,width,h,depth,.77)
  f.box(0xf2ceaa,0,.42,0,width+.29,.48,depth+.29)
  f.box(0xb2796c,0,h-.39,0,width+.04,.44,depth+.04)
  f.box(ivory,0,h-.1,0,width+.88,.43,depth+.88)
  f.box(roof,0,h+.24,0,width+1.2,.37,depth+1.2)
  const base = h+.41, high = base+1.72+rnd()*.82, ex = w+.6, ez = d+.6
  const ridge = Math.max(.75,ex-ez*(.38+rnd()*.44))
  for (const sign of [-1,1]) {
    const light = f.light(0,.57,.82*sign)
    f.quad(roof,[-ex,base,ez*sign],[ex,base,ez*sign],[ridge,high,0],[-ridge,high,0],light*.89,light*1.29)
    // Two rows of ridge highlights give the roof an enamelled finish.
    for (const t of [.32,.66]) {
      const y = base+t*(high-base)+.039
      const z = (1-t)*ez*sign, x = ex+t*(ridge-ex)
      f.quad(roof,[-x,y,z],[x,y,z],[x,y+.069,z-.16*sign],[-x,y+.069,z-.16*sign],light*.82,light*1.26)
    }
    const side = f.light(.83*sign,.58,0)
    f.quad(roof,[ex*sign,base,ez],[ex*sign,base,-ez],[ridge*sign,high,0],[ridge*sign,high,0],side,side*1.2)
    const wall = f.shift(0,0,PI*.5*sign)
    if (depth>7.2) {
      glazing(wall,-d*.46,2.21,w,1.62,1.86)
      glazing(wall, d*.46,2.21,w,1.62,1.86)
    } else glazing(wall,0,2.21,w,1.91,1.86)
  }
  f.box(roof,0,high,0,ridge*2+.28,.29,.59)
  const accent=rnd()
  if (accent<.12) clockTower(f,high,roof)
  else if (accent<.58) {
    const x = w*(rnd()>.5 ? -.48 : .48)
    f.box(0xc47665,x,high-.35,-.97,1.06,2.47,1.08)
    f.box(ivory,x,high+.89,-.97,1.36,.39,1.33)
    f.floor(ink,x,high+1.1,-.97,.8,.72)
  } else {
    const x = -w*.34, z = d*.55, y = base+(high-base)*(1-z/ez)
    const g = f.shift(x,z)
    g.box(ivory,0,y,.06,2.45,1.82,2.19)
    g.quad(ivory,[-1.22,y+.91,1.15],[1.22,y+.91,1.15],[0,y+1.67,1.15],[0,y+1.67,1.15])
    for(const sign of [-1,1]) {
      const c=sign*1.46
      g.quad(roof,[c,y+.91,1.44],[c,y+.91,-1.43],[0,y+1.76,-1.43],[0,y+1.76,1.44],f.light(.64*sign,.69,0),1.21)
      g.quad(roof,[c,y+.72,1.44],[0,y+1.58,1.44],[0,y+1.76,1.44],[c,y+.91,1.44],.67)
    }
    g.front(ink,0,y+.26,1.17,1.49,1)
    g.front(0x8ddbeb,0,y+.23,1.19,1.06,.61)
    g.front(ivory,0,y+.28,1.21,.13,1.09)
  }
  const back = f.shift(0,0,PI)
  for (const sign of [-1,1]) {
    glazing(back,w*.48*sign,2.27,d,2.14,1.94)
    if (accent<.3) planter(back,w*.48*sign,d)
    glazing(f,w*.59*sign,2.18,d,cafe ? w*.57 : 2.03,cafe ? 2.57 : 1.85)
  }
  f.box(ivory,0,1.94,d+.1,2.63,3.7,.24)
  f.front(door,0,1.75,d+.24,2.03,3.25)
  f.front(0xb4edf2,0,2.54,d+.27,1.32,.89)
  f.front(0xe8c55b,.58,1.33,d+.28,.25,.25)
  f.box(0xeee0c5,0,.25,d+.54,2.96,.48,1.12)
  if (cafe) {
    const stripe = [0xf15162,0x419f9c,0xe15477,0xf89832][Math.floor(rnd()*4)]
    const n = 11, sw = (width-.61)/n, y = h-.29
    for (let i=0; i<n; i++) {
      const x = sw*(i-n*.5), col = i%2 ? ivory : stripe
      f.quad(col,[x,y-.58,d+1.57],[x+sw,y-.58,d+1.57],[x+sw,y,d],[x,y,d])
      f.front(col,x+sw/2,y-.82,d+1.57,sw,.51,.83)
    }
  } else {
    f.box(roof,0,3.62,d+.62,3.37,.4,1.34)
    if (rnd()>.44) for (const sign of [-1,1]) planter(f,sign*.59*w,d)
  }
}

export function tree(world: District, f: Frame, size: number, rnd: Random) {
  const ink = leaves[Math.floor(rnd()*leaves.length)]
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

export function bench(world: District, f: Frame) {
  world.shadow(f.x+.61,f.z-.43,3.5,2.5,.4)
  for(const i of [-1,1]) {
    f.box(ink,1.6*i,.52,0,.41,1.03,1.51)
    f.box(ink,1.6*i,1.46,-.61,.28,1.22,.29)
  }
  f.box(0xf99d48,0,1,0,4.88,.32,1.72)
  f.box(0xfead4f,0,1.89,-.54,4.88,.77,.34)
}

export function lantern(world: District, f: Frame) {
  world.shadow(f.x+.82,f.z-.81,1.77,1.68,.36)
  f.box(0x476876,0,2,0,.37,4,.37)
  f.box(0x35516d,0,.45,0,.83,.88,.83)
  f.box(0x35516d,0,3.91,0,1.16,.3,1.16)
  f.oval(0xfff3ac,0,4.53,0,.83,.79,.83,7,4)
  f.box(0x35516d,0,5.16,0,1.24,.36,1.24)
  f.oval(0x35516d,0,5.36,0,.44,.47,.44,6,4)
}

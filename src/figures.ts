import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { defaultLook, type Look } from '../shared/look'
import {drawHeadpiece,drawBackpiece,drawFootwear,type CostumedLook} from './costume-parts'
import type {Frame} from '../shared/play'
import type {Point} from '../shared/types'

export type Kind = 'curl' | 'bob' | 'candy' | 'choco' | 'carrot' | 'apple' | 'broccoli' | 'berry' | 'crown'
type XYZ = [number, number, number]
const white = 0xfffcf0, ink = 0x281829, pink = 0xff7491, sunshine = 0xffcb20
const signs = [-1, 1]
const { PI, sin, cos } = Math

// Bake the coloured pieces of each moving part into a single indexed mesh.
// Characters that share a costume also share its immutable buffers.
const modelParts = new Map<string, T.BufferGeometry>()
const finish = new T.MeshStandardMaterial({ vertexColors: true, roughness: .56 })
export class Sculpt {
  private pos: number[] = []
  private norm: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  // Tuck the upper locks under a cap, leaving the sides framing the face.
  hairUnderHat = false

  add(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) {
    if (rz) g.rotateZ(rz)
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    const start = this.pos.length / 3
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    const c = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      const h=y+p.getY(i)
      this.pos.push(x + p.getX(i), this.hairUnderHat&&h>.359?.359+(h-.359)*.093:h, z + p.getZ(i))
      this.norm.push(n.getX(i), n.getY(i), n.getZ(i))
      const ao = .94 + .06 * n.getY(i)
      this.colors.push(c.r * ao, c.g * ao, c.b * ao)
    }
    const idx = g.getIndex()
    for (let i = 0; i < (idx ? idx.count : p.count); i++) {
      this.indices.push(start + (idx ? idx.getX(i) : i))
    }
  }

  oval(c: number, x: number, y: number, z: number, w: number, h = w, d = w,
    rz = 0, rx = 0, ry = 0, sides = 10) {
    const g = new T.SphereGeometry(1, sides, Math.ceil(sides * .7))
    this.add(g.scale(w, h, d), c, x, y, z, rz, rx, ry)
  }

  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, radius: number, rz = 0) {
    this.add(new RoundedBoxGeometry(w, h, d, 1, radius), c, x, y, z, rz)
  }

  line(c: number, radius: number, points: XYZ[]) {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    this.add(new T.TubeGeometry(curve, points.length * 2, radius, 6), c)
  }

  lathe(c: number, profile: [number, number][], zScale = 1, sides = 24) {
    this.add(new T.LatheGeometry(profile.map(([y, r]) => new T.Vector2(r, y)), sides).scale(1, 1, zScale), c)
  }

  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    return g
  }
}

export function part(parent: T.Object3D, key: string, pos: XYZ, draw: (s: Sculpt) => void) {
  // Never accumulate user-selected colour combinations in the global cache.
  const custom = key.startsWith('runner:')
  let geometry = modelParts.get(key)
  if (!geometry) {
    const sculpt = new Sculpt()
    draw(sculpt)
    geometry = sculpt.build()
    if (!custom) modelParts.set(key, geometry)
  }
  const mesh = new T.Mesh(geometry, finish)
  mesh.name = key
  mesh.position.set(...pos)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}

export function disposeAvatar(group:T.Group) {
  group.traverse(o => { if (o instanceof T.Mesh && o.name.startsWith('runner:')) o.geometry.dispose() })
}

const rgb = (colour: string) => parseInt(colour.slice(1), 16)
const tint = (colour:number,target:number,amount:number) =>
  new T.Color(colour).lerp(new T.Color(target),amount).getHex()

function face(s: Sculpt, look: Look) {
  const {species,hair}=look
  const human=species==='human', robot=species==='robot'
  const muzzle=!human&&!robot&&species!=='alien'
  const skin=rgb(look.skin),eyes=rgb(look.eyes),fur=rgb(look.hairColor)
  if(robot){
    s.box(skin,0,0,0,1.04,.91,.862,.23)
    s.box(0x212044,0,-.018,.388,.91,.62,.116,.135)
    for(const side of signs)s.oval(fur,side*.505,.006,0,.096,.177,.168)
  }else s.oval(skin, 0, 0, 0, .49, .45, .46, 0, 0, 0, 28)
  for (const side of signs) {
    if (human && hair!=='bob'&&hair!=='long') {
      s.oval(skin, .47 * side, -.08, 0, .09, .105, .065)
      s.oval(tint(skin,0xff6565,.25), .484 * side, -.08, .049, .052, .06, .02)
      s.oval(sunshine, .499 * side, -.149, .05, .033)
    }
    if(robot){
      s.oval(white,.188*side,-.01,.45,.086,.103,.019)
      s.oval(eyes,.188*side,-.01,.462,.061,.086,.019)
      s.oval(white,.188*side-.023,.029,.482,.022)
      for(let i=0;i<3;i++)s.oval(pink,side*(.244+i*.034),-.136,.45,.011,.029,.009,-.32)
      continue
    }
    const x = side * .183
    s.oval(white, x, -.034, .422, .091, .112, .032, 0, 0, side * .36, 16)
    s.oval(eyes, x * .96, -.034, .446, .073, .099, .029, 0, 0, side * .36, 16)
    s.oval(tint(eyes,ink,.8), x * .96, -.032, .463, .044, .059, .015, 0, 0, side * .36)
    s.oval(tint(eyes,white,.14), x * .96, -.092, .464, .042, .023, .009, 0, 0, side * .36)
    s.oval(0xffffff, x * .96 - .021, .007, .474 + side * .007, .025)
    s.oval(white, x * .96 + .021, -.065, .472 - side * .006, .011)
    s.oval(ink, side * .253, .023, .392, .051, .018, .019, side * .53, 0, side * .32)
    s.line(tint(fur,ink,human?.5:.84), .016, [[side * .111, .122, .435], [x, .149, .409], [side * .249, .132, .383]])
    s.oval(tint(skin,0xff4156,.52), .293 * side, -.15, .334, .078, .044, .018, 0, .33, side * .65)
    if (human && hair==='bob') for (let i = 0; i < 3; i++) {
      s.oval(0xd96750, (.263 + i * .023) * side, i === 1 ? -.128 : -.145, .377 - i * .016, .01)
    }
    if(muzzle){
      s.oval(fur,.064*side,-.197,.4,.13,.108,.075,0,.29,.12*side)
      if(species==='cat'||species==='fox')for(const k of [-1,1])
        s.line(ink,.009,[[.323*side,-.168+.023*k,.343],[.417*side,-.17+.043*k,.325],[.517*side,-.16+.063*k,.305]])
    }
  }
  if(robot||muzzle){
    if(muzzle)s.oval(species==='bunny'?pink:ink,0,-.138,.479,.061,.04,.036)
    const z=robot?.454:.479
    s.line(robot?0x51ffdd:ink,.015,[[-.078,-.203,z],[0,-.241,z+.003],[.078,-.203,z]])
    return
  }
  s.oval(tint(skin,0xa8381d,.53), 0, -.106, .451, .035, .024, .022)
  const smile = new T.Shape()
  smile.moveTo(-.104, .049)
  smile.quadraticCurveTo(0, .017, .104, .049)
  smile.bezierCurveTo(.091, -.104, -.091, -.104, -.104, .049)
  s.add(new T.ShapeGeometry(smile, 8), 0x631e30, 0, -.21, .422, 0, .49)
  s.oval(0xff617a, 0, -.241, .412, .052, .021, .009, 0, .49)
  s.oval(white, 0, -.19, .436, .074, .014, .009, 0, .49)
}

function daisy(s: Sculpt, center: XYZ, r: number, petals: number) {
  const [x, y, z] = center
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * PI / 5
    s.oval(petals, x - r * .57 * sin(a), y + r * .57 * cos(a), z,
      .335 * r, .5 * r, .25 * r, a, 0, 0, 8)
  }
  s.oval(sunshine, x, y, z + .19 * r, .37 * r, .37 * r, .24 * r)
}

// Clara's curls sweep up into one loose bun with wisps left at her temples.
function curls(s: Sculpt, look: Look) {
  const cocoa = rgb(look.hairColor), dark = tint(cocoa,0x160e11,.61), warm = tint(cocoa,0xffe2ab,.058)
  s.oval(dark, 0, .085, -.102, .541, .515, .506, 0, 0, 0, 22)
  for (let i = 0; i < 11; i++) {
    const a = (i - 5) * .31
    s.oval([cocoa, dark, warm, cocoa][i % 4], .423 * sin(a), .085 + .285 * cos(a) + .035 * sin(2 * i),
      .316 * cos(a), .126, .151 + .024 * cos(i * 3), .136, -a * .42, -.42, a * .55)
  }
  s.line(cocoa, .024, [[.128, .351, .416], [.136, .283, .436], [.063, .233, .402],
    [.035, .264, .402], [.066, .283, .404]])
  for (const side of signs) {
    for (let i = 0; i < 3; i++) {
      const a = i * .45
      s.oval(i % 2 ? cocoa : dark, side * .409 * cos(a), .229 + .01 * i, -.126 - .378 * sin(a),
        .135, .228, .134, .35 * side, .14 + .13 * i, side * a)
    }
    s.line(cocoa, .033, [[side * .4, .212, .24], [side * .44, .114, .234],
      [side * .414, .057, .259], [side * .454, -.031, .202], [side * .437, -.089, .171]])
    s.oval(cocoa, side * .437, -.089, .171, .033)
    s.oval(warm, side * .421, .246, .211, .033, .078, .029, side * .59)
  }
  if(s.hairUnderHat)return
  s.oval(rgb(look.color), -.044, .495, -.162, .329, .125, .326, .12)
  s.oval(cocoa, -.064, .647, -.193, .338, .235, .301, .1, 0, 0, 16)
  for (let i = 0; i < 13; i++) {
    const a = i * 2 * PI / 13
    const r = .117 + .029 * sin(4 * i)
    s.oval([cocoa, warm, dark][i % 3], -.065 + .287 * cos(a),
      .66 + .058 * sin(3 * a), -.182 + .239 * sin(a), r, r * 1.18, r, .41 * sin(a))
  }
  for (let i = 0; i < 6; i++) {
    const a = i * PI / 3
    s.oval(i % 2 ? dark : cocoa, -.07 + .172 * cos(a), .788, -.188 + .131 * sin(a), .133, .105, .143)
  }
  s.line(warm, .023, [[-.22, .746, .006], [-.32, .826, -.021], [-.24, .914, -.05],
    [-.18, .87, -.068], [-.199, .832, -.069]])
  s.line(cocoa, .021, [[.153, .723, -.159], [.25, .85, -.09], [.306, .8, -.097], [.25, .782, -.129]])
}

// Sweep elliptical cross-sections along a lock, tapering towards its tip.
function lock(s: Sculpt, colour: number, sections: [number, number, number, number, number][]) {
  const curve = new T.CatmullRomCurve3(sections.map(([x, y, z]) => new T.Vector3(x, y, z)))
  const points: number[] = [], faces: number[] = []
  const sides = 12, steps = (sections.length - 1) * 3
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPoint(i / steps), tangent = curve.getTangent(i / steps)
    const a = Math.atan2(tangent.y, tangent.x)
    const j = Math.min(sections.length - 2, Math.floor(i / 3))
    let t = i / 3 - j
    if (j === 0) t = Math.sqrt(1 - (1 - t) ** 2)
    if (j === sections.length - 2) t = 1 - Math.sqrt(1 - t * t)
    const w = sections[j][3] * (1 - t) + sections[j + 1][3] * t
    const depth = sections[j][4] * (1 - t) + sections[j + 1][4] * t
    for (let k = 0; k < sides; k++) {
      const b = 2 * PI * k / sides
      points.push(p.x - sin(a) * w * cos(b), p.y + cos(a) * w * cos(b), p.z + depth * sin(b))
      if (i === steps) continue
      const u = i * sides + k, v = i * sides + (k + 1) % sides
      faces.push(u, v, u + sides, v, v + sides, u + sides)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  s.add(g, colour)
}

function glasses(s: Sculpt, kind: Look['glasses']) {
  if(kind==='none')return
  const navy = 0x122657
  for (const side of signs) {
    // The wrap of each rim follows the cheeks, leaving the eyes unobstructed.
    const rim = kind==='round'?Array.from({length:16},(_,i)=>[.194+.148*cos(i*PI/8),-.034+.142*sin(i*PI/8)]):
      [[.046, .022], [.072, .08], [.199, .092], [.337, .081], [.358, .033],
      [.328, -.115], [.215, -.161], [.1, -.146], [.056, -.083]]
    const shape = new T.CatmullRomCurve3(rim.map(([x, y]) =>
      new T.Vector3(side * x, y, .512 - .793 * x * x)), true)
    s.add(new T.TubeGeometry(shape, 30, .025, 7, true), navy)
    s.line(navy, .028, [[side * .341, .048, .422], [side * .415, .044, .357],
      [side * .492, .025, .284], [side * .56, .013, .205], [side * .537, -.019, .045]])
    s.oval(0x84ceff, side * .354, .058, .442, .015)
    if(kind==='shades'){
      s.oval(0x111434,.195*side,-.035,.494,.159,.138,.023,0,0,side*.29)
      s.line(0x83c4e7,.012,[[.17*side,.045,.53],[.22*side,.006,.518],[.258*side,-.022,.504]])
    }
    s.line(0x295394, .007, [[side * .131, .107, .518], [side * .221, .107, .493], [side * .301, .098, .463]])
  }
  s.line(navy, .023, [[-.049, .014, .506], [0, .034, .52], [.049, .014, .506]])
}

// Eloise's side part flows into two smooth locks reaching her shoulders.
function bob(s: Sculpt, look: Look) {
  const chestnut = rgb(look.hairColor),hair=tint(chestnut,0x210f16,.53)
  const gleam=tint(chestnut,0xffbf8a,.15)
  const profile = [[-.57, 0], [-.57, .385], [-.547, .455], [-.47, .521], [-.306, .553],
    [-.044, .55], [.132, .523], [.299, .461], [.428, .373], [.526, .22], [.554, .115], [.56, 0]]
  const cap = new T.LatheGeometry(profile.map(([y, r]) => new T.Vector2(r, y)), 26)
  const p = cap.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), y = p.getY(i)
    // Tuck the ends behind her shoulders so her jacket stays visible.
    p.setZ(i, z * .91 - .111 - Math.max(-y - .09, 0) * Math.max(z, 0) * 1.7)
  }
  cap.computeVertexNormals()
  s.add(cap, hair)
  lock(s, chestnut, [
    [-.179, .417, .189, 0, 0], [-.054, .424, .215, .144, .188],
    [.124, .377, .249, .17, .185], [.327, .271, .208, .158, .162],
    [.461, .066, .129, .112, .15], [.476, -.213, .106, .105, .155],
    [.43, -.473, .083, .08, .119], [.352, -.548, .065, 0, 0],
  ])
  lock(s, tint(chestnut,hair,.42), [
    [-.13, .403, .207, 0, 0], [-.26, .369, .208, .133, .169],
    [-.41, .207, .168, .131, .156], [-.473, -.014, .106, .102, .149],
    [-.473, -.301, .097, .1, .153], [-.409, -.51, .066, .072, .109],
    [-.356, -.557, .036, 0, 0],
  ])
  s.line(gleam, .015, [[-.087, .462, .369], [.045, .452, .411],
    [.222, .387, .395], [.353, .294, .337]])
  for (const side of signs) {
    s.oval(gleam, side * .465, -.221, .243, .018, .129, .014, -side * .121)
    s.oval(chestnut, side * .386, -.109, -.399, .063, .287, .084, side * .042, .019, -side * .839)
    if(look.hair==='long'){
      s.oval(hair,side*.208,-.45,-.352,.307,.543,.227,-side*.12)
      s.oval(chestnut,side*.403,-.451,-.098,.123,.421,.188,-side*.087)
    }
  }
}

function humanHair(s:Sculpt,look:Look){
  if(look.hair==='none')return
  if(look.hair==='bun')return curls(s,look)
  if(look.hair==='bob'||look.hair==='long')return bob(s,look)
  const color=rgb(look.hairColor),dark=tint(color,ink,.52),light=tint(color,white,.095)
  s.oval(dark,0,.075,-.118,.526,.475,.473,0,0,0,22)
  const spiky=look.hair==='spikes'&&!s.hairUnderHat
  for(let i=-3;i<=3;i++){
    const a=i*.43,x=.407*sin(a),y=.079+.281*cos(a)
    if(spiky)s.add(new T.ConeGeometry(.176,.528,10),i%2?dark:color,x,y+.135,.035,-a*.83+.17,-.24)
    s.oval(i%2?color:dark,x,y,.31*cos(a),.124,.162,.138,-a*.7+.43,-.28)
  }
  s.oval(color,.07,.396,.245,.257,.124,.153,-.36)
  s.oval(light,.12,.442,.358,.117,.018,.021,-.31)
  s.hairUnderHat=false
  if(look.hair==='puffs')for(const side of signs){
    s.oval(rgb(look.accent),side*.411,.316,-.121,.156)
    s.oval(dark,side*.553,.445,-.158,.244)
    for(let i=0;i<8;i++){
      const a=i*PI/4
      s.oval(i%2?color:dark,side*(.563+.167*cos(a)),.46+.166*sin(a),-.087,.131,.138,.154)
    }
  }
}

function creature(s:Sculpt,look: CostumedLook){
  const base=rgb(look.skin),fur=rgb(look.hairColor),accent=rgb(look.accent)
  for(const side of signs){
    switch(look.species){
      case 'bunny':
        s.oval(base,side*.229,.522,-.066,.153,.407,.125,-side*.29)
        s.oval(fur,side*.247,.577,.017,.087,.283,.062,-side*.29)
        break
      case 'cat':
      case 'fox': {
        const fox=look.species==='fox',h=fox?.565:.445
        const offset=look.hat==='cap'?.092:0
        s.add(new T.ConeGeometry(.234,h,14).scale(1,1,.71),base,side*(.339+offset*.39),.39+offset,-.013,-side*.376)
        s.add(new T.ConeGeometry(.142,h*.64,14).scale(1,1,.59),fur,side*(.347+offset*.39),.413+offset,.075,-side*.376)
        if(fox){
          s.oval(fur,side*.247,-.181,.203,.213,.115,.131,side*.342)
          s.oval(fur,side*.396,-.146,.152,.118,.053,.08,side*.478)
        }else for(let k=0;k<2;k++)s.oval(tint(base,ink,.44),side*(.397+k*.021),-.007+k*.069,.23,.061,.019,.065,side*.23)
        break
      }
      case 'bear':
        s.oval(base,.387*side,.331,-.037,.202,.201,.123)
        s.oval(fur,.404*side,.347,.05,.121,.129,.069)
        break
      case 'dragon':
        s.add(new T.ConeGeometry(.121,.416,11),fur,side*.329,.419,-.061,-side*.399,-.48)
        for(let i=0;i<3;i++)s.oval(i===1?accent:base,side*.448,.18-i*.124,-.102,
          .213,.082,.107,side*(.81-i*.443))
        s.oval(fur,side*.284,.184,.289,.055,.045,.033)
        break
      case 'alien':
        s.line(base,.041,[[.27*side,.243,-.089],[.39*side,.44,-.119],[side*.537,.523,-.092]])
        s.oval(fur,.538*side,.524,-.087,.123)
        s.oval(white,.538*side-.023,.552,.021,.032)
        s.oval(fur,.162*side,.256,.32,.049,.068,.048,-side*.43)
        break
      case 'robot':
        s.box(accent,.395*side,.376,.347,.093,.065,.044,.018)
        break
    }
  }
  if(look.species==='robot'&&!look.headpiece&&!['wizard','cap','beanie'].includes(look.hat)){
    s.box(rgb(look.hairColor),0,.49,0,.213,.106,.16,.037)
    s.line(ink,.024,[[0,.503,0],[.025,.601,0],[.073,.69,0]])
    s.oval(accent,.073,.695,0,.089)
  }
}

function headwear(s:Sculpt,look:Look){
  const main=rgb(look.color),accent=rgb(look.accent),human=look.species==='human'
  const hair=human&&look.hair!=='none',lift=hair?.081:0
  const x=human?.369:.326,y=.269+lift
  const z=hair?.341:look.species==='robot'?.432:.259
  switch(look.hat){
    case 'flower':
      if(hair&&look.hair==='bun'){
        daisy(s,[-.289,.52,.213],.135,main)
        daisy(s,[-.133,.562,.241],.071,white)
      }else daisy(s,[x,y,z],.122,accent)
      break
    case 'bow':
      for(const side of signs){
        s.oval(accent,x+.107*side,y+.042*side,z,.126,.103,.071,side*.65)
        s.oval(tint(accent,white,.38),x+.119*side,y+.042*side+.039,z+.053,.061,.021,.024,side*.65)
      }
      s.oval(main,x,y,z+.037,.076)
      break
    case 'cap':
      s.oval(accent,0,.328+lift,-.022,.489,.253,.445,0,0,0,22)
      s.oval(accent,0,.581+lift,-.028,.058,.035,.058)
      s.oval(tint(accent,ink,.36),-.114,.264+lift,.353,.392,.04,.282,.032,.05,-.24,22)
      s.oval(white,0,.396+lift,.406,.085,.085,.035)
      s.oval(main,0,.398+lift,.437,.049,.05,.018)
      break
    case 'beanie':
      s.oval(main,0,.349+lift,-.058,.495,.309,.47,0,0,0,20)
      s.oval(accent,0,.279+lift,-.009,.534,.106,.479,0,0,0,24)
      s.oval(accent,.018,.687+lift,-.12,.133)
      for(let i=-4;i<=4;i++)s.oval(tint(accent,white,.13),.495*sin(i*.275),.282+lift,.457*cos(i*.275),
        .031,.077,.029,-.06)
      break
    case 'wizard':
      s.oval(main,0,.294+lift,-.034,.583,.071,.552,.067,0,0,24)
      s.add(new T.ConeGeometry(.355,.678,21),main,.083,.585+lift,-.067,-.245,-.221)
      s.oval(accent,.029,.402+lift,-.036,.357,.087,.339,.032)
      s.oval(sunshine,.166,.918+lift,-.134,.071)
      s.add(new T.OctahedronGeometry(.089),sunshine,.076,.589+lift,.111)
      break
    case 'tiara':
      s.line(sunshine,.032,[[-.324,y-.036,z-.017],[0,y,.448],[.324,y-.036,z-.017]])
      for(let i=-1;i<=1;i++){
        const h=i?.129:.192
        s.add(new T.ConeGeometry(.115,h,9),sunshine,.168*i,y+h*.47,.414-.033*Math.abs(i),-i*.146)
        s.oval(accent,.18*i,y+h,.415-.03*Math.abs(i),.046)
      }
      s.add(new T.OctahedronGeometry(.085),main,0,y+.061,.484)
      break
    case 'headphones':
      s.line(accent,.059,[[-.54,0,.033],[-.498,.352,.022],[0,.51+lift,0],[.498,.352,.022],[.54,0,.033]])
      for(const side of signs){
        s.oval(ink,side*.521,-.039,.02,.114,.202,.185)
        s.oval(accent,side*.59,-.039,.02,.103,.172,.174)
        s.oval(main,side*.653,-.039,.02,.057,.116,.116)
      }
  }
}

function runner(group: T.Group, look:CostumedLook) {
  const main=rgb(look.color),trim=tint(main,ink,.69),light=rgb(look.accent),skin=rgb(look.skin)
  const kind='runner:'
  const body = part(group, kind + ' jacket', [0, .73, 0], s => {
    s.oval(trim, 0, -.197, 0, .265, .158, .206)
    s.lathe(main, [[-.232, 0], [-.229, .253], [-.21, .28], [-.164, .279],
      [.114, .217], [.188, .147], [.192, 0]], .83, 16)
    s.lathe(white, [[-.194, .28], [-.164, .284]], .835, 16)
    if(look.outfit==='hoodie'){
      s.oval(light, 0, .105, -.125, .295, .14, .157)
      s.line(light, .021, [[0, -.158, .226], [0, -.02, .205], [0, .106, .179]])
      s.oval(sunshine, 0, .031, .208, .047)
      s.oval(white, .136, -.021, .172, .047, .046, .023, 0, 0, .46)
    }else if(look.outfit==='dress'){
      s.lathe(main,[[-.292,0],[-.287,.359],[-.256,.363],[-.039,.211]],.87)
      s.lathe(light,[[-.272,.366],[-.234,.351]],.875)
      daisy(s,[0,-.031,.218],.079,light)
    }else if(look.outfit==='overalls'){
      for(const side of signs){
        s.box(light,side*.111,.05,.153,.079,.285,.069,.022,-side*.174)
        s.oval(sunshine,side*.097,-.005,.197,.036)
      }
      s.box(light,0,-.099,.222,.201,.122,.038,.015)
    }else{
      s.oval(light,0,-.181,-.313,.338,.417,.063,0,.352)
      s.box(light,0,.107,0,.467,.092,.386,.039)
      s.add(new T.OctahedronGeometry(.121),sunshine,0,-.026,.203)
    }
    if(look.backpiece)drawBackpiece(s,look.backpiece)
    if(look.species==='fox'||look.species==='cat'){
      const fox=look.species==='fox'
      s.line(skin,fox?.138:.055,[[0,-.169,-.148],[.257,-.212,-.386],[.421,-.096,-.475],[.458,.094,-.507]])
      s.oval(rgb(look.hairColor),.438,.131,-.499,fox?.13:.057,fox?.162:.089,fox?.13:.059,.3)
    }else if(look.species==='bunny'||look.species==='bear')s.oval(white,0,-.164,-.245,.132)
    else if(look.species==='dragon'&&!look.backpiece)for(const side of signs){
      s.oval(skin,side*.3,.016,-.245,.27,.084,.149,side*.69)
      s.oval(light,side*.308,-.053,-.291,.186,.059,.144,side*.63)
    }
  })
  const head = part(body, kind + ' head', [0, .637, 0], s => {
    face(s,look)
    if(look.species==='human'){
      s.hairUnderHat=!!look.headpiece||['wizard','cap','beanie'].includes(look.hat)
      humanHair(s,look)
      s.hairUnderHat=false
    }else creature(s,look)
    if(look.headpiece)drawHeadpiece(s,look.headpiece)
    else headwear(s,look)
    glasses(s,look.glasses)
  })
  const limbs = signs.map(side => {
    const leg = part(body, kind + ' shoe', [side * .125, -.221, 0], s => {
      s.oval(trim, 0, -.14, 0, .099, .185, .102)
      if(look.footwear)return drawFootwear(s,look.footwear,side)
      s.oval(white, 0, -.267, 0, .1, .105, .1)
      s.oval(main, 0, -.366, .038, .126, .105, .177)
      s.oval(white, 0, -.438, .048, .128, .055, .18)
      s.oval(light, 0, -.327, .16, .089, .034, .041)
    })
    const arm = part(body, kind + ' glove ' + side, [side * .226, .064, 0], s => {
      s.oval(main, side * .047, -.095, 0, .1, .173, .11, side * .383)
      s.oval(white, side * .097, -.208, .053, .098, .066, .089, .17 * side, -.574)
      s.oval(skin, side * .108, -.252, .119, .103, .101, .105)
      s.oval(skin, side * .057, -.207, .172, .051)
    })
    return { leg, arm, side }
  })
  return (t: number, weight: number) => {
    const stride = weight * sin(14 * t), idle = 1 - weight
    body.position.y = .73 + .089 * stride ** 2
    body.rotation.x = .119 * weight
    body.rotation.z = .062 * stride + idle * .029 * sin(2.9 * t)
    body.rotation.y = -.155 * stride
    head.position.y = .637 + weight * .023 * sin(28 * t) + idle * .015 * sin(4 * t)
    head.rotation.x = -.349 - body.rotation.x + weight * .045 * sin(28 * t) + idle * .033 * cos(4 * t)
    head.rotation.z = .032 * cos(4 * t) - .7 * body.rotation.z
    head.rotation.y = -body.rotation.y + idle * .1 * sin(t * 1.9)
    for (const { arm, leg, side } of limbs) {
      leg.rotation.x = .91 * side * stride
      arm.rotation.x = -.96 * side * stride - .28 * weight + idle * (-.09 + .13 * side * cos(3 * t))
      arm.rotation.z = side * (.32 * weight + idle * (.1 + .08 * sin(3 * t)))
    }
  }
}

function villain(s: Sculpt, candy: boolean) {
  if (candy) {
    // Twist wrapping projects beyond the centre even in an overhead view.
    for (const side of signs) {
      s.add(new T.CylinderGeometry(.271, .075, .323, 9), 0x972feb, side * .532, 0, 0, -side * PI / 2)
      for (let i = 0; i < 5; i++) {
        const angle = PI * 2 * i / 5
        s.oval(0xee77ff, side * .552, .147 * cos(angle), .147 * sin(angle),
          .195, .078, .059, side * .52, angle)
      }
      s.oval(sunshine, side * .423, 0, 0, .055, .144, .144)
    }
    s.oval(0x7b23c6, 0, 0, 0, .454, .454, .392, 0, 0, 0, 24)
    for (let i = 0; i < 8; i++) {
      const a = i * PI / 4
      const g = new T.SphereGeometry(1, 5, 14, a, PI * .135, .716, 2.425)
      g.rotateX(PI / 2).scale(.464, .464, .401)
      const points = g.getAttribute('position')
      for (let j = 0; j < points.count; j++) {
        const x = points.getX(j), y = points.getY(j), twist = 1.9 * points.getZ(j)
        points.setXY(j, x * cos(twist) - y * sin(twist), x * sin(twist) + y * cos(twist))
      }
      g.computeVertexNormals()
      s.add(g, i % 2 ? 0xfa41dd : 0xffccfa)
    }
  } else {
    s.box(0x572333, 0, .017, 0, .746, 1.006, .287, .048)
    for (const x of [-.175, .175]) for (const y of [.024, .347]) {
      s.box(0x98432c, x, y, .147, .331, .311, .137, .048)
      s.box(0xbb6135, x, y, .202, .256, .23, .05, .023)
    }
    s.box(0xb51448, 0, -.314, 0, .777, .382, .365, .064)
    s.box(0xff3263, 0, -.288, .124, .773, .289, .171, .042)
    s.box(0xffd54c, 0, -.436, 0, .783, .054, .38, .022)
    s.box(white, 0, -.126, 0, .8, .077, .399, .028)
    s.box(white, -.211, -.121, .193, .329, .089, .073, .025, -.179)
    s.box(white, .212, -.122, .193, .329, .09, .073, .025, .142)
  }
  const z = candy ? .373 : .25
  for (const side of signs) {
    const x = side * .149
    s.oval(ink, x, .055, z, .149, .122, .04, side * .22, 0, candy ? .276 * side : 0, 16)
    s.oval(0xffef70, x, .055, z + .026, .134, .105, .04, side * .251, 0, candy ? .276 * side : 0, 16)
    s.oval(0x341129, x * .744, .051, z + .063, .054, .079, .023)
    s.oval(white, x * .744 - .014, .066, z + .084, .017)
    s.box(ink, x, .159, z + .05, .337, .077, .078, .035, side * .42)
    if (!candy) s.oval(0xdf8552, side * .185, .424, .226, .079, .015, .014)
  }
  const mz = candy ? .363 : .236
  s.oval(ink, 0, -.172, mz, .195, .101, .036, .096, candy ? .345 : 0, 0, 16)
  s.oval(0xff456f, .015, -.209, mz + .024, .082, .039, .019, .087, .189)
  for (const side of signs) {
    s.add(new T.ConeGeometry(.049, .101, 8), white, side * .103, -.155, mz + .047, PI + side * .19)
  }
}

function produce(s: Sculpt, kind: Kind) {
  let width = .143, z = .34, y = -.042
  if (kind === 'apple') {
    for (const side of signs) {
      s.oval(0xf22c45, side * .112, 0, 0, .302, .389, .364, -side * .116, 0, 0, 20)
    }
    s.line(0x763a25, .037, [[0, .279, 0], [.018, .456, 0], [.092, .562, 0]])
    s.oval(0x54ca3c, -.126, .476, 0, .202, .099, .07, -.464, -.407)
    s.oval(0xffdad6, -.218, .211, .284, .041, .091, .023, -.435, -.389, -.379)
    z = .364
  } else if (kind === 'berry') {
    const profile: [number, number][] = [[-.426, 0], [-.412, .079], [-.32, .216], [-.14, .346],
      [.051, .416], [.174, .398], [.29, .325], [.354, .188], [.374, 0]]
    s.lathe(0xff265c, profile)
    for (let i = 0; i < 5; i++) {
      const [sy, r] = profile[i + 2]
      for (let j = 0; j < 10; j++) {
        const a = (j + .5 * (i % 2)) * PI / 5
        if (sy < .15 && sy > -.29 && cos(a) > .476) continue
        s.oval(0xffda71, r * sin(a), sy, r * cos(a), .024, .043, .019, 0, i * -.276 + .602, a, 7)
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3
      s.oval(i % 2 ? 0x46c728 : 0x299640, .147 * sin(a), .359, .147 * cos(a),
        .097, .056, .206, 0, .25, a)
    }
    s.oval(0x5bcc39, .013, .419, 0, .052, .128, .053, -.214)
    y = .041
    z = .392
  } else if (kind === 'carrot') {
    s.lathe(0xff8014, [[-.494, 0], [-.486, .043], [-.412, .105], [.011, .288],
      [.199, .346], [.312, .325], [.391, .203], [.422, 0]])
    for (let i = -1; i <= 1; i++) {
      s.oval(i ? 0x37ae3c : 0x7bda2a, .145 * i, .524 + (i === 0 ? .053 : 0),
        i * .041, .104, .223, .079, -.726 * i)
    }
    s.oval(0xd95518, -.074, -.207, .161, .093, .019, .017, -.081, .285, -.359)
    s.oval(0xd95518, .161, .281, .289, .111, .018, .018, .056, -.111, .521)
    width = .118
    z = .303
    y = .104
  } else {
    s.lathe(0x9cdb43, [[-.416, 0], [-.408, .141], [-.366, .211], [-.106, .238],
      [.175, .341], [.197, 0]])
    for (let i = 0; i < 7; i++) {
      const a = (i + .5) * 2 * PI / 7
      s.oval([0x20894a, 0x2eaf41, 0x46bf28][i % 3], .275 * sin(a), .205 + .044 * cos(i * 4), .227 * cos(a), .223, .212, .208)
    }
    s.oval(0x54cc32, 0, .321, 0, .34, .239, .321)
    s.oval(0x7ae543, -.116, .389, .141, .136, .141, .127)
    width = .105
    z = .227
    y = -.11
  }
  for (const side of signs) {
    s.oval(ink, width * side, y, z, .047, .078, .039, 0, 0, side * .383, 14)
    s.oval(white, width * side - .011, y + .024, z + .036, .016)
    s.oval(kind === 'apple' || kind === 'berry' ? 0xff94af : pink,
      width * 1.435 * side, y - .075, z - (kind === 'apple' ? .017 : .045), .061, .031, .022, 0, .21, side * .619)
  }
  const mouth = z + (kind === 'apple' ? 0 : .013)
  s.line(ink, .016, [[-.067, y - .071, mouth], [-.041, y - .104, mouth],
    [0, y - .115, mouth], [.041, y - .104, mouth], [.067, y - .071, mouth]])
}

// Produce walks continuously after GO, even when the display catches up
// between updates. Only the picnic trail stays still. The simulation sends
// those same street coordinates in both the trail and the piece list.
export function walkingSnack(p: Point, frame: Pick<Frame, 'time' | 'trip'>) {
  if (frame.time <= 0) return false
  return !frame.trip?.trail?.some(q => q.road === p.road && q.x === p.x && q.y === p.y)
}

function snack(group: T.Group, kind: Kind) {
  const bad = kind === 'candy' || kind === 'choco'
  const height = bad || kind === 'carrot' ? .688 : .601
  const body = part(group, kind, [0, height, 0], s => {
    if (bad) villain(s, kind === 'candy')
    else produce(s, kind)
  })
  const shoes = signs.map(side => {
    const x = side * (bad ? .19 : .115)
    return part(group, bad ? 'stomper' : 'skipper', [x, .294, .072], s => {
      s.oval(ink, 0, -.018, -.021, .056, .171, .054)
      s.oval(bad ? 0x47214f : 0x5b3645, 0, -.186, .04, bad ? .139 : .098, .107, .148)
      s.oval(bad ? 0xeb153f : 0xffc91b, 0, -.245, .04, bad ? .141 : .099, .052, .153)
    })
  })
  return (t: number, weight: number) => {
    const tempo = t * (bad ? 15 : 10)
    const swing = weight * sin(tempo), sway = (1 - weight) * sin(3 * t)
    body.position.y = height + (bad ? .066 : .094) * swing ** 2 + .022 * sway
    body.rotation.z = (bad ? .12 : .144) * (swing + sway)
    body.rotation.x = -.297 + .081 * (weight * cos(2 * tempo) + (1 - weight) * cos(6 * t))
    body.rotation.y = .147 * swing
    for (let i = 0; i < 2; i++) {
      const shoe = shoes[i]
      shoe.rotation.x = signs[i] * .83 * swing
      shoe.position.y = body.position.y - height + .294
      shoe.position.x = signs[i] * (bad ? .19 : .115) + (height - .294) * sin(body.rotation.z)
    }
  }
}

function crown(group: T.Group) {
  const jewel = part(group, 'crown', [0, 0, 0], s => {
    // A continuous gold circlet with seven rounded points.
    const band = new T.LatheGeometry([[.329, 0], [.397, 0], [.431, .036], [.428, .087],
      [.398, .103], [.445, .227], [.462, .25], [.414, .25], [.365, .215], [.329, 0]]
      .map(([r, y]) => new T.Vector2(r, y)), 56)
    const points = band.getAttribute('position')
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i), y = points.getY(i)
      if (y < .215) continue
      const rise = ((1 + cos(7 * Math.atan2(x, z))) * .5) ** 1.6
      points.setXYZ(i, x * (1 + .15 * rise), y + rise * .304, z * (1 + .15 * rise))
    }
    band.computeVertexNormals()
    s.add(band, 0xffbb0c)
    s.add(new T.TorusGeometry(.409, .031, 6, 24), 0xffed58, 0, .061, 0, 0, PI / 2)
    for (let i = 0; i < 7; i++) {
      const a = i * PI * 2 / 7
      const x = sin(a), z = cos(a)
      s.oval(0xffdf4b, .507 * x, .551, .507 * z, .074)
      s.oval(0xffe53e, .449 * x, .222, .449 * z, .108, .122, .04, 0, .219, a)
      s.add(new T.OctahedronGeometry(.102).scale(.89, 1, .65),
        [0xff2170, 0x00daca, 0x9b3efc][i % 3], .489 * x, .222, .489 * z, 0, .219, a)
    }
  })
  return (t: number) => {
    jewel.position.y = .052 * (1 + sin(4.59 * t))
    jewel.rotation.z = .074 * sin(4 * t)
    jewel.rotation.y = .516 * t
  }
}

/** +Z is forward. Feet touch y=0. The caller positions and turns the root. */
export function makeFigure(kind: Kind,look?:CostumedLook): { group: T.Group, animate: (timeSeconds: number, weight: number) => void } {
  const group = new T.Group()
  group.name = kind
  const animate = kind === 'curl' || kind === 'bob' ? runner(group,look??defaultLook(kind==='curl'?0:1)) :
    kind === 'crown' ? crown(group) : snack(group, kind)
  animate(0, 0)
  return { group, animate }
}

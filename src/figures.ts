import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Kind = 'curl' | 'bob' | 'candy' | 'choco' | 'carrot' | 'apple' | 'broccoli' | 'berry' | 'crown'
type XYZ = [number, number, number]
const white = 0xfffcf0, ink = 0x281829, pink = 0xff7491, sunshine = 0xffcb20
const signs = [-1, 1]
const { PI, sin, cos } = Math

// Bake the coloured pieces of each moving part into a single indexed mesh.
// Characters that share a costume also share its immutable buffers.
const modelParts = new Map<string, T.BufferGeometry>()
const finish = new T.MeshStandardMaterial({ vertexColors: true, roughness: .56 })
class Sculpt {
  private pos: number[] = []
  private norm: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  add(g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) {
    if (rz) g.rotateZ(rz)
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    const start = this.pos.length / 3
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    const c = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      this.pos.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i))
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

function part(parent: T.Object3D, key: string, pos: XYZ, draw: (s: Sculpt) => void) {
  let geometry = modelParts.get(key)
  if (!geometry) {
    const sculpt = new Sculpt()
    draw(sculpt)
    geometry = sculpt.build()
    modelParts.set(key, geometry)
  }
  const mesh = new T.Mesh(geometry, finish)
  mesh.name = key
  mesh.position.set(...pos)
  mesh.castShadow = true
  parent.add(mesh)
  return mesh
}

function face(s: Sculpt, curl: boolean) {
  const skin = curl ? 0xd68a58 : 0xffc195
  s.oval(skin, 0, 0, 0, .49, .45, .46, 0, 0, 0, 28)
  for (const side of signs) {
    s.oval(skin, .47 * side, -.08, 0, .09, .105, .065)
    s.oval(0xff976f, .484 * side, -.08, .049, .052, .06, .02)
    s.oval(sunshine, .499 * side, -.149, .05, .033)
    const x = side * .183
    s.oval(white, x, -.034, .422, .091, .112, .032, 0, 0, side * .36, 16)
    s.oval(ink, x * .96, -.034, .446, .073, .099, .029, 0, 0, side * .36, 16)
    s.oval(0x7d4041, x * .96, -.092, .464, .042, .023, .009, 0, 0, side * .36)
    s.oval(0xffffff, x * .96 - .021, .007, .474 + side * .007, .025)
    s.oval(white, x * .96 + .021, -.065, .472 - side * .006, .011)
    s.oval(ink, side * .253, .023, .392, .051, .018, .019, side * .53, 0, side * .32)
    s.line(0x582530, .016, [[side * .111, .115, .435], [x, .136, .409], [side * .249, .118, .383]])
    s.oval(curl ? 0xf16a56 : 0xff8679, .293 * side, -.15, .334, .078, .044, .018, 0, .33, side * .65)
    if (!curl) for (let i = 0; i < 3; i++) {
      s.oval(0xd96750, (.263 + i * .023) * side, i === 1 ? -.128 : -.145, .377 - i * .016, .01)
    }
  }
  s.oval(curl ? 0xc56a46 : 0xf29976, 0, -.106, .451, .035, .024, .022)
  const smile = new T.Shape()
  smile.moveTo(-.104, .049)
  smile.quadraticCurveTo(0, .017, .104, .049)
  smile.bezierCurveTo(.091, -.104, -.091, -.104, -.104, .049)
  s.add(new T.ShapeGeometry(smile, 8), 0x631e30, 0, -.21, .422, 0, .49)
  s.oval(0xff617a, 0, -.241, .412, .052, .021, .009, 0, .49)
  s.oval(white, 0, -.19, .436, .074, .014, .009, 0, .49)
}

function curls(s: Sculpt) {
  const dark = 0x351827, cocoa = 0x572936, warm = 0x6e3640
  s.oval(dark, 0, .09, -.094, .555, .52, .523, 0, 0, 0, 20)
  for (let i = 0; i < 11; i++) {
    const angle = i * .31 - 1.55
    s.oval([cocoa, dark, warm, cocoa][i % 4], .44 * sin(angle), .107 + .245 * cos(angle) + .047 * sin(3 * i),
      .359 * cos(angle), .154, .157, .147)
  }
  for (const side of signs) {
    s.oval(sunshine, side * .415, .375, -.006, .11, .23, .218, side * .79)
    s.oval(cocoa, side * .55, .447, -.061, .286, .28, .3)
    for (let i = 0; i < 9; i++) {
      const a = i * PI * 2 / 9
      const r = .105 + .038 * (1 + cos(4 * i)) * .5
      s.oval([dark, cocoa, warm, cocoa][i % 4], side * (.55 + .185 * cos(a)),
        .447 + .18 * sin(a), -.005 + .084 * sin(i * 3), r, r, r * 1.28, 0, 0, 0, 9)
    }
    s.oval(cocoa, side * .585, .472, .172, .162, .16, .118)
    s.oval(0x9c5351, side * .571, .517, .272, .052, .023, .018, side * .24)
    s.oval(0xffba15, side * .391, .31, .201, .077, .062, .068)
    s.oval(0xffe54e, side * .461, .231, .206, .081, .08, .073)
    s.oval(0xffec99, side * .46, .249, .273, .031)
  }
}

function bob(s: Sculpt) {
  const hair = 0x713233, chestnut = 0x99453a
  s.oval(hair, 0, .026, -.142, .548, .544, .491, 0, 0, 0, 22)
  s.box(hair, 0, -.157, -.206, 1.068, .684, .697, .214)
  for (const side of signs) {
    s.oval(chestnut, .457 * side, -.054, .094, .104, .437, .199, .118 * side)
    s.oval(0xc06545, .47 * side, .028, .29, .022, .125, .014, .115 * side)
  }
  // Smooth blunt fringe and a bright headband which reads from the rear.
  s.oval(chestnut, 0, .308, .22, .475, .232, .279, 0, 0, 0, 20)
  for (let i = -2; i <= 2; i++) {
    const a = i * .39
    s.oval(i % 2 ? 0x903a31 : chestnut, sin(a) * .482, .293 - .018 * i,
      .394 * cos(a), .126, .183, .137, -.08, .33, a, 14)
  }
  s.line(0x00daca, .056, Array.from({ length: 12 }, (_, i): XYZ => {
    const a = i * PI / 11
    return [.525 * cos(a), .017 + .537 * sin(a), .031]
  }))
  s.oval(0x009d9c, .315, .45, .156, .16, .076, .08, -.55)
  s.oval(0x02efd1, .241, .535, .206, .112, .161, .08, .46)
  s.oval(0x00d3cd, .48, .432, .195, .154, .115, .088, -.15)
  s.oval(0xffe254, .368, .48, .263, .072, .079, .068)
}

function girl(group: T.Group, kind: 'curl' | 'bob') {
  const curl = kind === 'curl'
  const main = curl ? 0xff3164 : 0x00ced0, trim = curl ? 0xb41358 : 0x0072a5
  const light = curl ? 0xff8c9b : 0x70ffe6, skin = curl ? 0xd68a58 : 0xffc195
  const body = part(group, kind + ' jacket', [0, .73, 0], s => {
    s.oval(trim, 0, -.197, 0, .265, .158, .206)
    s.lathe(main, [[-.232, 0], [-.229, .253], [-.21, .28], [-.164, .279],
      [.114, .217], [.188, .147], [.192, 0]], .83, 16)
    s.lathe(white, [[-.194, .28], [-.164, .284]], .835, 16)
    s.oval(light, 0, .105, -.125, .295, .14, .157)
    s.line(light, .021, [[0, -.158, .226], [0, -.02, .205], [0, .106, .179]])
    s.oval(sunshine, 0, .031, .208, .047)
    s.oval(white, .136, -.021, .172, .047, .046, .023, 0, 0, .46)
  })
  const head = part(body, kind + ' head', [0, .637, 0], s => {
    face(s, curl)
    if (curl) curls(s)
    else bob(s)
  })
  const limbs = signs.map(side => {
    const leg = part(body, kind + ' shoe', [side * .125, -.221, 0], s => {
      s.oval(trim, 0, -.14, 0, .099, .185, .102)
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
  return (t: number, running: boolean) => {
    const stride = running ? sin(14 * t) : 0
    body.position.y = .73 + .089 * stride ** 2
    body.rotation.x = running ? .119 : 0
    body.rotation.z = running ? .062 * stride : .029 * sin(2.9 * t)
    body.rotation.y = -.155 * stride
    head.position.y = .637 + (running ? .023 * sin(28 * t) : .015 * sin(4 * t))
    head.rotation.x = -.349 - body.rotation.x + (running ? .045 * sin(28 * t) : .033 * cos(4 * t))
    head.rotation.z = .032 * cos(4 * t) - .7 * body.rotation.z
    head.rotation.y = -body.rotation.y + (running ? 0 : .1 * sin(t * 1.9))
    for (const { arm, leg, side } of limbs) {
      leg.rotation.x = .91 * side * stride
      arm.rotation.x = running ? -.96 * side * stride - .28 : -.09 + .13 * side * cos(3 * t)
      arm.rotation.z = side * (running ? .32 : .1 + .08 * sin(3 * t))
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
  return (t: number, running: boolean) => {
    const tempo = t * (running ? (bad ? 15 : 12) : 3)
    const swing = running ? sin(tempo) : 0
    body.position.y = height + (running ? (.066 + (bad ? 0 : .097)) * swing ** 2 : .022 * sin(tempo))
    body.rotation.z = (bad ? .12 : .144) * sin(tempo)
    body.rotation.x = -.297 + .081 * cos(2 * tempo)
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
export function makeFigure(kind: Kind): { group: T.Group, animate: (timeSeconds: number, running: boolean) => void } {
  const group = new T.Group()
  group.name = kind
  const animate = kind === 'curl' || kind === 'bob' ? girl(group, kind) :
    kind === 'crown' ? crown(group) : snack(group, kind)
  animate(0, false)
  return { group, animate }
}

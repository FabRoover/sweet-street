import type { Point, Town } from '../shared/types'
import { ANGLE, type Frame } from '../shared/play'
import type { Kind } from './figures'

type Brush = CanvasRenderingContext2D
type Project = (p: Point, h?: number) => Point
type Prop = Point & { house: boolean, tone: number, size: number, c: number, s: number }
const zero = { x: 0, y: 0 }
const greenery = ['#5bbe49', '#37b76e', '#7dcc43', '#f895b2', '#53bd59', '#57c886', '#f7bc50']
const roofs = ['#ef6652', '#f79643', '#467fa9', '#df5176', '#9873c3', '#239caa', '#f37749']
const walls = ['#fff2ce', '#ffdeae', '#f5f5c9', '#caf1e8', '#fcd6bd']
const icons: Partial<Record<Kind, HTMLImageElement>> = {}

function contains({ x, y }: Point, ring: Point[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

// Keep props clear of routes even on a tiny playing area. Fill in missing
// footprints beside the streets, and give parks a denser scattering of trees.
function scenery(town: Town) {
  let seed = 7847 + town.nodes.length
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const props: Prop[] = []
  const roads = town.edges.map(e => {
    const a = town.nodes[e.a], b = town.nodes[e.b]
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
    return { a, len, c: dx / len, s: dy / len, kind: e.kind }
  })
  function place(p: Point, house: boolean) {
    const radius = house ? 8 : 3.4
    if (props.some(q => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < (radius + (q.house ? 8 : 3.4)) ** 2)) return
    if (town.water.some(r => contains(p, r))) return
    const park = town.parks.some(r => contains(p, r))
    if (house && park) return
    if (!house && !park && random() < .38) return
    let dist = Infinity, c = 1, s = 0
    for (const road of roads) {
      const x = p.x - road.a.x, y = p.y - road.a.y
      const t = Math.max(0, Math.min(road.len, x * road.c + y * road.s))
      const d = (x - road.c * t) ** 2 + (y - road.s * t) ** 2
      if (d < (house ? 16 : 10) ** 2) return
      if (d < dist) { dist = d; c = road.c; s = road.s }
    }
    props.push({ ...p, house, tone: Math.floor(random() * 7), size: .86 + random() * .28, c, s })
  }
  for (const ring of town.buildings) {
    if (!ring.length) continue
    const p = { x: 0, y: 0 }
    for (const q of ring) { p.x += q.x / ring.length; p.y += q.y / ring.length }
    place(p, true)
  }
  for (const road of roads) {
    if (road.kind === 'shortcut') continue
    for (const sign of [-1, 1]) for (let t = 5; t < road.len; t += 16) {
      const offset = (17 + random() * 2) * sign
      if (random() < .67) place({ x: road.a.x + road.c * t - road.s * offset, y: road.a.y + road.s * t + road.c * offset }, true)
    }
  }
  for (let i = 0; i < 2000; i++) {
    const coord = () => (2 * random() - 1) * (town.radius + 23)
    place({ x: coord(), y: coord() }, false)
  }
  return props
}

function polygon(ctx: Brush, fill: string, points: Point[]) {
  if (!points.length) return
  ctx.fillStyle = fill
  ctx.beginPath()
  for (const p of points) ctx.lineTo(p.x, p.y)
  ctx.closePath()
  ctx.fill()
}
function oval(ctx: Brush, fill: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  ctx.fill()
}

function ground(ctx: Brush, town: Town, project: Project) {
  // Transform the street network as one plane. This gives every road a
  // constant width in metres, including its round junctions and markings.
  const a = project(zero), x = project({ x: 1, y: 0 }), y = project({ x: 0, y: 1 })
  const r = town.radius + 37, k = r - 33
  const island = new Path2D()
  island.moveTo(-k, -r)
  island.arcTo(r, -r, r, r, 33)
  island.arcTo(r, r, -r, r, 33)
  island.arcTo(-r, r, -r, -r, 33)
  island.arcTo(-r, -r, r, -r, 33)
  island.closePath()
  for (const [height, ink] of [[-28, '#ae6f70'], [-24, '#dc916c'], [-19, '#ffd896'],
    [-16, '#efae78'], [-10, '#47986f'], [-7, '#68c573'], [0, '#98e49f']] as const) {
    const p = project(zero, height)
    ctx.save()
    ctx.transform(x.x - a.x, x.y - a.y, y.x - a.x, y.y - a.y, p.x, p.y)
    ctx.fillStyle = ink
    ctx.fill(island)
    if (height !== 0) ctx.restore()
  }
  ctx.clip(island)
  ctx.fillStyle = '#a5e9a2'
  for (let i = -r; i < r; i += 30) ctx.fillRect(i, -r, 15, 2 * r)
  for (const ring of town.parks) polygon(ctx, '#76d487', ring)
  for (const ring of town.water) {
    if (ring.length < 3) continue
    polygon(ctx, '#65d5ee', ring)
    ctx.strokeStyle = '#d2faee'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.save()
    ctx.clip()
    ctx.fillStyle = '#acedef'
    const xs = ring.map(p => p.x), ys = ring.map(p => p.y)
    const right = Math.max(...xs), bottom = Math.max(...ys), top = Math.min(...ys)
    for (let i = Math.min(...xs); i < right; i += 29) for (let j = top; j < bottom; j += 22) {
      const u = i + 9 * Math.cos(j * .4), v = j + 4 * Math.sin(i)
      ctx.fillRect(u, v, 4.9, .52)
      ctx.fillRect(u + 3, v + 1.5, 2.2, .44)
    }
    ctx.restore()
  }
  const paths = [new Path2D(), new Path2D(), new Path2D()]
  const stripes = new Path2D(), degree = town.nodes.map(() => 0)
  for (const e of town.edges) { degree[e.a]++; degree[e.b]++ }
  for (const e of town.edges) {
    const u = town.nodes[e.a], v = town.nodes[e.b]
    const path = paths[e.kind === 'shortcut' ? 0 : e.kind === 'path' ? 1 : 2]
    path.moveTo(u.x, u.y); path.lineTo(v.x, v.y)
    if (path !== paths[2] || degree[e.a] < 3) continue
    const dx = v.x - u.x, dy = v.y - u.y, len = Math.hypot(dx, dy)
    if (len < 40) continue
    const c = dx / len, s = dy / len
    for (let i = -4; i <= 4; i += 1.33) {
      stripes.moveTo(u.x + 9 * c - i * s, u.y + 9 * s + i * c)
      stripes.lineTo(u.x + 12.7 * c - i * s, u.y + 12.7 * s + i * c)
    }
  }
  ctx.lineCap = 'round'
  const widths = [7.45, 8.34, 11.08]
  for (const [pad, ink] of [[5, '#80b374'], [4.3, '#fff5cf'], [1.1, '#d39570'], [0, '']] as const) {
    paths.forEach((path, i) => {
      ctx.strokeStyle = ink || ['#78d7c6', '#f4ca9e', '#e9a389'][i]
      ctx.lineWidth = widths[i] + pad
      ctx.stroke(path)
    })
  }
  ctx.strokeStyle = '#fff5da'
  ctx.lineWidth = 1.05
  ctx.setLineDash([.1, 5.3]); ctx.stroke(paths[0]); ctx.stroke(paths[1])
  ctx.lineWidth = .54
  ctx.setLineDash([3.6, 5]); ctx.stroke(paths[2])
  ctx.lineCap = 'butt'
  ctx.lineWidth = .82
  ctx.setLineDash([]); ctx.stroke(stripes)
  ctx.restore()
}

function house(ctx: Brush, project: Project, p: Prop, center: Point) {
  let { c, s } = p
  const across = project({ x: p.x + c, y: p.y + s })
  const along = project({ x: p.x - s, y: p.y + c })
  if (Math.abs(across.x - center.x) < Math.abs(along.x - center.x)) [c, s] = [-s, c]
  if (project({ x: p.x + c, y: p.y + s }).x < center.x) { c *= -1; s *= -1 }
  const pt = (x: number, y: number, h: number) => project({ x: p.x + x * c - y * s, y: p.y + y * c + x * s }, h)
  const w = 5.65 * p.size, d = 4.1, h = 4.9
  const wall = (ink: string, x: number, y: number, width: number, height: number) =>
    polygon(ctx, ink, [pt(x, d, y), pt(x + width, d, y), pt(x + width, d, y + height), pt(x, d, y + height)])
  const right = pt(w, 0, 0).y > center.y ? 1 : -1
  const side = w * right
  polygon(ctx, '#e8b382', [pt(side, -d, 0), pt(side, d, 0), pt(side, d, h), pt(side, -d, h)])
  wall(walls[p.tone % walls.length], -w, 0, 2 * w, h)
  wall('#b76b57', -1.02, 0, 2.04, 3.18)
  wall('#bcebf0', -.7, 1.77, 1.4, 1.04)
  for (const sign of [-1, 1]) {
    const wx = sign * w * .61
    wall('#fff', wx - 1.25, 1.19, 2.5, 2.54)
    wall('#438da9', wx - 1, 1.57, 2, 1.94)
    wall('#88dfe4', wx - .8, 1.57, 1.6, 1.58)
    wall('#fff9eb', wx - .1, 1.57, .2, 1.8)
    const sy = 1.9 * sign
    polygon(ctx, '#54869d', [pt(side, sy - .79, 1.48), pt(side, sy + .79, 1.48),
      pt(side, sy + .79, 3.28), pt(side, sy - .79, 3.28)])
  }
  const roof = roofs[p.tone]
  const peaks = [pt(-w + 1.4, 0, h + 2.8), pt(w - 1.4, 0, h + 2.8)]
  const cap = (side: number) => [pt((w + .6) * side, d + .6, h),
    pt((w + .6) * side, -d - .6, h), peaks[side > 0 ? 1 : 0]]
  polygon(ctx, roof, cap(-right))
  wall('#925256', -w, h - .35, w * 2, .35)
  for (const sign of [-1, 1]) {
    const face = [pt(-w - .6, (d + .6) * sign, h), pt(w + .6, (d + .6) * sign, h), peaks[1], peaks[0]]
    polygon(ctx, roof, face)
    if (sign < 0) polygon(ctx, '#fff6', face)
  }
  for (const f of [.3, .64]) {
    const e = w + .6 - 2 * f, z = (d + .6) * (1 - f), height = h + 2.8 * f
    polygon(ctx, '#7a282b38', [pt(-e, z, height), pt(e, z, height),
      pt(e, z - .13, height + .1), pt(-e, z - .13, height + .1)])
  }
  const end = cap(right)
  polygon(ctx, roof, end)
  polygon(ctx, '#6a324d55', end)
  if (p.tone % 3 === 0) {
    const width = (2 * w - .6) / 9
    for (let i = 0; i < 9; i++) {
      const x = -w + .3 + i * width
      polygon(ctx, i % 2 ? '#fffdec' : roof, [pt(x, d, 4.4), pt(x + width, d, 4.4),
        pt(x + width, d + 1.55, 3.4), pt(x, d + 1.55, 3.4)])
    }
  } else {
    const c = w * .4 * right
    polygon(ctx, '#aa6351', [pt(c, -.5, h + 2.4), pt(c + 1.12, -.5, h + 2.4),
      pt(c + 1.12, -.5, h + 4.2), pt(c, -.5, h + 4.2)])
    polygon(ctx, '#fff9df', [pt(c - .22, -.5, h + 3.8), pt(c + 1.33, -.5, h + 3.8),
      pt(c + 1.33, -.5, h + 4.42), pt(c - .22, -.5, h + 4.42)])
  }
}

function tree(ctx: Brush, p: Prop, { x, y }: Point, scale: number) {
  const r = scale * p.size * 3.12
  ctx.fillStyle = '#a86a50'
  ctx.fillRect(x - .21 * r, y - r, .42 * r, 1.05 * r)
  const top = y - 1.42 * r
  oval(ctx, greenery[p.tone], x, top, r, r * 1.08)
  oval(ctx, '#1b695132', x, top + .16 * r, r, r * .95)
  oval(ctx, greenery[p.tone], x - .13 * r, top - .18 * r, r * .9, r * .88)
  oval(ctx, '#fff5', x - .43 * r, top - .59 * r, .29 * r, .21 * r)
  if (p.tone === 1 || p.tone === 4) {
    oval(ctx, '#ff6546', x + .31 * r, top - .37 * r, .16 * r, .16 * r)
    oval(ctx, '#ffce45', x - .3 * r, top + .24 * r, .16 * r, .16 * r)
  }
}

// Rasterise only the visible neighbourhood plus a scrolling margin. A large
// map or a high-DPI tablet must not allocate a canvas for the entire world.
type Cache = { canvas: HTMLCanvasElement, anchor: Point, margin: number, zoom: number, w: number, h: number, props: Prop[] }
const layers = new WeakMap<Town, Cache>()
function landscape(ctx: Brush, town: Town, project: Project, scale: number) {
  const ratio = ctx.getTransform().a || 1
  const w = ctx.canvas.width / ratio, h = ctx.canvas.height / ratio
  const anchor = project(zero)
  let layer = layers.get(town)
  if (!layer || layer.w !== w || layer.h !== h || Math.abs(layer.zoom - scale) > .0001 ||
      Math.abs(anchor.x - layer.anchor.x) > layer.margin || Math.abs(anchor.y - layer.anchor.y) > layer.margin) {
    const margin = Math.min(320, Math.round(Math.max(w, h) / 3))
    const width = w + 2 * margin, height = h + 2 * margin
    const density = Math.min(ratio, Math.sqrt(2800000 / (width * height)), 3960 / Math.max(width, height))
    const canvas = layer?.canvas || document.createElement('canvas')
    canvas.width = Math.ceil(width * density)
    canvas.height = Math.ceil(height * density)
    const ink = canvas.getContext('2d')!
    ink.scale(canvas.width / width, canvas.height / height)
    ink.translate(margin, margin)
    ground(ink, town, project)
    const props = layer?.props || scenery(town)
    const visible = props.map(p => ({ p, at: project(p) }))
      .filter(({ at }) => at.x >= -margin - scale * 12 && at.y >= -margin - scale * 12 &&
        at.x <= w + margin + scale * 12 && at.y <= h + margin + scale * 12)
      .sort((a, b) => a.at.y - b.at.y)
    for (const { p, at } of visible) {
      const r = scale * (p.house ? 8 : 3.86) * p.size
      oval(ink, '#20635044', at.x + .23 * r, at.y, r, r * .57)
    }
    for (const { p, at } of visible) {
      if (p.house) house(ink, project, p, at)
      else tree(ink, p, at, scale)
    }
    layer = { canvas, anchor, margin, zoom: scale, w, h, props }
    layers.set(town, layer)
  }
  ctx.drawImage(layer.canvas, anchor.x - layer.anchor.x - layer.margin, anchor.y - layer.anchor.y - layer.margin,
    w + 2 * layer.margin, h + 2 * layer.margin)
}

function icon(ctx: Brush, kind: Kind, x: number, y: number, size: number) {
  const image = icons[kind] ??= new Image()
  const suffix = kind === 'curl' || kind === 'bob' ? '-run' : ''
  if (!image.src) image.src = import.meta.env.BASE_URL + 'icons/' + kind + suffix + '.png'
  if (image.complete && image.naturalWidth) ctx.drawImage(image, x - size / 2, y - size / 2, size, size)
  else {
    const ink = { curl: '#fc3c68', bob: '#0ac3ca', choco: '#883d32', candy: '#9f26d9', crown: '#ffd32f',
      apple: '#ff3747', berry: '#ff376a', carrot: '#ff8d0a', broccoli: '#5bcd22' }[kind]
    oval(ctx, ink, x, y, size * .39, size * .39)
  }
}

/** Canvas 2D mode uses the same projection, positions and elevations as the 3D view. */
export function drawFlat(ctx: Brush, town: Town, frame: Frame | undefined, project: Project, scale: number): void {
  ctx.save()
  landscape(ctx, town, project, scale)
  if (frame) {
    for (const actor of [...frame.pieces, ...frame.players]) {
      if (actor.hidden) continue
      const player = actor.kind === 'curl' || actor.kind === 'bob'
      const size = player ? Math.max(24, scale * 10) : Math.max(18, scale * 7)
      const { x, y } = project(actor)
      oval(ctx, '#5b345366', x, y, size * .35, size * .14)
      if (player) {
        ctx.lineWidth = Math.max(2, size * .064)
        ctx.strokeStyle = actor.kind === 'curl' ? '#f42c63' : '#00cadb'
        ctx.beginPath()
        ctx.ellipse(x, y, size * .405, size * .198, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      const bob = Math.sin(frame.time * 8 + actor.facing) * size * .036
      ctx.save()
      ctx.translate(x, y - size * (player ? .359 : .41) - bob)
      if (Math.sin(actor.facing - ANGLE) < 0) ctx.scale(-1, 1)
      icon(ctx, actor.kind, 0, 0, size)
      ctx.restore()
    }
    const { x, y } = project(frame.crown, frame.holder >= 0 ? 13 : 3)
    icon(ctx, 'crown', x, y, Math.max(19, scale * 6.6))
  }
  ctx.restore()
}

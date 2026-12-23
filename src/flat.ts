import type { Point, Town } from '../shared/types'
import type { Frame } from '../shared/play'
import type { Kind } from './figures'
import { coveredRoutes } from './atlas'

type Brush = CanvasRenderingContext2D
type Project = (p: Point, h?: number) => Point
type Block = Point & { rings: Point[][], radius: number, wall: string, base: number, top: number }
const zero = { x: 0, y: 0 }
const icons: Partial<Record<Kind, HTMLImageElement>> = {}

function bounds(ring: Point[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of ring) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x)
    y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
  }
  return { x0, x1, y0, y1 }
}

function area(ring: Point[]) {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j].x * ring[i].y - ring[j].y * ring[i].x
  }
  return sum / 2
}

const elevation = (h: number) => h <= 25 ? h : 25 + 25 * (1 - Math.exp(-(h - 25) / 25))

// The same warm stone and muted mapped colours as the WebGL model.
function wallTone(colour?: number) {
  const stone = 0xeadbc4
  const channels = [16, 8, 0].map(shift => {
    const warm = (stone >> shift) & 255
    const mapped = ((colour ?? stone) >> shift) & 255
    return Math.round(mapped * .62 + warm * .38)
  })
  return 'rgb(' + channels.join(',') + ')'
}

function blocks(town: Town) {
  const result: Block[] = []
  town.buildings.forEach((ring, i) => {
    if (ring.length < 3) return
    const info = town.buildingInfo?.[i]
    const rings = [ring, ...(info?.holes || []).filter(h => h.length >= 3)]
    const height = Math.max(0, info?.height ?? 2.5)
    const base = Math.max(0, Math.min(info?.base || 0, height))
    const { x0, x1, y0, y1 } = bounds(ring)
    result.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, radius: Math.hypot(x1 - x0, y1 - y0) / 2,
      wall: wallTone(info?.colour), rings, base: elevation(base), top: elevation(height) })
  })
  return result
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
  const a = project(zero), x = project({ x: 1, y: 0 }), y = project({ x: 0, y: 1 })
  const r = town.radius
  ctx.save()
  ctx.transform(x.x - a.x, x.y - a.y, y.x - a.x, y.y - a.y, a.x, a.y)
  ctx.beginPath()
  ctx.rect(-r, -r, 2 * r, 2 * r)
  ctx.fillStyle = '#ede8d9'
  ctx.fill()
  ctx.clip()
  for (const ring of town.parks) polygon(ctx, '#aad89c', ring)
  for (const ring of town.plazas || []) polygon(ctx, '#f7f1e6', ring)
  for (const ring of town.water) polygon(ctx, '#8acee8', ring)

  // Batch by mapped width, then draw a single continuous line over the
  // playable network. No decorative road edges or guessed lane markings.
  const context = new Map<number, Path2D>(), playable = new Map<number, Path2D>()
  function add(lines: Map<number, Path2D>, u: Point, v: Point, width: number) {
    let path = lines.get(width)
    if (!path) { path = new Path2D(); lines.set(width, path) }
    path.moveTo(u.x, u.y); path.lineTo(v.x, v.y)
  }
  for (const e of town.context || []) add(context, e.a, e.b, e.width)
  for (const e of town.edges) {
    add(playable, town.nodes[e.a], town.nodes[e.b], e.width || (e.kind === 'path' ? 2.6 : 5.8))
  }
  ctx.lineCap = 'round'
  for (const paths of [context, playable]) {
    ctx.strokeStyle = paths === context ? '#f8f7f2' : '#fffdf8'
    for (const [width, path] of paths) {
      ctx.lineWidth = width
      ctx.stroke(path)
    }
  }
  ctx.strokeStyle = '#e99a37'
  for (const [width, path] of playable) {
    ctx.lineWidth = Math.min(.96, width * .28)
    ctx.stroke(path)
  }
  ctx.restore()
}

function footprint(rings: Point[][], project: Project, height: number) {
  const path = new Path2D()
  for (const ring of rings) {
    const start = project(ring[0], height)
    path.moveTo(start.x, start.y)
    for (let i = 1; i < ring.length; i++) {
      const p = project(ring[i], height)
      path.lineTo(p.x, p.y)
    }
    path.closePath()
  }
  return path
}

// A clipping boundary from the map extract is not a physical facade.
function cutEdge(u: Point, v: Point, radius: number) {
  return (Math.abs(u.x - v.x) < .05 && Math.abs(Math.abs(u.x) - radius) < .05) ||
    (Math.abs(u.y - v.y) < .05 && Math.abs(Math.abs(u.y) - radius) < .05)
}

function building(ctx: Brush, block: Block, project: Project, scale: number, vertical: number, radius: number) {
  const { base, top, rings, wall } = block
  const faces: { a: Point, b: Point, u: Point, v: Point }[] = []
  for (const [index, ring] of rings.entries()) {
    // The courtyard's outward normals point towards its empty centre,
    // opposite to the outer shell, regardless of input ring winding.
    const clockwise = (area(ring) > 0) === (index === 0)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const u = ring[j], v = ring[i]
      if (cutEdge(u, v, radius)) continue
      const a = project(u, top * vertical), b = project(v, top * vertical)
      if (Math.abs(a.x - b.x) < .03 || (a.x > b.x) !== clockwise) continue
      faces.push({ a, b, u, v })
    }
  }
  faces.sort((p, q) => p.a.y + p.b.y - q.a.y - q.b.y)
  for (const { a, b, u, v } of faces) {
    const dx = b.x - a.x, dy = b.y - a.y
    const shade = .13 - .12 * dy * Math.sign(dx) / Math.hypot(dx, dy)
    polygon(ctx, wall, [a, b, project(v, base * vertical), project(u, base * vertical)])
    ctx.fillStyle = 'rgba(55,54,65,' + shade + ')'
    ctx.fill()
  }

  const roof = footprint(rings, project, top * vertical)
  ctx.fillStyle = top > 15 ? '#a6aeba' : '#adb4be'
  ctx.fill(roof, 'evenodd')
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.min(.75, scale * .27)
  ctx.strokeStyle = '#7c8593'
  ctx.stroke(roof)
  return roof
}

// Rasterise only the visible neighbourhood plus a scrolling margin. A large
// map or a high-DPI tablet must not allocate a canvas for the entire world.
type Cache = {
  canvas: HTMLCanvasElement, anchor: Point, margin: number, zoom: number, w: number, h: number,
  props: Block[], racing: boolean
}
const layers = new WeakMap<Town, Cache>()
function landscape(ctx: Brush, town: Town, project: Project, scale: number, racing: boolean) {
  const ratio = ctx.getTransform().a || 1
  const w = ctx.canvas.width / ratio, h = ctx.canvas.height / ratio
  const anchor = project(zero)
  let layer = layers.get(town)
  if (!layer || layer.racing !== racing || layer.w !== w || layer.h !== h || Math.abs(layer.zoom - scale) > .0001 ||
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
    const vertical = racing ? .33 : 1
    const props = layer?.props || blocks(town)
    const visible = props.map(p => ({ p, at: project(p) }))
      .filter(({ p, at }) => {
        const pad = scale * (p.radius + p.top * vertical + 3)
        return at.x >= -margin - pad && at.y >= -margin - pad &&
          at.x <= w + margin + pad && at.y <= h + margin + pad
      })
      .sort((a, b) => a.at.y - b.at.y)
    const roofs = new Path2D()
    for (const { p } of visible) {
      const roof = building(ink, p, project, scale, vertical, town.radius)
      if (racing) roofs.addPath(roof)
    }
    if (racing) coveredRoutes(ink, town, project, scale, roofs)
    layer = { canvas, anchor, margin, zoom: scale, w, h, props, racing }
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

/** Draw the orthographic fallback and the same pieces used in plan mode. */
export function drawFlat(ctx: Brush, town: Town, frame: Frame | undefined, project: Project, scale: number): void {
  ctx.save()
  landscape(ctx, town, project, scale, !!frame)
  ctx.restore()
  if (frame) drawRunners(ctx, frame, project, scale)
}

export function drawRunners(ctx: Brush, frame: Frame, project: Project, scale: number): void {
  ctx.save()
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
    const ahead = project({ x: actor.x + Math.sin(actor.facing), y: actor.y + Math.cos(actor.facing) })
    if (ahead.x < x) ctx.scale(-1, 1)
    icon(ctx, actor.kind, 0, 0, size)
    ctx.restore()
  }
  const height = frame.holder >= 0 ? 13 : 3
  const at = project(frame.crown, height)
  // Some plan views intentionally ignore elevation. Keep the crown clear
  // of the runner even there, without moving its map coordinates.
  const y = at.y === project(frame.crown).y ? at.y - height * Math.max(scale, 2.4) * .8 : at.y
  icon(ctx, 'crown', at.x, y, Math.max(19, scale * 6.6))
  ctx.restore()
}

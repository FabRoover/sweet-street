import type { Point, Town } from '../shared/types'
import type { Frame } from '../shared/play'
import type { Kind } from './figures'

type Brush = CanvasRenderingContext2D
type Project = (p: Point, h?: number) => Point
type Block = Point & { rings: Point[][], radius: number, roof: string, wall: string, base: number, top: number }
type Tree = Point & { radius: number, colour: string }
const roofs = ['#de8268', '#ce7473', '#6899b4', '#7486b3', '#8379a6']
const walls = [0xffeabd, 0xffd8bc, 0xfff0cc, 0xd4eed9, 0xe2e1da]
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

// Use the same storey bands as the 3D model, with mapped paint where available.
function wallTone(stone: number, colour?: number) {
  const channels = [16, 8, 0].map(shift => {
    const warm = (stone >> shift) & 255
    const mapped = ((colour ?? stone) >> shift) & 255
    return Math.round(mapped * .25 + warm * .75)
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
    const band = height <= 6 ? 0 : height <= 12 ? 1 : height <= 18 ? 2 : height <= 25 ? 3 : 4
    result.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, radius: Math.hypot(x1 - x0, y1 - y0) / 2,
      wall: wallTone(walls[band], info?.colour), roof: roofs[band], rings, base: elevation(base), top: elevation(height) })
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

type Lanes = Map<number, Path2D>
function lanes(town: Town): Lanes {
  const paths: Lanes = new Map()
  for (const e of town.edges) {
    const u = town.nodes[e.a], v = town.nodes[e.b]
    const width = Math.min(10.2, Math.max(5.7, (e.width || 4) + 2.25))
    let path = paths.get(width)
    if (!path) { path = new Path2D(); paths.set(width, path) }
    path.moveTo(u.x, u.y); path.lineTo(v.x, v.y)
  }
  return paths
}

function groundPlane(ctx: Brush, town: Town, project: Project) {
  const a = project(zero), x = project({ x: 1, y: 0 }), y = project({ x: 0, y: 1 })
  const r = town.radius
  ctx.transform(x.x - a.x, x.y - a.y, y.x - a.x, y.y - a.y, a.x, a.y)
  ctx.beginPath()
  ctx.rect(-r, -r, 2 * r, 2 * r)
  ctx.clip()
  ctx.lineCap = 'round'
}

// Use the same widths through arcades and on streets, keeping intersections
// continuous by painting every outer edge before filling in the centres.
function paintLanes(ctx: Brush, paths: Lanes, covered: boolean) {
  for (const [padding, colour] of [[1.6, '#fff4c8'], [.85, '#df773c'], [0, '#ffc14f']] as const) {
    ctx.strokeStyle = colour
    ctx.globalAlpha = covered ? (padding ? .33 : .84) : 1
    for (const [width, path] of paths) {
      ctx.lineWidth = width + padding
      ctx.stroke(path)
    }
  }
}

function ground(ctx: Brush, town: Town, paths: Lanes, project: Project) {
  ctx.save()
  groundPlane(ctx, town, project)
  ctx.fillStyle = '#bad9ad'
  ctx.fill()
  for (const ring of town.parks) polygon(ctx, '#70d98f', ring)
  for (const ring of town.plazas || []) polygon(ctx, '#edd6ae', ring)
  for (const ring of town.water) polygon(ctx, '#5ccbdf', ring)
  paintLanes(ctx, paths, false)
  ctx.restore()
}

function throughBuildings(ctx: Brush, town: Town, paths: Lanes, project: Project, silhouettes: Path2D) {
  // A high roof can obscure a playable arcade and its entrances.
  ctx.save()
  ctx.clip(silhouettes)
  groundPlane(ctx, town, project)
  paintLanes(ctx, paths, true)
  ctx.restore()
}


// Give all outward rings the same winding, so overlapping roofs and walls
// form a union when clipping. Courtyards keep their opposite winding.
function footprint(rings: Point[][], project: Project, height: number) {
  const path = new Path2D()
  for (const [index, ring] of rings.entries()) {
    const reverse = (area(ring) > 0) !== (index === 0)
    for (let i = 0; i < ring.length; i++) {
      const p = project(ring[reverse ? ring.length - 1 - i : i], height)
      if (i) path.lineTo(p.x, p.y)
      else path.moveTo(p.x, p.y)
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

function facade(ctx: Brush, a: Point, b: Point, width: number, height: number,
    rise: number, wall: string, groundFloor: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y
  ctx.save()
  // Work in local metres along each real facade, down from its roof.
  ctx.transform(dx / width, dy / width, 0, rise, a.x, a.y)
  ctx.fillStyle = wall
  ctx.fillRect(0, 0, width, height)
  const shade = .15 - .14 * dy * Math.sign(dx) / Math.hypot(dx, dy)
  ctx.fillStyle = 'rgba(75,44,66,' + shade + ')'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#603f5966'
  ctx.fillRect(0, 0, width, Math.min(.65, height))
  ctx.fillStyle = '#fffae0'
  ctx.fillRect(0, 0, width, Math.min(.26, height))
  if (Math.abs(dx) > 3 && height * rise > 3 && width > 2 && height > 2) {
    const columns = Math.max(1, Math.floor(width / 3.15))
    const floors = Math.max(1, Math.round(height / 3.45))
    const pitch = width / columns, storey = (height - .55) / floors
    const w = Math.min(1.67, pitch * .55), h = storey * .58
    const detail = Math.abs(dx) / columns > 6 && storey * rise > 5
    for (let row = 0; row < floors; row++) for (let col = 0; col < columns; col++) {
      const x = pitch * (col + .5) - w / 2, y = .55 + (row + .16) * storey
      const door = groundFloor && row === floors - 1 && columns >= 3 && col === Math.floor(columns / 2)
      const tall = door ? height - y : h
      if (detail) {
        ctx.fillStyle = '#fff9df'
        ctx.fillRect(x - .16, y - .13, w + .32, tall + (door ? .13 : .31))
      }
      ctx.fillStyle = door ? '#3e777e' : '#5087a3'
      ctx.fillRect(x, y, w, tall)
      if (detail) {
        ctx.fillStyle = door ? '#ffd975' : '#abe4e7'
        ctx.fillRect(x + .11, y + .12, w - .22, h * .38)
        if (!door) {
          ctx.fillStyle = '#fff5dc'
          ctx.fillRect(x + .48 * w, y, .1, h)
          ctx.fillRect(x - .28, y + h, w + .56, .16)
        }
      }
    }
  }
  ctx.restore()
}

function building(ctx: Brush, block: Block, project: Project, scale: number, vertical: number,
    radius: number, silhouettes?: Path2D) {
  const { base, top, rings, wall, roof } = block
  const rise = project(zero).y - project(zero, vertical).y
  const faces: { a: Point, b: Point, width: number }[] = []
  for (const [index, ring] of rings.entries()) {
    const clockwise = (area(ring) > 0) === (index === 0)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const u = ring[j], v = ring[i]
      if (cutEdge(u, v, radius)) continue
      const a = project(u, top * vertical), b = project(v, top * vertical)
      if (Math.abs(a.x - b.x) < .03 || (a.x > b.x) !== clockwise) continue
      faces.push({ a, b, width: Math.hypot(v.x - u.x, v.y - u.y) })
    }
  }
  faces.sort((p, q) => p.a.y + p.b.y - q.a.y - q.b.y)
  for (const { a, b, width } of faces) {
    facade(ctx, a, b, width, top - base, rise, wall, base < .05)
    if (silhouettes) {
      const [left, right] = a.x < b.x ? [a, b] : [b, a]
      const h = (top - base) * rise
      silhouettes.moveTo(left.x, left.y)
      silhouettes.lineTo(right.x, right.y)
      silhouettes.lineTo(right.x, right.y + h)
      silhouettes.lineTo(left.x, left.y + h)
      silhouettes.closePath()
    }
  }

  const outline = footprint(rings, project, top * vertical)
  silhouettes?.addPath(outline)
  ctx.save()
  ctx.fillStyle = roof
  ctx.fill(outline, 'evenodd')
  ctx.clip(outline, 'evenodd')
  const center = project(block, top * vertical)
  const r = block.radius * scale
  const light = ctx.createLinearGradient(center.x - .5 * r, center.y - .65 * r, center.x + .45 * r, center.y + .75 * r)
  light.addColorStop(0, '#fff7d84b')
  light.addColorStop(.48, '#fff7d80e')
  light.addColorStop(1, '#672c532f')
  ctx.fillStyle = light
  ctx.fillRect(center.x - r, center.y - r, r * 2, r * 2)
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.min(5.2, scale * 1.1)
  ctx.strokeStyle = '#69334b4d'
  ctx.stroke(outline)
  ctx.lineWidth = Math.min(2.6, scale * .44)
  ctx.strokeStyle = '#ffefcebf'
  ctx.stroke(outline)
  ctx.restore()
}

function parkTrees(town: Town) {
  const result: Tree[] = []
  let seed = 711
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  function contains(p: Point, ring: Point[]) {
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j]
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
    }
    return inside
  }
  const palette = ['#8bd953', '#56ce74', '#4abd7d', '#abe35d', '#56cb69', '#fca1b9']
  for (const ring of town.parks) {
    const { x0, x1, y0, y1 } = bounds(ring)
    const count = Math.min(300, Math.ceil(Math.abs(area(ring)) / 135))
    for (let i = 0; i < count && result.length < 220; i++) {
      const p = { x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0) }
      if (!contains(p, ring) || result.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 6)) continue
      if (town.water.some(r => contains(p, r)) || town.plazas?.some(r => contains(p, r)) ||
        town.buildings.some(r => contains(p, r))) continue
      if (town.edges.some(e => {
        const a = town.nodes[e.a], b = town.nodes[e.b], dx = b.x - a.x, dy = b.y - a.y
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
        return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2 < 95
      })) continue
      result.push({ ...p, radius: 1.3 + 2 * rnd(), colour: palette[Math.floor(rnd() * palette.length)] })
    }
  }
  return result
}

function tree(ctx: Brush, p: Tree, at: Point, scale: number) {
  const r = p.radius * scale, x = at.x, y = at.y - 1.42 * r
  ctx.fillStyle = '#9f6647'
  ctx.fillRect(x - .21 * r, y, .42 * r, 1.5 * r)
  oval(ctx, p.colour, x, y, r, 1.1 * r)
  oval(ctx, '#27685942', x + .07 * r, y + .15 * r, .94 * r, .94 * r)
  oval(ctx, p.colour, x - .12 * r, y - .19 * r, .87 * r, .92 * r)
  oval(ctx, '#fff7', x - .36 * r, y - .57 * r, .3 * r, .2 * r)
}

// Rasterise only the visible neighbourhood plus a scrolling margin. A large
// map or a high-DPI tablet must not allocate a canvas for the entire world.
type Cache = {
  canvas: HTMLCanvasElement, anchor: Point, margin: number, zoom: number, w: number, h: number,
  props: (Block | Tree)[], paths: Lanes, racing: boolean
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
    const paths = layer?.paths || lanes(town)
    ground(ink, town, paths, project)
    const vertical = racing ? .70 : 1
    const props = layer?.props || [...blocks(town), ...parkTrees(town)]
    const visible = props.map(p => ({ p, at: project(p) }))
      .filter(({ p, at }) => {
        const pad = scale * ('top' in p ? p.radius + p.top * vertical + 5 : 10)
        return at.x >= -margin - pad && at.y >= -margin - pad &&
          at.x <= w + margin + pad && at.y <= h + margin + pad
      })
      .sort((a, b) => a.at.y - b.at.y)
    ink.save()
    const r = town.radius
    ink.clip(footprint([[{ x: -r, y: -r }, { x: r, y: -r }, { x: r, y: r }, { x: -r, y: r }]], project, 0))
    for (const { p, at } of visible) {
      if ('top' in p) {
        ink.save()
        const offset = Math.min(4, p.top * vertical * .35) * scale
        ink.translate(offset, offset * .31)
        ink.fillStyle = '#55344d30'
        ink.fill(footprint(p.rings, project, 0), 'evenodd')
        ink.restore()
      } else oval(ink, '#23654944', at.x + p.radius * scale * .35, at.y, p.radius * scale * 1.18, p.radius * scale * .63)
    }
    ink.restore()
    const silhouettes = racing ? new Path2D() : undefined
    for (const { p, at } of visible) {
      if ('top' in p) building(ink, p, project, scale, vertical, town.radius, silhouettes)
      else tree(ink, p, at, scale)
    }
    if (silhouettes) throughBuildings(ink, town, paths, project, silhouettes)
    layer = { canvas, anchor, margin, zoom: scale, w, h, props, paths, racing }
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

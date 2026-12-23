import type { Point, Town } from '../shared/types'
import { ANGLE, type Frame } from '../shared/play'
import type { Kind } from './figures'
import { coveredRoutes } from './atlas'

type Brush = CanvasRenderingContext2D
type Project = (p: Point, h?: number) => Point
type Tree = Point & { tone: number, size: number }
type Block = Point & { rings: Point[][], radius: number, tone: number, wall: string, base: number, top: number }
const zero = { x: 0, y: 0 }
const greenery = ['#5bbe49', '#37b76e', '#7dcc43', '#86cb55', '#53bd59', '#57c886', '#8cb953']
const roofs = ['#e66a52','#d98163','#e29c63','#ab6c78','#8188ac','#6597a5','#cf7378','#8884af']
const walls = ['#ffe9bf','#fff8cf','#ffdaa5','#ffefd3','#fcc9be','#c3e9de','#ffedb3']
const icons: Partial<Record<Kind, HTMLImageElement>> = {}

function contains({ x, y }: Point, ring: Point[]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j]
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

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

const elevation = (h: number) => h <= 10 ? h : 10 + 17 * (1 - Math.exp(-(h - 10) / 17))
function blocks(town: Town) {
  const result: Block[] = []
  town.buildings.forEach((ring, i) => {
    if (ring.length < 3) return
    const info = town.buildingInfo?.[i]
    const rings = [ring, ...(info?.holes || []).filter(h => h.length >= 3)]
    const size = Math.abs(area(ring))
    const height = info?.height || (size < 45 ? 5.7 : size < 160 ? 8.6 : 10.1)
    const base = Math.max(0, info?.base || 0)
    const { x0, x1, y0, y1 } = bounds(ring)
    const tone = i * 23 + Math.floor(Math.abs(ring[0].x * 7 + ring[0].y * 3))
    const wall = info?.colour == null ? walls[tone % walls.length] : '#' + (info.colour & 0xffffff).toString(16).padStart(6, '0')
    result.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, radius: Math.hypot(x1 - x0, y1 - y0) / 2,
      tone, wall, rings, base: elevation(base), top: elevation(Math.max(base + .4, height)) })
  })
  return result
}

function parkTrees(town: Town) {
  let seed = 7847 + town.nodes.length
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const trees: Tree[] = []
  const ways = [...(town.context || []), ...town.edges.map(e => ({
    a: town.nodes[e.a], b: town.nodes[e.b], width: e.width || (e.kind === 'path' ? 2.6 : 5.8)
  }))]
  function nearRoad(p: Point) {
    return ways.some(({ a, b, width }) => {
      const dx = b.x - a.x, dy = b.y - a.y
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
      return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) < width / 2 + 5.5
    })
  }
  for (const ring of town.parks) {
    const { x0, x1, y0, y1 } = bounds(ring)
    const n = Math.min(450, Math.ceil(Math.abs(area(ring)) / 160))
    for (let i = 0; i < n && trees.length < 280; i++) {
      const p = { x: x0 + (x1 - x0) * random(), y: y0 + (y1 - y0) * random() }
      if (!contains(p, ring) || nearRoad(p) || trees.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 8)) continue
      if (town.water.some(r => contains(p, r)) || town.plazas?.some(r => contains(p, r)) ||
          town.buildings.some(r => contains(p, r))) continue
      trees.push({ ...p, tone: Math.floor(random() * greenery.length), size: .68 + random() * .34 })
    }
  }
  return trees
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
    [-16, '#efae78'], [-10, '#47986f'], [-7, '#68c573'], [0, town.buildings.length ? '#f0e3c7' : '#b9e3ad']] as const) {
    const p = project(zero, height)
    ctx.save()
    ctx.transform(x.x - a.x, x.y - a.y, y.x - a.x, y.y - a.y, p.x, p.y)
    ctx.fillStyle = ink
    ctx.fill(island)
    if (height !== 0) ctx.restore()
  }
  ctx.clip(island)
  for (const ring of town.parks) polygon(ctx, '#7fd68c', ring)
  for (const ring of town.plazas || []) polygon(ctx, '#dccfb8', ring)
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
  // Batch equal-width segments. Stroke all pavements before the carriageways
  // to leave their intersections open and keep real changes in width.
  const groups = [new Map<number, Path2D>(), new Map<number, Path2D>(), new Map<number, Path2D>()]
  function add(rank: number, u: Point, v: Point, width: number) {
    const lines = groups[rank]
    let path = lines.get(width)
    if (!path) { path = new Path2D(); lines.set(width, path) }
    path.moveTo(u.x, u.y); path.lineTo(v.x, v.y)
  }
  for (const e of town.context || []) add(0, e.a, e.b, Math.max(1, e.width))
  for (const e of town.edges) {
    const path = e.kind === 'path'
    const width = path ? Math.max(1.6, e.width || 2.6) : Math.max(2.4, e.width || 5.8)
    add(path ? 1 : 2, town.nodes[e.a], town.nodes[e.b], width)
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [rank, batch] of groups.entries()) {
    const pad = rank === 1 ? .9 : 2.1
    for (const [width, path] of batch) {
      ctx.strokeStyle = rank === 0 ? '#d6dace' : '#fff3d3'
      ctx.lineWidth = width + pad
      ctx.stroke(path)
    }
    if (rank === 0) for (const [width, path] of batch) {
      ctx.strokeStyle = '#a2adba'
      ctx.lineWidth = width
      ctx.stroke(path)
    }
  }
  for (const pad of [.55, 0]) for (const rank of [1, 2]) {
    for (const [width, path] of groups[rank]) {
      ctx.strokeStyle = pad ? '#d38a65' : rank === 1 ? '#ffc285' : '#eb976f'
      ctx.lineWidth = width + pad
      ctx.stroke(path)
    }
  }
  ctx.strokeStyle = '#fff6dc'
  ctx.lineWidth = .58
  ctx.setLineDash([.05, 3.65])
  for (const path of groups[1].values()) ctx.stroke(path)
  ctx.lineWidth = .33
  ctx.setLineDash([2.7, 4.2])
  for (const [width, path] of groups[2]) if (width >= 4.5) ctx.stroke(path)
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

// Use each real facade as a little local coordinate plane. The horizontal
// axis follows the mapped edge, the vertical axis runs down from the eaves.
function building(ctx: Brush, block: Block, project: Project, scale: number, vertical: number) {
  const { base, top, rings, tone, wall } = block
  const height = (top - base) * vertical
  const rise = project(zero).y - project(zero, 1).y
  const faces: { a: Point, b: Point, length: number }[] = []
  let longest = 0, angle = 0
  for (const [index, ring] of rings.entries()) {
    // Ring winding varies across data providers. The courtyard's outward
    // normals point towards its empty centre, opposite to the outer shell.
    const clockwise = (area(ring) > 0) === (index === 0)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const u = ring[j], v = ring[i]
      const a = project(u, top * vertical), b = project(v, top * vertical)
      const length = Math.hypot(u.x - v.x, u.y - v.y)
      if (!index && length > longest) {
        longest = length
        angle = Math.atan2(b.y - a.y, b.x - a.x)
      }
      if (Math.abs(a.x - b.x) < .03 || (a.x > b.x) !== clockwise) continue
      faces.push({ a, b, length })
    }
  }
  faces.sort((p, q) => p.a.y + p.b.y - q.a.y - q.b.y)
  for (const { a, b, length } of faces) {
    const dx = b.x - a.x, dy = b.y - a.y
    ctx.save()
    ctx.transform(dx / length, dy / length, 0, rise, a.x, a.y)
    ctx.fillStyle = wall
    ctx.fillRect(0, 0, length, height)
    ctx.fillStyle = dx * dy < 0 ? '#52305042' : '#c25e3210'
    ctx.fillRect(0, 0, length, height)
    ctx.fillStyle = '#5b354447'
    ctx.fillRect(0, 0, length, Math.min(.53, height))
    ctx.fillStyle = '#fff1cc'
    ctx.fillRect(0, 0, length, Math.min(.23, height))
    if (Math.abs(dx) > 3 && height * rise > 3 && length > 2.1 && height > 1.6) {
      const columns = Math.max(1, Math.floor(length / 3.25))
      const rows = Math.max(1, Math.floor(height / 3.1))
      const bay = length / columns, level = (height - .45) / rows
      const w = Math.min(1.65, bay * .54), h = level * .57
      const detail = Math.abs(dx) / columns >= 7 && level * rise > 6
      for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
        const x = (i + .5) * bay - w / 2, y = .45 + (j + .22) * level
        const door = base < .1 && j === rows - 1 && columns >= 3 && i === tone % columns
        if (detail) {
          ctx.fillStyle = '#fff3da'
          ctx.fillRect(x - .16, y - .13, w + .32, h + .32)
        }
        ctx.fillStyle = door ? '#854b4b' : dx * dy < 0 ? '#497087' : '#538e9e'
        ctx.fillRect(x, y, w, door ? height - y : h)
        if (detail) {
          ctx.fillStyle = door ? '#ffc970' : '#b8eaed'
          ctx.fillRect(x + .12, y + .14, w - .24, h * .3)
          ctx.fillStyle = '#ffecc8'
          if (!door) ctx.fillRect(x + w * .48, y, .105, h)
          ctx.fillRect(x - .24, y + h, w + .48, .13)
        }
      }
    }
    ctx.restore()
  }

  const roof = footprint(rings, project, top * vertical)
  ctx.save()
  ctx.fillStyle = roofs[tone % roofs.length]
  ctx.fill(roof, 'evenodd')
  ctx.clip(roof, 'evenodd')
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#74374a52'
  ctx.lineWidth = scale * 1.5
  ctx.stroke(roof)
  ctx.strokeStyle = '#fff1ca'
  ctx.lineWidth = Math.max(.62, scale * .64)
  ctx.stroke(roof)
  // Tile seams and skylights are decorative and stay inside the roof outline.
  if (scale >= 2 && longest > 4) {
    const center = project(block, top * vertical)
    ctx.translate(center.x, center.y)
    ctx.rotate(angle)
    ctx.scale(scale, scale)
    const r = block.radius
    ctx.fillStyle = '#7b374525'
    for (let y = -r; y < r; y += 1.8) ctx.fillRect(-r, y, 2 * r, .105)
    if (longest > 10 && tone % 3 === 1) {
      ctx.fillStyle = '#f8dfb1'
      ctx.fillRect(-2, -1.19, 4, 2.38)
      ctx.fillStyle = '#648496'
      for (const x of [-1.8, .1]) ctx.fillRect(x, -.96, 1.7, 1.9)
    }
  }
  ctx.restore()
}

function tree(ctx: Brush, p: Tree, { x, y }: Point, scale: number) {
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
type Cache = {
  canvas: HTMLCanvasElement, anchor: Point, margin: number, zoom: number, w: number, h: number,
  props: (Block | Tree)[], racing: boolean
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
    const props = layer?.props || [...blocks(town), ...parkTrees(town)]
    const visible = props.map(p => ({ p, at: project(p) }))
      .filter(({ p, at }) => {
        const pad = scale * ('rings' in p ? p.radius + p.top * vertical + 3 : 10)
        return at.x >= -margin - pad && at.y >= -margin - pad &&
          at.x <= w + margin + pad && at.y <= h + margin + pad
      })
      .sort((a, b) => a.at.y - b.at.y)
    for (const { p, at } of visible) {
      if ('rings' in p) {
        ink.save()
        const length = scale * Math.min(4, p.top * vertical * .37)
        ink.translate(length, length * .23)
        ink.fillStyle = '#52334435'
        ink.fill(footprint(p.rings, project, 0), 'evenodd')
        ink.restore()
      } else {
        const r = scale * 3.86 * p.size
        oval(ink, '#20635044', at.x + .23 * r, at.y, r, r * .57)
      }
    }
    const roofs=new Path2D()
    for (const { p, at } of visible) {
      if ('rings' in p) {
        building(ink, p, project, scale, vertical)
        if(racing)roofs.addPath(footprint(p.rings,project,p.top*vertical))
      } else tree(ink, p, at, scale)
    }
    if(racing)coveredRoutes(ink,town,project,scale,roofs)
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

/** Canvas 2D mode uses the same projection, positions and elevations as the 3D view. */
export function drawFlat(ctx: Brush, town: Town, frame: Frame | undefined, project: Project, scale: number): void {
  ctx.save()
  landscape(ctx, town, project, scale, !!frame)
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

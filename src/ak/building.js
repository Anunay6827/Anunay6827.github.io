import * as THREE from 'three'
import { toon, nextId } from './toon.js'

/*
  The AK building, measured off portf_3d.png.
  Axes: +X runs down the letters (towards the lower right of the artwork),
  +Z towards the lower left, Y up, floor at 0. Every screen faces +X, so the
  camera only ever has to look back along -X to read one.
*/

const C = {
  plaster: '#fffdf8', ink: '#2b2230', plum: '#5d4655', plumLight: '#78606f',
  orange: '#e8441f', amber: '#f2982c', blue: '#3f97cf', deep: '#4658dc',
  mint: '#d5e6dd', sage: '#7f9c7e', forest: '#4a6b52', cream: '#fbf6d6',
  steel: '#c9d2e4', navy: '#37324a', fur: '#a3a1a3', furDark: '#5f5a60',
}

/* ---------- geometry helpers ---------- */

function rrect(w, h, r, cx = 0, cy = 0) {
  const radii = Array.isArray(r) ? r : [r, r, r, r] // [x-y-, x+y-, x+y+, x-y+]
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2
  const s = new THREE.Shape()
  const [a, b, c, d] = radii.map((v) => Math.max(v, 0.0001))
  s.moveTo(x0 + a, y0)
  s.lineTo(x1 - b, y0); s.absarc(x1 - b, y0 + b, b, -Math.PI / 2, 0)
  s.lineTo(x1, y1 - c); s.absarc(x1 - c, y1 - c, c, 0, Math.PI / 2)
  s.lineTo(x0 + d, y1); s.absarc(x0 + d, y1 - d, d, Math.PI / 2, Math.PI)
  s.lineTo(x0, y0 + a); s.absarc(x0 + a, y0 + a, a, Math.PI, Math.PI * 1.5)
  return s
}

/** Polygon with per-corner rounding: points are [x, y, radius]. */
function poly(points) {
  const s = new THREE.Shape()
  const n = points.length
  points.forEach(([x, y, r = 0], i) => {
    const [px, py] = points[(i + n - 1) % n]
    const [qx, qy] = points[(i + 1) % n]
    const lp = Math.hypot(px - x, py - y), lq = Math.hypot(qx - x, qy - y)
    const k = Math.min(r, lp / 2, lq / 2)
    const ax = x + ((px - x) / lp) * k, ay = y + ((py - y) / lp) * k
    const bx = x + ((qx - x) / lq) * k, by = y + ((qy - y) / lq) * k
    if (i === 0) s.moveTo(ax, ay); else s.lineTo(ax, ay)
    if (k > 0) s.quadraticCurveTo(x, y, bx, by)
  })
  s.closePath()
  return s
}

const extrude = (shape, depth, bevel = 0) => new THREE.ExtrudeGeometry(shape, {
  depth: depth - bevel * 2, curveSegments: 10,
  bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2,
}).translate(0, 0, bevel)

/** Shape drawn in plan (x, z), standing from y0 to y1. */
const slab = (shape, y0, y1) => extrude(shape, y1 - y0).rotateX(Math.PI / 2).translate(0, y1, 0)
/** Shape drawn as seen from +X (right, up), growing towards +X. */
const face = (shape, depth, bevel) => extrude(shape, depth, bevel).rotateY(Math.PI / 2)

/** Flat blue-glass look from the artwork: diagonal bands of light. */
function glass(base, band, w, h) {
  const c = document.createElement('canvas')
  c.width = 512; c.height = Math.round((512 * h) / w)
  const g = c.getContext('2d')
  g.fillStyle = base; g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = band
  const H = c.height
  for (const [x, t] of [[40, 150], [250, 60]]) {
    g.beginPath(); g.moveTo(x + H * 0.55, 0); g.lineTo(x + H * 0.55 + t, 0); g.lineTo(x + t, H); g.lineTo(x, H); g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 4
  return t
}

export function buildAK() {
  const root = new THREE.Group()
  const anim = {}
  const screens = {}
  const mats = new Map()
  // Same colour + same id share one material; id defaults to unique per part.
  const paint = (color, kind = 1, id) => {
    if (id === undefined) return toon(color, { kind })
    const key = `${color}|${kind}|${id}`
    if (!mats.has(key)) mats.set(key, toon(color, { kind, id }))
    return mats.get(key)
  }
  const add = (geo, color, { at, rot, parent = root, kind = 1, id, scale, shadow = true } = {}) => {
    const m = new THREE.Mesh(geo, color.isMaterial ? color : paint(color, kind, id))
    if (at) m.position.set(...at)
    if (rot) m.rotation.set(...rot)
    if (scale) m.scale.set(...scale)
    m.castShadow = shadow; m.receiveShadow = true
    parent.add(m)
    return m
  }
  const group = (at, rot, parent = root) => {
    const g = new THREE.Group()
    g.position.set(...at)
    if (rot) g.rotation.set(...rot)
    parent.add(g)
    return g
  }
  const box = (w, h, d, r = 0.05) => slab(rrect(w, d, r), 0, h) // x, y, z; sits on y = 0
  const cyl = (r, h, r2 = r, seg = 28) => new THREE.CylinderGeometry(r2, r, h, seg).translate(0, h / 2, 0)
  const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, r, 16)
  const white = { kind: 0 }

  /** A readable surface. `size` is [width, height] in world units. */
  const screen = (name, size, base, band, opts, r = 0.05) => {
    const geo = new THREE.ShapeGeometry(rrect(size[0], size[1], r), 8)
    const uv = geo.attributes.uv, p = geo.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / size[0] + 0.5, p.getY(i) / size[1] + 0.5)
    const mesh = add(geo.rotateY(Math.PI / 2), toon('#ffffff', { kind: 2, map: glass(base, band, ...size) }), { ...opts, shadow: false })
    screens[name] = { mesh, size }
    return mesh
  }

  /* ---------- letters: base + roof ---------- */
  const FLOOR = 0, CEIL = 6.1, TOP = 7.7, GROUND = -1.6

  const aBase = rrect(9.94, 3.94, [1.15, 1.0, 1.0, 1.15], 0.07, 2.25)
  add(slab(aBase, GROUND, FLOOR), C.plaster, white)

  // The A's roof, with its counter (closed slot) and its legs (open slot).
  const aRoof = poly([
    [-4.9, 0.28, 1.2], [5.04, 0.28, 1.05], [5.04, 2.07, 0.04], [2.06, 2.07, 0.22],
    [2.06, 2.53, 0.22], [5.04, 2.53, 0.04], [5.04, 4.22, 1.05], [-4.9, 4.22, 1.2],
  ])
  aRoof.holes.push(rrect(3.2, 0.5, 0.2, -1.38, 2.28))
  add(slab(aRoof, CEIL, TOP), C.plaster, white)

  const kShape = () => poly([
    [-4.86, -0.28, 0.14], [4.85, -0.28, 0.2], [4.85, -1.84, 0.12], [0.35, -1.86],
    [4.85, -2.57, 0.12], [4.85, -4.17, 0.16], [0, -3.42, 0.1], [-4.86, -4.22, 0.16],
    [-4.86, -2.66, 0.14], [-0.34, -1.86], [-4.86, -1.84, 0.14],
  ])
  add(slab(kShape(), GROUND, FLOOR), C.plaster, white)
  add(slab(kShape(), CEIL, TOP), C.plaster, white)

  const ground = add(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), '#4c2331', { at: [0, GROUND, 0], kind: 3, shadow: false })
  ground.renderOrder = 2
  Object.assign(ground.material, { transparent: true, premultipliedAlpha: true, depthWrite: false })

  /* ---------- structure ---------- */
  add(box(7.4, 2.7, 0.16), C.plaster, { ...white, at: [-0.9, 0, 0.44] })             // low back wall of the A
  add(box(0.3, CEIL, 0.16, 0.03), C.plaster, { ...white, at: [2.7, 0, 0.38] })
  for (const x of [-1.7, -0.5]) add(cyl(0.2, CEIL - 1.78), C.plum, { at: [x, 1.78, 0.72] })
  add(box(8.6, CEIL, 0.16, 0.02), C.plaster, { ...white, at: [0.2, 0, -2.36] })       // spine of the K
  add(box(0.3, CEIL, 0.34, 0.03), C.plaster, { ...white, at: [4.6, 0, -2.4] })

  /* ---------- desk ---------- */
  const DESK = 1.78
  add(slab(poly([
    [-4.4, 0.56, 0.35], [2.5, 0.56, 0.2], [2.5, 1.85, 0.2], [-0.35, 1.85, 0.9],
    [-0.35, 3.98, 0.75], [-4.4, 3.98, 0.7],
  ]), DESK - 0.28, DESK), C.plaster, white)
  for (const [x, z] of [[-3.95, 3.6], [-0.85, 3.5], [2.1, 1.55], [-3.95, 0.95]]) add(cyl(0.16, DESK - 0.28), C.mint, { at: [x, 0, z] })
  add(box(1.3, 0.62, 0.9), C.plum, { at: [-3.05, 0, 3.1] })
  add(box(1.3, 0.42, 0.9), C.orange, { at: [-3.1, 0.62, 3.1] })
  // Magazine file with folders
  const file = group([-1.75, 0, 3.15])
  add(extrude(poly([[-0.45, 0], [0.45, 0], [0.45, 0.62], [-0.45, 1.3]]), 0.08), C.cream, { at: [0, 0, 0.36], parent: file })
  add(box(0.9, 0.62, 0.72, 0.02), C.cream, { parent: file })
  add(box(0.7, 1.12, 0.2, 0.02), C.blue, { at: [-0.05, 0, 0.12], parent: file })
  add(box(0.6, 1.2, 0.16, 0.02), C.orange, { at: [-0.1, 0, -0.16], parent: file })
  add(extrude(poly([[-0.18, 0], [0.18, 0], [-0.18, 0.3]]), 0.02), C.ink, { at: [-0.08, 0.42, 0.44], parent: file })
  // Mat
  add(slab(rrect(3.1, 1.9, 0.45, 0.9, 2.95), 0, 0.09), C.sage)
  add(slab(rrect(2.3, 1.2, 0.18, 0.9, 2.95), 0.09, 0.11), C.forest)

  /* ---------- monitor: About ---------- */
  const mon = group([-3.72, DESK, 2.3])
  add(box(0.95, 0.12, 1.5, 0.3), C.plaster, { ...white, at: [0.1, 0, 0], parent: mon })
  add(box(0.2, 0.8, 0.9, 0.05), C.plaster, { ...white, at: [-0.12, 0.1, 0], parent: mon })
  add(face(rrect(3.36, 2.78, 0.2), 0.2, 0.03), C.plaster, { ...white, at: [0, 1.95, 0], parent: mon })
  screen('about', [3.06, 2.08], '#3f51d8', '#5b70f0', { at: [0.205, 2.16, 0], parent: mon }, 0.06)
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 24).rotateZ(Math.PI / 2), C.plaster, { ...white, at: [0.21, 0.83, 0], parent: mon })

  /* ---------- pen tablet: Skills ---------- */
  // Leans back 52 degrees from upright so the camera reads it from above.
  const tab = group([-1.55, DESK + 0.62, 2.72], [0, 0, 0.9])
  add(face(rrect(2.05, 1.5, 0.2), 0.14, 0.03), C.plum, { parent: tab })
  screen('skills', [1.7, 1.13], '#6d5666', '#7d6677', { at: [0.145, 0, 0], parent: tab }, 0.07)
  add(box(0.5, 0.5, 0.7, 0.05), C.navy, { at: [-1.95, DESK, 2.72] })
  // Pen in its stand
  add(cyl(0.26, 0.1), C.navy, { at: [-2.75, DESK, 3.62] })
  add(cyl(0.12, 0.12, 0.08), C.navy, { at: [-2.75, DESK + 0.1, 3.62] })
  add(cyl(0.05, 1.0, 0.085, 16), C.ink, { at: [-2.75, DESK + 0.18, 3.62] })
  // Notes, books, letter, frame
  for (let i = 0; i < 4; i++) add(box(0.42, 0.13, 0.42, 0.03), C.blue, { at: [-1.6 + (i % 2) * 0.03, DESK + i * 0.15, 3.68], rot: [0, i * 0.12, 0] })
  for (let i = 0; i < 4; i++) add(box(0.9, 0.09, 0.8, 0.03), C.steel, { at: [-2.55, DESK + i * 0.11, 1.6], rot: [0, i * 0.05, 0] })
  add(box(1.15, 0.14, 0.86, 0.03), C.amber, { at: [0.62, DESK, 1.16] })
  add(box(1.15, 0.2, 0.86, 0.03), C.deep, { at: [0.58, DESK + 0.14, 1.16], rot: [0, 0.1, 0] })
  const letter = poly([[-0.4, 0], [-0.2, 0], [-0.13, 0.22], [0.13, 0.22], [0.2, 0], [0.4, 0], [0.1, 0.84], [-0.1, 0.84]])
  letter.holes.push(new THREE.Path([[-0.07, 0.38], [0, 0.62], [0.07, 0.38]].map((p) => new THREE.Vector2(...p))))
  add(extrude(letter, 0.2).rotateY(0.6), C.orange, { at: [0.5, DESK + 0.34, 1.1] })
  const frame = group([1.6, DESK, 1.4], [0, 0, 0.18])
  add(face(rrect(0.56, 0.66, 0.03, 0, 0.33), 0.07), C.steel, { parent: frame })
  add(face(rrect(0.3, 0.4, 0.02, 0, 0.33), 0.02), C.blue, { at: [0.07, 0, 0], parent: frame })

  /* ---------- ceiling lamp ---------- */
  const lamp = group([-4.05, CEIL, 4.0])
  add(new THREE.SphereGeometry(0.24, 24, 16), C.plaster, { ...white, parent: lamp })
  add(tube([[0, 0, 0], [-0.1, -0.5, 0.3], [-0.2, -0.95, 0.6]], 0.05), C.plaster, { ...white, parent: lamp })
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 24).rotateX(Math.PI / 2), C.plaster, { ...white, at: [-0.2, -0.95, 0.6], parent: lamp })
  const head = group([-0.05, -1.25, 0.72], [0.35, 0, 0.5], lamp)
  add(new THREE.CylinderGeometry(0.17, 0.34, 0.72, 28), C.plaster, { ...white, parent: head, at: [0, -0.15, 0] })
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 24), '#ffc23d', { kind: 2, parent: head, at: [0, -0.51, 0] })

  /* ---------- cabinet, coffee machine ---------- */
  const CAB = 1.5
  const cabX = 3.42, cabZ = 2.88
  for (let i = 0; i < 3; i++) add(slab(rrect(2.5, 1.96, [0.2, 0.2, 0.62, 0.5], cabX, cabZ), i * 0.44, i * 0.44 + 0.44), C.plaster, white)
  add(slab(rrect(2.62, 2.08, [0.22, 0.22, 0.68, 0.55], cabX, cabZ), 1.32, CAB), C.plaster, white)
  for (let i = 0; i < 3; i++) add(face(rrect(0.34, 0.1, 0.03), 0.03), C.plum, { at: [4.66, 0.24 + i * 0.44, 2.85] })

  const cof = group([3.0, CAB, 2.95])
  add(box(1.05, 0.2, 1.3, 0.12), C.amber, { parent: cof })
  add(box(1.03, 1.08, 0.5, 0.1), C.amber, { at: [0, 0.19, -0.39], parent: cof })
  add(box(1.05, 0.72, 1.3, 0.12), C.amber, { at: [0, 1.25, 0], parent: cof })
  add(box(0.66, 0.02, 0.7, 0.06), C.deep, { at: [0, 1.97, 0], parent: cof })
  add(extrude(rrect(0.8, 0.5, 0.06), 0.03), C.steel, { at: [0, 1.62, 0.65], parent: cof })
  add(extrude(rrect(0.3, 0.16, 0.03), 0.02), C.orange, { at: [0, 1.75, 0.68], parent: cof })
  for (const x of [-0.16, 0.16]) add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 20).rotateX(Math.PI / 2), C.blue, { at: [x, 1.52, 0.69], parent: cof })
  add(cyl(0.12, 0.22, 0.17), C.steel, { at: [0, 1.05, 0.25], parent: cof })
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 16).rotateX(Math.PI / 2), C.ink, { at: [-0.1, 1.08, 0.62], parent: cof })
  add(box(0.8, 0.03, 0.7, 0.04), C.steel, { at: [0, 0.2, 0.22], parent: cof })
  add(cyl(0.14, 0.4, 0.19), '#fffaf0', { at: [0, 0.23, 0.26], parent: cof })
  add(cyl(0.162, 0.17, 0.182), C.forest, { at: [0, 0.32, 0.26], parent: cof })
  add(new THREE.TorusGeometry(0.14, 0.05, 10, 24).rotateY(Math.PI / 2), C.steel, { at: [0.54, 1.35, -0.2], parent: cof })
  anim.stream = add(cyl(0.03, 0.5, 0.03, 12), '#5a2f1d', { at: [0, 0.6, 0.26], parent: cof, shadow: false })
  anim.stream.visible = false
  const steamId = nextId()
  anim.steam = [0, 1, 2, 3].map(() => {
    const puff = add(new THREE.SphereGeometry(1, 16, 12), '#ffffff', { kind: 2, id: steamId, parent: cof, shadow: false })
    puff.visible = false
    return puff
  })

  /* ---------- printer: Experience ---------- */
  const pr = group([3.72, 0, 1.18])
  add(box(1.5, 3.0, 1.36, 0.06), C.plum, { parent: pr })
  add(extrude(poly([[-0.82, 3.0, 0.04], [0.84, 3.0, 0.08], [0.84, 3.28, 0.08], [-0.5, 3.95, 0.12], [-0.82, 3.95, 0.12]]), 1.46), C.plum, { at: [0, 0, -0.73], parent: pr })
  const lid = group([0.2, 3.615, 0], [0, 0, -0.4636], pr)
  add(box(0.95, 0.05, 0.95, 0.1), C.orange, { parent: lid })
  add(box(0.18, 0.09, 1.24, 0.03), C.ink, { at: [0.8, 2.72, 0], parent: pr })
  // The page leans out of the slot; it feeds out as you scroll towards it.
  const feed = group([0.86, 2.74, 0], [0, 0, 0.2], pr)
  add(face(rrect(1.0, 1.28, 0.02), 0.012), C.steel, { at: [-0.05, -0.6, -0.08], rot: [-0.07, 0, 0], parent: feed })
  anim.page = group([0, 0, 0], null, feed)
  screen('experience', [1.12, 1.44], '#fffdf6', '#f6f0e4', { parent: anim.page, at: [0.02, -0.72, 0] }, 0.02)

  /* ---------- the cat ---------- */
  const cat = group([4.06, CAB, 3.3], [0, -0.62, 0])
  cat.scale.setScalar(1.3)
  const fur = nextId(), dark = nextId(), hat = nextId(), muzzle = nextId()
  const ball = (r, color, at, scale, id, parent = cat) => add(new THREE.SphereGeometry(r, 28, 20), color, { at, scale, id, parent })
  anim.catBody = ball(0.32, C.fur, [-0.05, 0.24, -0.42], [0.95, 0.75, 1.45], fur)
  for (const z of [-0.3, -0.5]) add(new THREE.TorusGeometry(0.27, 0.035, 8, 24, Math.PI), C.furDark, { at: [-0.05, 0.22, z], id: dark, parent: cat })
  const cHead = group([0.16, 0.28, 0.12], [0, 0, -0.12], cat)
  ball(0.3, C.fur, [0, 0, 0], [0.95, 0.88, 1.1], fur, cHead)
  ball(0.17, '#ffffff', [0.18, -0.08, 0], [0.8, 0.72, 1.15], muzzle, cHead)
  anim.hat = group([0, 0, 0], null, cHead)
  add(new THREE.SphereGeometry(0.325, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.47), C.blue, { scale: [1, 0.95, 1.1], at: [-0.02, 0.05, 0], id: hat, parent: anim.hat })
  for (const s of [-1, 1]) {
    add(new THREE.ConeGeometry(0.11, 0.2, 4), C.blue, { at: [0, 0.35, 0.2 * s], rot: [0.35 * s, 0.78, 0], id: hat, parent: anim.hat })
    add(new THREE.SphereGeometry(0.055, 16, 12), '#ffd84a', { kind: 2, at: [0.255, 0.18, 0.12 * s], scale: [0.5, 1, 1], parent: anim.hat })
    add(new THREE.SphereGeometry(0.03, 12, 10), C.ink, { kind: 2, at: [0.28, 0.18, 0.12 * s], scale: [0.5, 1.4, 0.7], parent: anim.hat })
    add(new THREE.ConeGeometry(0.075, 0.13, 4), C.fur, { at: [0, 0.29, 0.17 * s], rot: [0.35 * s, 0.78, 0], id: fur, parent: cHead })
    // Closed, happy eyes
    add(new THREE.TorusGeometry(0.045, 0.012, 6, 14, Math.PI).rotateY(Math.PI / 2), C.ink, { kind: 2, at: [0.285, 0.0, 0.12 * s], parent: cHead })
    add(new THREE.CapsuleGeometry(0.08, 0.3, 6, 14), '#ffffff', { at: [0.45, -0.08, 0.1 + 0.24 * s], rot: [0, 0, 0.06], id: muzzle, parent: cat })
  }
  ball(0.03, '#e88a94', [0.32, -0.04, 0], [0.7, 0.8, 1.2], undefined, cHead)
  anim.tail = group([-0.1, 0.2, -0.85], null, cat)
  add(tube([[0, 0, 0.1], [-0.05, 0, -0.12], [-0.12, 0.14, -0.26], [-0.18, 0.34, -0.2], [-0.2, 0.4, -0.04]], 0.065), C.fur, { id: fur, parent: anim.tail })
  add(new THREE.SphereGeometry(0.066, 16, 12), C.fur, { id: fur, at: [-0.2, 0.4, -0.04], parent: anim.tail })
  anim.catHead = cHead

  /* ---------- arcade cabinet: Projects ---------- */
  const arc = group([3.05, 0, -1.06])
  const W = 1.5
  add(extrude(poly([
    [0, 0, 0.05], [1.74, 0, 0.08], [1.74, 0.72, 0.12], [0.86, 1.12, 0.14], [0.66, 2.42, 0.14],
    [1.62, 2.42, 0.12], [1.62, 3.02, 0.14], [0, 3.02, 0.12],
  ]), W, 0.03), C.blue, { at: [0, 0, -W / 2], parent: arc })
  const bez = group([0.79, 1.78, 0], [0, 0, 0.153], arc)
  add(face(rrect(1.36, 1.14, 0.12), 0.08), C.navy, { at: [-0.05, 0, 0], parent: bez })
  screen('projects', [1.16, 0.92], '#4fc495', '#74dcb0', { at: [0.035, 0, 0], parent: bez }, 0.07)
  // Control deck (slopes down towards the player)
  const deck = group([1.3, 0.92, 0], [0, 0, -0.4266], arc)
  add(cyl(0.21, 0.05), C.navy, { at: [0, 0, 0.36], parent: deck })
  anim.stick = group([0, 0.04, 0.36], null, deck)
  add(cyl(0.05, 0.28, 0.04, 14), C.steel, { parent: anim.stick })
  add(new THREE.SphereGeometry(0.11, 22, 16), C.orange, { at: [0, 0.34, 0], parent: anim.stick })
  anim.buttons = [['#fffdf8', -0.12, -0.1], ['#d9c7dc', -0.12, -0.36], ['#5ec04a', 0.14, -0.2], [C.orange, 0.14, -0.46]]
    .map(([c, x, z]) => add(cyl(0.095, 0.08), c, { at: [x, 0, z], parent: deck }))
  add(face(rrect(0.95, 0.08, 0.04), 0.012), C.navy, { at: [1.735, 0.34, 0], parent: arc })
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16).rotateX(Math.PI / 2), C.navy, { at: [0.2 + (i % 2) * 0.2, 1.5 + Math.floor(i / 2) * 0.32 + (i % 2) * 0.1, W / 2], parent: arc })

  // Cables to the wall sockets on the K's base
  for (const [x, c, dx] of [[3.5, C.orange, -0.35], [4.15, C.amber, 0.15]]) {
    add(extrude(rrect(0.26, 0.26, 0.03), 0.05), C.navy, { at: [x, 0.3, -0.32] })
    add(extrude(rrect(0.4, 0.36, 0.03), 0.05), C.steel, { at: [x + dx, -0.75, -0.28] })
    add(tube([[x, 0.3, -0.24], [x, 0.3, 0.0], [x + dx * 0.4, -0.2, 0.1], [x + dx, -0.7, 0.02], [x + dx, -0.75, -0.24]], 0.055), c)
  }

  /* ---------- turntable + headphones ---------- */
  const tt = group([3.86, 3.02, -1.06])
  add(box(1.6, 0.86, 1.46, 0.14), C.orange, { parent: tt })
  add(face(rrect(0.9, 0.14, 0.07), 0.012), '#7c2214', { at: [0.8, 0.42, 0], parent: tt })
  anim.record = group([-0.08, 0.86, 0.06], null, tt)
  add(cyl(0.6, 0.07, 0.6, 48), C.navy, { parent: anim.record })
  anim.label = add(cyl(0.25, 0.02, 0.25, 32), '#f8e6dc', { at: [0, 0.07, 0], parent: anim.record })
  add(box(0.1, 0.02, 0.05, 0.01), C.orange, { at: [0.14, 0.09, 0], parent: anim.record })
  add(cyl(0.035, 0.08), C.orange, { at: [0, 0.09, 0], parent: anim.record })
  add(cyl(0.11, 0.1), C.plaster, { ...white, at: [0.58, 0.86, -0.54], parent: tt })

  // Tonearm: pivots at the back corner, swings in over the record to play
  anim.arm = group([-0.63, 0.86, -0.57], null, tt)
  add(cyl(0.1, 0.14, 0.08), C.steel, { parent: anim.arm })
  add(box(0.72, 0.035, 0.045, 0.01), C.steel, { at: [0.36, 0.15, 0], parent: anim.arm })
  add(box(0.13, 0.07, 0.09, 0.02), C.ink, { at: [0.74, 0.11, 0], parent: anim.arm })

  add(box(2.3, 3.0, 1.3, 0.05), C.plaster, { ...white, at: [1.55, 0, -1.08] })
  const hp = group([2.1, 3.0, -1.05], [0, 0.35, 0])
  add(new THREE.TorusGeometry(0.56, 0.08, 12, 36, Math.PI).rotateY(Math.PI / 2), C.plaster, { ...white, at: [0, 0.6, 0], parent: hp })
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.27, 0.13, 14, 30), C.navy, { at: [0, 0.45, 0.54 * s], parent: hp })

  /* ---------- laptop on its shelf: Contact ---------- */
  const SH = 3.2
  add(box(1.75, 0.3, 1.5, 0.05), C.plaster, { ...white, at: [3.95, SH - 0.3, -3.36] })
  const lap = group([4.05, SH, -3.36])
  add(box(1.0, 0.09, 1.36, 0.08), C.steel, { at: [0.12, 0, 0], parent: lap })
  add(box(0.42, 0.015, 1.12, 0.04), C.plum, { at: [-0.05, 0.09, 0], parent: lap })
  add(box(0.24, 0.015, 0.46, 0.04), C.plum, { at: [0.42, 0.09, 0], parent: lap })
  const lapLid = group([-0.38, 0.07, 0], [0, 0, 0.14], lap)
  add(face(rrect(1.36, 0.96, 0.08, 0, 0.48), 0.06), C.steel, { at: [-0.03, 0, 0], parent: lapLid })
  screen('contact', [1.24, 0.82], '#4f7be8', '#7d9ff5', { at: [0.035, 0.49, 0], parent: lapLid }, 0.04)

  /* ---------- speaker ---------- */
  const sp = group([4.28, 0.04, -3.42])
  add(face(rrect(1.3, 2.7, 0.24, 0, 1.38), 0.5, 0.03), C.sage, { at: [-0.25, 0, 0], parent: sp })
  const dial = (r, d, c, y, z, x = 0.25) => add(new THREE.CylinderGeometry(r, r, d, 32).rotateZ(Math.PI / 2), c, { at: [x + d / 2, y, z], parent: sp })
  dial(0.44, 0.04, C.navy, 0.8, 0)
  anim.woofer = dial(0.15, 0.12, C.amber, 0.8, 0)
  dial(0.1, 0.08, '#8fe0bd', 2.38, 0.4)
  dial(0.1, 0.08, C.orange, 2.38, -0.4)
  add(face(rrect(0.8, 0.34, 0.02), 0.01), C.forest, { at: [0.25, 1.78, 0], parent: sp })
  add(face(rrect(0.2, 0.18, 0.02), 0.01), C.forest, { at: [0.25, 2.4, 0], parent: sp })

  /* ---------- heart sign ---------- */
  const sign = poly([[-0.48, -0.36, 0.1], [-0.16, -0.36, 0.05], [0, -0.52, 0.06], [0.16, -0.36, 0.05], [0.48, -0.36, 0.1], [0.48, 0.42, 0.1], [-0.48, 0.42, 0.1]])
  const heart = new THREE.Path()
  heart.moveTo(0, -0.2)
  heart.bezierCurveTo(-0.42, 0.06, -0.26, 0.36, 0, 0.17)
  heart.bezierCurveTo(0.26, 0.36, 0.42, 0.06, 0, -0.2)
  sign.holes.push(heart)
  anim.heart = group([4.6, CEIL, -3.55])
  add(face(sign, 0.12), C.plaster, { ...white, at: [0, -0.95, 0], parent: anim.heart })
  for (const z of [-0.3, 0.3]) add(cyl(0.015, 0.56, 0.015, 8), C.ink, { at: [0.06, -0.55, z], parent: anim.heart })

  // Things that react to a click (see eggs.js)
  const eggs = Object.entries({ cat, record: tt, coffee: cof, lamp, heart: anim.heart, speaker: sp })
    .map(([name, g]) => { g.userData.egg = name; return g })
  anim.buttons.forEach((b, index) => { Object.assign(b.userData, { egg: 'button', index }); eggs.push(b) })
  anim.lamp = head

  return { root, screens, anim, eggs }
}

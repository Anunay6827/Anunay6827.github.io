import * as THREE from 'three'
import { buildAK } from './building.js'
import { createComposite, focusUniform } from './toon.js'
import { Eggs } from './eggs.js'
import { Visitors } from './visitors.js'

/** Order of the scroll journey. `surface` names a screen in building.js. */
export const STOPS = [
  { id: 'hero', label: 'Home' },
  { id: 'about', label: 'About', surface: 'about', fill: [0.8, 0.76] },
  { id: 'skills', label: 'Skills', surface: 'skills', fill: [0.8, 0.74] },
  { id: 'experience', label: 'Experience', surface: 'experience', fill: [0.8, 0.82] },
  { id: 'projects', label: 'Projects', surface: 'projects', fill: [0.8, 0.66] },
  { id: 'contact', label: 'Contact', surface: 'contact', fill: [0.8, 0.68] },
  { id: 'end', label: 'Back outside' },
]
export const LAST = STOPS.length - 1

const RAD = Math.PI / 180
const HOLD = 0.17 // share of each scroll leg spent parked at either end
const HOP = 1.9 // seconds for the direct flight behind the paper plane
const smooth = (t) => t * t * (3 - 2 * t)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export function scrollToU(s) {
  const i = Math.min(LAST - 1, Math.floor(clamp(s, 0, LAST)))
  return i + smooth(clamp((s - i - HOLD) / (1 - 2 * HOLD)))
}

/** Monotone cubic through (x, y) pairs: smooth, never overshoots. */
function track(xs, ys) {
  const n = xs.length, d = [], m = []
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  for (let i = 0; i < n; i++) {
    if (i === 0) m.push(d[0])
    else if (i === n - 1) m.push(d[n - 2])
    else m.push(d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]))
  }
  return (x) => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i], t = clamp((x - xs[i]) / h), t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1]
  }
}

/** CSS matrix3d that maps a w*h box onto four screen points (tl, tr, br, bl). */
function quadMatrix(w, h, [p0, p1, p2, p3]) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + k * p3.x
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + k * p3.y
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, p0.x, p0.y, 0, 1].map((v) => v.toFixed(8)).join(',')})`
}

export class World {
  constructor(canvas, { onStop, onFrame, onHearts, onNight, onLook, onPlane, reducedMotion = false } = {}) {
    this.onStop = onStop
    this.onFrame = onFrame
    this.reducedMotion = reducedMotion
    this.panels = new Map()
    this.u = 0
    this.targetU = 0
    this.stop = -1
    this.dark = 0
    this.darkTarget = 0
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 }
    this.kick = 0
    this.night = false
    this.nightNow = 0
    this.looking = null // name of the close-up, if any
    this.look = 0 // 0 = on the scroll path, 1 = in the close-up
    this.onLook = onLook
    this.hop = null // a direct flight that skips the stops in between

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.setClearColor(0x000000, 0)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    this.renderer = renderer

    this.scene = new THREE.Scene()
    const { root, screens, anim, eggs } = buildAK()
    this.scene.add(root)
    this.screens = screens
    this.anim = anim
    this.eggs = eggs
    this.play = new Eggs(this, { onHearts, onNight, onPlane })
    this.visitors = new Visitors(this)

    const sun = new THREE.DirectionalLight(0xffffff, 1)
    sun.position.set(-7, 24, 21)
    sun.castShadow = true
    sun.shadow.mapSize.set(4096, 4096)
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 })
    sun.shadow.normalBias = 0.03
    sun.shadow.bias = -0.0004
    this.scene.add(sun)

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
    this.composite = createComposite()
    this.target = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, samples: 4 })
    this.target.textures[0].type = THREE.UnsignedByteType
    this.target.textures[1].minFilter = this.target.textures[1].magFilter = THREE.LinearFilter
    this.composite.material.uniforms.tColor.value = this.target.textures[0]
    this.composite.material.uniforms.tInfo.value = this.target.textures[1]

    this.scene.updateMatrixWorld(true)
    this.resize()
    this.last = performance.now()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  /** Tie a DOM element (laid out at w*h px) to a screen in the scene. */
  attach(name, el, w, h) {
    if (el) this.panels.set(name, { el, w, h, index: STOPS.findIndex((s) => s.surface === name), shown: null })
    else this.panels.delete(name)
  }

  /** How wide a screen appears, in CSS px, when the camera is parked at it. */
  restWidth(name) {
    const i = STOPS.findIndex((s) => s.surface === name)
    return (this.screens[name].size[0] / this.path.h(i)) * this.h
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight
    this.w = w; this.h = h
    this.compact = w < 760 || w / h < 0.9
    // Cap total pixels rather than ratio, so 4K displays stay smooth.
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (w * h)))
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    const W = Math.floor(w * ratio), H = Math.floor(h * ratio)
    this.target.setSize(W, H)
    const cu = this.composite.material.uniforms
    cu.uTexel.value.set(1 / W, 1 / H)
    cu.uLine.value = clamp(ratio * 1.5, 1.3, 2.6)
    this.camera.aspect = w / h
    cu.uAspect.value = w / h
    this.buildPath()
  }

  buildPath() {
    const aspect = this.w / this.h, compact = this.compact
    const keys = []
    const free = (u, [x, y, z], az, el, fov, [bw, bh], shift = [0, 0]) =>
      keys.push({ u, x, y, z, az, el, fov, h: Math.max(bh, bw / aspect), sx: shift[0], sy: shift[1] })
    const v = new THREE.Vector3(), n = new THREE.Vector3()

    free(0, [0.05, 3.05, -0.05], 45, 35.264, 8, compact ? [15.6, 25] : [23, 16.6], compact ? [0, 0.3] : [0.34, 0])
    STOPS.forEach((s, i) => {
      if (!s.surface) return
      const { mesh, size } = this.screens[s.surface]
      mesh.getWorldPosition(v)
      n.set(1, 0, 0).transformDirection(mesh.matrixWorld)
      // On short windows (a phone on its side) keep clear of the menu bar.
      const short = !compact && this.h < 560
      const fill = compact ? [0.94, 0.78] : short ? [0.8, 1 - 84 / this.h] : s.fill
      keys.push({
        u: i, x: v.x, y: v.y, z: v.z,
        az: Math.atan2(n.z, n.x) / RAD, el: Math.asin(n.y) / RAD,
        // Tall windows need a wide lens, or the camera backs up into the furniture.
        fov: compact ? 72 : 38,
        h: Math.max(size[1] / fill[1], size[0] / fill[0] / aspect), sx: 0, sy: compact ? 0.06 : short ? 52 / this.h : 0,
      })
    })
    // In-between beats: they steer the camera around furniture and let the
    // building breathe between close-ups.
    free(0.62, [-2.6, 3.7, 2.2], 14, 11, 28, [5.4, 5.2])
    free(1.5, [-2.5, 3.0, 2.4], 6, 22, 40, [4.4, 3.4])
    free(2.55, [1.6, 3.1, 2.0], 12, 18, 40, [6, 5.2])
    free(3.5, [3.6, 2.7, 0.2], 14, 12, 34, [7.5, 6])
    free(4.5, [3.8, 3.0, -2.0], -12, 10, 32, [7.5, 5.8])
    free(5.5, [2.2, 3.1, -1.4], 14, 20, 20, [12, 11])
    free(6, [0.05, 3.05, -0.05], 45, 35.264, 8, compact ? [15.6, 25] : [27, 23], compact ? [0, 0.3] : [0, 0.24])
    keys.sort((a, b) => a.u - b.u)

    const xs = keys.map((k) => k.u)
    this.path = {}
    for (const c of ['x', 'y', 'z', 'az', 'el', 'fov', 'sx', 'sy']) this.path[c] = track(xs, keys.map((k) => k[c]))
    const lh = track(xs, keys.map((k) => Math.log(k.h)))
    this.path.h = (u) => Math.exp(lh(u))
  }

  /** Leave the scroll path for a close-up; null goes back. */
  lookAt(name, view) {
    if (name === this.looking) return
    this.looking = name
    this.lookFrom = this.targetU
    if (view) {
      const [x, y, z] = view.at
      const to = { x, y, z, az: view.az, el: view.el, fov: view.fov, lh: Math.log(Math.max(view.box[1], view.box[0] / (this.w / this.h))), sx: 0, sy: 0 }
      this.lookTo = to
      if (this.look < 0.01 || !this.lookKey) this.lookKey = { ...to }
    }
    this.onLook?.(name)
  }

  /** Follow the paper plane straight to a stop, past none of the others. */
  flyTo(i) {
    if (this.hop) return
    if (!this.reducedMotion) {
      const from = {}
      for (const c in this.path) from[c] = this.path[c](this.u)
      this.hop = { t: 0, e: 0, go: 0, u: this.u, from, plane: this.visitors.plane.position.clone() }
    }
    this.u = this.targetU = i
  }

  /** How far the view is from a stop: 0 = there, 1 or more = away. */
  away(i) {
    const d = Math.abs(this.u - i), f = this.hop
    return f ? Math.min(Math.abs(f.u - i) + f.e, d + 1 - f.e) : d
  }

  /** The scroll path at `u`, or the direct flight that is on its way there. */
  pose() {
    const p = {}, f = this.hop
    for (const c in this.path) p[c] = this.path[c](this.u)
    if (!f) return p
    const to = { ...p }, { from, e } = f
    for (const c in p) p[c] = from[c] + (to[c] - from[c]) * e
    p.h = Math.exp(Math.log(from.h) + (Math.log(to.h) - Math.log(from.h)) * e)
    // Travel in step with the zoom, so the laptop never slides out of frame.
    f.go = Math.abs(from.h - to.h) > 0.5 ? clamp((from.h - p.h) / (from.h - to.h)) : e
    f.zoom = p.h / from.h
    f.at = new THREE.Vector3(to.x, to.y, to.z).sub(f.plane).multiplyScalar(f.go).add(f.plane)
    const onPlane = smooth(clamp(e * 2))
    for (const c of ['x', 'y', 'z']) p[c] = from[c] + (f.at[c] - from[c]) * onPlane
    return p
  }

  placeCamera() {
    const path = this.pose(), cam = this.camera
    // Blend whatever the scroll path says with the close-up, if there is one.
    const k = smooth(this.look), key = this.lookKey
    const mix = (c) => { const v = path[c]; return k > 0 ? v + (key[c] - v) * k : v }
    const h = k > 0 ? Math.exp(Math.log(path.h) * (1 - k) + key.lh * k) : path.h
    const outside = this.outside = 1 - clamp(Math.min(this.away(0), this.away(LAST)) * 2.5)
    const sway = 0.7 + outside * 4
    const az = (mix('az') + this.pointer.sx * sway) * RAD
    const el = (mix('el') + this.pointer.sy * sway * 0.6) * RAD
    const fov = mix('fov'), dist = h / (2 * Math.tan((fov * RAD) / 2))
    const x = mix('x'), y = mix('y'), z = mix('z')
    cam.fov = fov
    cam.near = Math.max(0.05, dist - 40)
    cam.far = dist + 90
    cam.position.set(x + Math.cos(el) * Math.cos(az) * dist, y + Math.sin(el) * dist, z + Math.cos(el) * Math.sin(az) * dist)
    cam.lookAt(x, y, z)
    cam.updateProjectionMatrix()
    // Lens shift: slides the picture without changing the perspective.
    cam.projectionMatrix.elements[8] -= mix('sx')
    cam.projectionMatrix.elements[9] -= mix('sy')
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    cam.updateMatrixWorld(true)
    focusUniform.value = dist
    const l = this.anim.lamp.getWorldPosition(new THREE.Vector3())
    l.y -= 1.6
    l.project(cam)
    this.composite.material.uniforms.uLamp.value.set(l.x * 0.5 + 0.5, l.y * 0.5 + 0.5, 4.6 / h)
  }

  placePanels() {
    const v = new THREE.Vector3()
    for (const [name, p] of this.panels) {
      const near = clamp(1 - (this.away(p.index) - 0.07) / 0.16) * clamp(1 - this.look * 4)
      const show = near > 0.001
      if (show !== p.shown) { p.el.style.visibility = show ? 'visible' : 'hidden'; p.shown = show }
      if (!show) continue
      const { mesh, size } = this.screens[name]
      const [hw, hh] = [size[0] / 2, size[1] / 2]
      const quad = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => {
        v.set(0.004, b * hh, a * hw).applyMatrix4(mesh.matrixWorld).project(this.camera)
        return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h }
      })
      p.el.style.transform = quadMatrix(p.w, p.h, quad)
      p.el.style.opacity = near
      p.el.style.pointerEvents = near > 0.6 ? 'auto' : 'none'
    }
  }

  /** Where a point in the building lands on the page, in px. */
  screenOf(point) {
    const v = new THREE.Vector3().copy(point).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h }
  }

  /** Little physical response on the arcade when a project is picked. */
  nudge(dir) { this.kick = dir }

  loop(now) {
    this.raf = requestAnimationFrame(this.loop)
    // The first frame's timestamp can predate `last`, hence the floor.
    const dt = clamp((now - this.last) / 1000, 0, 0.05)
    this.last = now
    const calm = this.reducedMotion

    if (calm) this.u = Math.round(this.targetU)
    else {
      const gap = this.targetU - this.u
      const step = gap * (1 - Math.exp(-dt * 6))
      const max = dt * Math.max(1.5, Math.abs(gap) * 1.1)
      this.u += clamp(step, -max, max)
      if (Math.abs(gap) < 0.0004) this.u = this.targetU
      const ease = 1 - Math.exp(-dt * 4)
      this.pointer.sx += (this.pointer.x - this.pointer.sx) * ease
      this.pointer.sy += (this.pointer.y - this.pointer.sy) * ease
    }
    const f = this.hop
    if (f) {
      f.t += dt / HOP
      f.e = smooth(clamp(f.t))
      if (f.t >= 1) this.hop = null
    }
    // Scrolling on is the natural way out of a close-up.
    if (this.looking && Math.abs(this.targetU - this.lookFrom) > 0.02) this.lookAt(null)
    const lookStep = calm ? 1 : dt / 1.1
    this.look += clamp((this.looking ? 1 : 0) - this.look, -lookStep, lookStep)
    if (this.lookKey) for (const c in this.lookKey) this.lookKey[c] += (this.lookTo[c] - this.lookKey[c]) * (calm ? 1 : 1 - Math.exp(-dt * 5))
    this.nightNow += clamp((this.night ? 1 : 0) - this.nightNow, -dt * 3, dt * 3)
    this.composite.material.uniforms.uNight.value = this.nightNow
    const darkStep = dt / 0.7
    this.dark += clamp(this.darkTarget - this.dark, -darkStep, darkStep)
    this.composite.material.uniforms.uDark.value = smooth(this.dark)

    const a = this.anim
    // The page feeds out of the printer as you approach it.
    const fed = smooth(clamp(((this.hop ? this.hop.u + (this.u - this.hop.u) * this.hop.e : this.u) - 2.45) / 0.45))
    a.page.scale.y = 0.35 + 0.65 * fed
    if (!calm) {
      const live = 1 - this.dark // clocks stop at midnight
      this.spin = (this.spin || 0) + dt * live
      this.kick *= Math.exp(-dt * 7)
      a.stick.rotation.x = this.kick * 0.5
    }
    this.play.update(dt, this.spin || 0, calm, 1 - this.dark)

    const mouse = this.pointer.seen ? { x: (this.pointer.x + 1) * 0.5 * this.w, y: (this.pointer.y + 1) * 0.5 * this.h } : null
    this.visitors.update(dt, now / 1000, { calm, outside: (this.outside ?? 1) * (1 - this.look) * (1 - this.dark), night: this.night, mouse })
    const cu = this.composite.material.uniforms
    cu.uSky.value = (this.outside ?? 1) * (1 - this.look)
    cu.uTime.value = calm ? 0 : now / 1000
    this.placeCamera()
    this.scene.updateMatrixWorld()
    this.placePanels()

    const stop = Math.round(this.u)
    if (stop !== this.stop) { this.stop = stop; this.onStop?.(stop) }
    this.onFrame?.((i) => this.away(i), this.look)

    const r = this.renderer
    r.setRenderTarget(this.target)
    r.clear()
    r.render(this.scene, this.camera)
    r.setRenderTarget(null)
    r.render(this.composite.scene, this.composite.camera)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.scene.traverse((o) => {
      o.geometry?.dispose()
      if (o.material) { if (o.material.uniforms?.uHasMap?.value) o.material.uniforms.uMap.value.dispose(); o.material.dispose() }
    })
    this.composite.material.dispose()
    this.target.dispose()
    this.renderer.dispose()
  }
}

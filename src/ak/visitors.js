import * as THREE from 'three'
import { toon, nextId } from './toon.js'

/*
  The paper plane that circles the building now and then: only in daylight, and
  only while you are outside. Clicking it sends it to the laptop, with the
  camera behind it (World.flyTo).
*/

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

/** A point given as seen in the outside view: right, towards the viewer, up. */
const seen = (r, f, y) => new THREE.Vector3((r + f) * Math.SQRT1_2, y, (f - r) * Math.SQRT1_2)

const FLIGHT = 12 // seconds per visit
const SIZE = 0.6
const REST = 16 // seconds between visits

function tri(points, color, id) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((points.length) * 2).fill(0), 2))
  g.computeVertexNormals()
  return new THREE.Mesh(g, toon(color, { kind: 0, id, side: THREE.DoubleSide }))
}

function makePlane() {
  const g = new THREE.Group(), nose = [0, 0, 1]
  const l = [-0.07, 0.08, -0.7], r = [0.07, 0.08, -0.7], keel = [0, -0.3, -0.62]
  g.add(tri([nose, [-0.68, 0.16, -0.75], l], '#fffdf8', nextId()))
  g.add(tri([nose, r, [0.68, 0.16, -0.75]], '#fffdf8', nextId()))
  g.add(tri([nose, l, keel], '#e3d2cc', nextId()))
  g.add(tri([nose, keel, r], '#cdb8b6', nextId()))
  g.visible = false
  return g
}

export class Visitors {
  constructor(world) {
    this.world = world
    this.plane = makePlane()
    this.plane.userData.egg = 'plane'
    this.plane.scale.setScalar(SIZE)
    this.route = new THREE.CatmullRomCurve3([
      seen(-26, -4, 12), seen(-13, 1, 12.4), seen(-6, 6, 11.4), seen(2, 9, 9.2), seen(8, 3, 8.6),
      seen(6, -7, 6.6), seen(-2, -9, 6.4), seen(-9, -3, 8.2), seen(-6, 4, 11.5), seen(3, 2, 15), seen(12, -4, 21),
    ], false, 'centripetal')
    this.route.arcLengthDivisions = 400
    this.dashes = Array.from({ length: 7 }, () => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.2), toon('#fffdf8', { kind: 2 }))
      m.visible = false
      return m
    })
    this.wait = 4 // the first visit comes soon after arriving
    this.at = -1 // 0 to 1 along the route, or -1 when away
    world.scene.add(this.plane, ...this.dashes)
    world.eggs.push(this.plane)
  }

  /** Is the plane under this screen point? It is small and moving, so be generous. */
  near(px, py) {
    if (this.at < 0 || !this.plane.visible) return false
    const p = this.world.play.where(this.plane)
    return Math.hypot(p.x - px, p.y - py) < 38
  }

  update(dt, t, { calm, outside, night, mouse }) {
    const hop = this.world.hop
    if (hop) {
      // Leading the camera: shrink with the zoom, and be gone before the text.
      this.at = -1
      this.wait = REST
      for (const d of this.dashes) d.visible = false
      const left = clamp(1 - hop.e / 0.75)
      this.plane.visible = left > 0
      if (hop.at && left > 0) {
        this.aim ??= new THREE.Quaternion()
        this.world.screens.contact.mesh.getWorldPosition(this.goal ??= new THREE.Vector3())
        this.plane.position.copy(hop.at)
        const was = this.aim.copy(this.plane.quaternion)
        this.plane.lookAt(this.goal)
        const to = this.plane.quaternion.clone()
        this.plane.quaternion.copy(was).slerp(to, 1 - Math.exp(-dt * 7))
        this.plane.scale.setScalar(SIZE * hop.zoom * (1 + hop.e * 3) * Math.min(1, left * 3)) // seen from behind it looks smaller
      }
      return
    }
    this.plane.scale.setScalar(SIZE)
    const show = outside > 0.02
    if (this.at < 0) {
      if (outside > 0.9 && !night && !calm) this.wait -= dt
      if (this.wait <= 0) { this.at = 0; this.wait = REST }
    } else {
      const slow = mouse && this.near(mouse.x, mouse.y) ? 0.3 : 1 // easier to catch
      this.pace = (this.pace ?? 1) + (slow - (this.pace ?? 1)) * Math.min(1, dt * 8)
      this.at += (dt / FLIGHT) * this.pace
      if (this.at >= 1 || !show) this.at = -1
    }
    const flying = this.at >= 0
    this.plane.visible = flying
    if (flying) {
      const p = this.route.getPointAt(this.at), ahead = this.route.getPointAt(Math.min(1, this.at + 0.015))
      const later = this.route.getPointAt(Math.min(1, this.at + 0.05))
      this.plane.position.copy(p)
      this.plane.position.y += Math.sin(t * 2.6) * 0.12
      this.plane.lookAt(ahead)
      // Lean into the turn.
      const a = ahead.clone().sub(p), b = later.sub(ahead)
      this.plane.rotateZ(clamp((a.x * b.z - a.z * b.x) / (a.length() * b.length() + 1e-6) * -2.2, -0.8, 0.8))
    }
    this.dashes.forEach((d, i) => {
      const k = this.at - 0.02 - i * 0.012
      d.visible = flying && k > 0
      if (!d.visible) return
      d.position.copy(this.route.getPointAt(k))
      d.lookAt(this.route.getPointAt(Math.min(1, k + 0.01)))
      d.scale.setScalar(1 - i * 0.1)
    })
  }
}

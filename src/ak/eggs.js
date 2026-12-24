import * as THREE from 'three'
import { records } from '../content.js'
import { player, sfx } from './sound.js'

/*
  Things in the building that react when you touch them. building.js tags a
  group with `userData.egg`; the handler with that name lives here.
  `view` (optional) is the close-up the camera moves to on the first click.
*/

const VIEWS = {
  cat: { at: [4.4, 1.93, 3.42], az: 37, el: 13, fov: 30, box: [2.7, 2.1] },
  record: { at: [3.82, 4.0, -1.02], az: 24, el: 37, fov: 32, box: [2.9, 2.7] },
  coffee: { at: [3.0, 2.5, 3.0], az: 62, el: 12, fov: 30, box: [3, 2.9] },
}
const CUE = 1.1 // seconds a hint lasts
const known = new Set() // toys already played with: no more hints for those
const HAT_EVERY = 6 // pets until the hat pops off
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export class Eggs {
  constructor(world, { onHearts, onNight, onPlane }) {
    this.onPlane = onPlane
    this.world = world
    this.onHearts = onHearts
    this.onNight = onNight
    this.ray = new THREE.Raycaster()
    this.mouse = new THREE.Vector2()
    this.pets = 0
    this.love = 0 // rises with petting, fades by itself
    this.hat = 1 // 0 to 1 progress of the hop
    this.brew = Infinity // seconds since the pour began
    this.swap = 1 // 0 to 1 progress of a record change
    this.onDeck = player.get().index
    this.arm = 0
    this.spin = 0
    this.swing = 0
    this.press = [0, 0, 0, 0]
    this.stroke = 0
    this.cues = {} // hints under way: name -> 0 to 1
    this.shown = new Set() // hints already given, once per place
    this.wait = 1.6 // seconds until the next hint may play
    this.label(this.onDeck)
  }

  /** A small movement that says "you can touch this". */
  cue(name) { this.cues[name] ??= 0 }

  /*
    Outside, the cat looks up and then the lamp sways. Further in, each toy
    moves once, the first time it is in plain view.
  */
  hint(dt) {
    const w = this.world
    this.wait -= dt
    if (this.wait > 0 || w.hop || w.looking || w.dark > 0) return
    this.wait = 0.25
    const out = w.outside > 0.9
    if (!out && w.outside > 0) return
    for (const g of w.eggs) {
      const name = g.userData.egg, id = (out ? 'out ' : 'in ') + name
      if (name === 'plane' || known.has(name) || this.shown.has(id)) continue
      if (out && name !== 'cat' && name !== 'lamp') continue
      const p = this.where(name === 'lamp' ? w.anim.lamp : g) // the lamp's own middle is empty air
      if (p.x < 0 || p.x > w.w || p.y < 0 || p.y > w.h || this.pick(p.x, p.y)?.userData.egg !== name) continue
      this.shown.add(id)
      this.cue(name)
      this.wait = out ? 3.5 : 1.3
      return
    }
  }

  label(i) { this.world.anim.label.material.uniforms.uColor.value.set(records[i].color) }

  /** Which egg is under this screen point? `reach` px of forgiveness for thumbs. */
  pick(px, py, reach = 0) {
    const { camera, scene, w, h } = this.world
    this.mouse.set((px / w) * 2 - 1, 1 - (py / h) * 2)
    this.ray.setFromCamera(this.mouse, camera)
    if (this.world.visitors.near(px, py)) return this.world.visitors.plane
    let o = this.ray.intersectObjects(scene.children, true).find((hit) => hit.object.visible)?.object
    for (; o; o = o.parent) if (o.userData.egg) return o
    let best = null, near = reach
    if (reach) for (const g of this.world.eggs) {
      if (!g.visible) continue
      const p = this.where(g), d = Math.hypot(p.x - px, p.y - py)
      if (d < near) { near = d; best = g }
    }
    return best
  }

  where(object) {
    const v = new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3()).project(this.world.camera)
    return { x: (v.x * 0.5 + 0.5) * this.world.w, y: (0.5 - v.y * 0.5) * this.world.h }
  }

  click(px, py, touch) {
    const hit = this.pick(px, py, touch ? 26 : 0)
    if (hit) this.touch(hit.userData.egg, hit)
    else this.world.lookAt(null)
    return Boolean(hit)
  }

  touch(name, object = this.world.eggs.find((e) => e.userData.egg === name)) {
    known.add(name)
    if (VIEWS[name]) this.world.lookAt(name, VIEWS[name])
    this[name]?.(object)
  }

  /** Mouse moving over the cat counts as stroking it. */
  hover(px, py, moved) {
    const hit = this.pick(px, py), name = hit?.userData.egg
    if (name && name !== this.over && !this.world.looking && !this.world.reducedMotion) this.cue(name)
    this.over = name
    if (hit?.userData.egg === 'cat' && this.world.looking === 'cat') {
      this.stroke += moved
      if (this.stroke > 170) { this.stroke = 0; this.cat(hit) }
    }
    return Boolean(hit)
  }

  cat() {
    this.pets++
    this.love = Math.min(1, this.love + 0.45)
    if (this.pets % HAT_EVERY === 0) this.hat = 0
    sfx.mew()
    const p = this.where(this.world.anim.catHead)
    this.onHearts(p.x, p.y - 20, this.pets % HAT_EVERY === 0 ? 9 : 3)
  }

  record() { if (player.get().playing) player.next(); else player.play() }
  speaker() { sfx.click(); player.toggle() }
  coffee() { if (this.brew < 3) return; this.brew = 0; sfx.pour() }
  lamp() { sfx.click(); this.world.night = !this.world.night; this.onNight(this.world.night) }
  heart(object) { sfx.chime(); this.swing = 1; const p = this.where(object); this.onHearts(p.x, p.y, 12) }
  plane() { sfx.whoosh(); this.onPlane() }
  button(object) { const i = object.userData.index; sfx.arcade(i); this.press[i] = 1 }

  update(dt, t, calm, live) {
    const a = this.world.anim, now = player.get()
    if (!calm) this.hint(dt)
    for (const n in this.cues) if ((this.cues[n] += dt / CUE) >= 1) delete this.cues[n]
    const cue = (n) => Math.sin((this.cues[n] ?? 0) * Math.PI) // up and back down
    const shake = (n) => cue(n) * Math.sin((this.cues[n] ?? 0) * Math.PI * 4)

    // Record: lift the old one off, bring the next one in.
    if (now.index !== this.onDeck && this.swap >= 1) { this.swap = 0; this.swapTo = now.index }
    if (this.swap < 1) {
      const before = this.swap
      this.swap = calm ? 1 : Math.min(1, this.swap + dt / 0.8)
      if (before < 0.5 && this.swap >= 0.5) { this.onDeck = this.swapTo; this.label(this.onDeck) }
      const out = Math.sin(this.swap * Math.PI)
      a.record.position.set(-0.08 - out * 1.5, 0.86 + Math.min(1, out * 2) * 0.35, 0.06)
    }
    const armTo = now.playing && this.swap >= 1 ? 1 : 0
    this.arm += clamp(armTo - this.arm, -dt * 3, dt * 3)
    a.arm.rotation.y = -0.4 * this.arm
    this.spin += ((now.playing ? 1 : 0) - this.spin) * (1 - Math.exp(-dt * 3))
    a.woofer.scale.setScalar(1 + player.thump() * 0.35 + Math.abs(shake('speaker')) * 0.14)

    // Coffee
    this.brew += dt
    const pouring = this.brew > 0.3 && this.brew < 2.5
    a.stream.visible = pouring
    a.steam.forEach((s, i) => {
      const age = this.brew - 2.4 - i * 0.45
      s.visible = age > 0 && this.brew < 9 && !calm
      if (!s.visible) return
      const k = (age % 1.8) / 1.8
      s.position.set(Math.sin(k * 5 + i) * 0.07, 0.68 + k * 0.62, 0.26)
      s.scale.setScalar(0.03 + Math.sin(k * Math.PI) * 0.085)
    })

    // Hints: one wisp from the cup, a ripple across the arcade buttons.
    const wisp = this.cues.coffee
    if (wisp !== undefined && this.brew > 9) {
      a.steam[0].visible = true
      a.steam[0].position.set(Math.sin(wisp * 5) * 0.07, 0.68 + wisp * 0.62, 0.26)
      a.steam[0].scale.setScalar(0.03 + Math.sin(wisp * Math.PI) * 0.085)
    }
    if (this.cues.button !== undefined) {
      const i = Math.floor(this.cues.button * 5)
      if (i < 4) this.press[i] = Math.max(this.press[i], 0.8)
    }

    this.press = this.press.map((p, i) => { a.buttons[i].position.y = -p * 0.05; return p * Math.exp(-dt * 12) })
    if (calm) return

    a.record.rotation.y -= dt * (live * this.spin * 3.4 + cue('record') * 2.4)
    this.love *= Math.exp(-dt * 0.55)
    const L = this.love, up = cue('cat')
    a.catHead.rotation.set(Math.sin(t * 0.7) * 0.05 + Math.sin(t * 5.5) * 0.13 * L, Math.sin(t * 2.7) * 0.2 * L, -0.12 + 0.2 * L + 0.42 * up)
    a.tail.rotation.set(Math.sin(t * (1.7 + 0)) * 0.16 + Math.sin(t * 6) * 0.3 * L + shake('cat') * 0.35, 0, Math.sin(t * 1.1) * 0.2)
    a.catBody.scale.y = 0.75 * (1 + Math.sin(t * 2) * 0.015 + Math.sin(t * 22) * 0.012 * L)
    if (this.hat < 1) this.hat = Math.min(1, this.hat + dt / 0.95)
    const hop = Math.sin(this.hat * Math.PI)
    a.hat.position.y = hop * 0.42 + up * 0.07
    a.hat.rotation.y = this.hat < 1 ? this.hat * Math.PI * 2 : 0
    a.lamp.rotation.x = 0.35 + shake('lamp') * 0.22
    this.swing *= Math.exp(-dt * 0.9)
    a.heart.rotation.x = Math.sin(t * 1.2) * 0.07 + Math.sin(t * 7) * 0.45 * this.swing + shake('heart') * 0.16
  }
}

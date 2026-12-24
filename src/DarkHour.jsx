import { useEffect, useRef, useState } from 'react'
import { prefersCalm } from './mode.js'

/*
  The switch between the two sites.
  Into Persona: the clock runs up to midnight while the building turns green,
  then the picture breaks into blue shards. Coming back: warm shards, no clock.
*/

const PALETTE = {
  persona: ['#06123f', '#0b2bd6', '#1a6aff', '#53edff', '#ffffff'],
  ak: ['#f15f4d', '#f15f4d', '#ef7a48', '#fffdf8', '#1b1219'],
}
const CLOCK = 1900, CLOCK_AGAIN = 750, COVER = 620, UNCOVER = 760
let seenClock = false

function makeShards(w, h) {
  const cols = Math.max(5, Math.round(w / 190)), rows = Math.max(4, Math.round(h / 190))
  const pt = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const inner = (v, n) => (v > 0 && v < n ? (Math.random() - 0.5) * 0.8 : 0)
    // Overscan the border so rotating shards never show a gap at the edge.
    pt.push([((i + inner(i, cols)) / cols) * (w + 80) - 40, ((j + inner(j, rows)) / rows) * (h + 80) - 40])
  }
  const out = []
  const push = (a, b, c) => {
    const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3
    out.push({ x, y, p: [a, b, c].map(([px, py]) => [px - x, py - y]), at: (x / w + (1 - y / h)) / 2 + Math.random() * 0.18, spin: (Math.random() - 0.5) * 2.4, tone: Math.random() })
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * (cols + 1) + i, [a, b, c, d] = [pt[k], pt[k + 1], pt[k + cols + 2], pt[k + cols + 1]]
    if ((i + j) % 2) { push(a, b, c); push(a, c, d) } else { push(a, b, d); push(b, c, d) }
  }
  return out
}

export default function DarkHour({ to, onCovered, onDone }) {
  const canvas = useRef(null)
  const [clock, setClock] = useState(to === 'persona' && !prefersCalm())
  const [length] = useState(seenClock ? CLOCK_AGAIN : CLOCK)
  const calls = useRef({})
  calls.current = { onCovered, onDone }

  useEffect(() => {
    const el = canvas.current, g = el.getContext('2d')
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const w = window.innerWidth, h = window.innerHeight
    el.width = w * ratio; el.height = h * ratio
    g.scale(ratio, ratio)
    const colours = PALETTE[to], calm = prefersCalm(), shards = makeShards(w, h)
    let raf = 0, dead = false

    const run = (ms, draw) => new Promise((done) => {
      const t0 = performance.now()
      const tick = (now) => {
        if (dead) return
        const k = Math.min(1, Math.max(0, (now - t0) / ms))
        draw(k)
        if (k < 1) raf = requestAnimationFrame(tick); else done()
      }
      raf = requestAnimationFrame(tick)
    })
    const paint = (k, leaving) => {
      g.clearRect(0, 0, w, h)
      if (calm) { g.globalAlpha = leaving ? 1 - k : k; g.fillStyle = colours[0]; g.fillRect(0, 0, w, h); g.globalAlpha = 1; return }
      if (!leaving && k === 1) { g.fillStyle = colours[0]; g.fillRect(0, 0, w, h) }
      for (const s of shards) {
        const local = Math.min(1, Math.max(0, (k * 1.9 - s.at * 0.9) / 0.9))
        const e = leaving ? 1 - local * local : 1 - (1 - local) ** 3
        if (e <= 0.001) continue
        g.save()
        g.translate(s.x + (leaving ? local * local * 160 : 0), s.y + (leaving ? local * local * 260 : 0))
        g.rotate((1 - e) * s.spin)
        g.scale(e * 1.03, e * 1.03)
        g.beginPath(); s.p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath()
        g.fillStyle = colours[s.tone > 0.93 ? 4 : s.tone > 0.8 ? 3 : s.tone > 0.5 ? 2 : s.tone > 0.22 ? 1 : 0]
        g.fill()
        g.restore()
      }
    }
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))

    ;(async () => {
      if (to === 'persona' && !calm) { await wait(length); seenClock = true }
      if (dead) return
      await run(calm ? 180 : COVER, (k) => paint(k, false))
      if (dead) return
      setClock(false)
      await calls.current.onCovered()
      await wait(calm ? 60 : 260) // give the new page a beat to paint
      if (dead) return
      await run(calm ? 220 : UNCOVER, (k) => paint(k, true))
      if (!dead) calls.current.onDone()
    })()
    return () => { dead = true; cancelAnimationFrame(raf) }
  }, [to, length])

  return (
    <div className="darkhour" aria-hidden="true">
      {clock && (
        <svg className="dh-clock" viewBox="-200 -200 400 400" style={{ '--len': `${length}ms` }}>
          <circle className="dh-moon" r="128" />
          <g className="dh-craters"><circle cx="-46" cy="-34" r="26" /><circle cx="38" cy="26" r="38" /><circle cx="-30" cy="58" r="15" /><circle cx="54" cy="-58" r="12" /></g>
          <circle className="dh-ring" r="164" />
          {Array.from({ length: 60 }, (_, i) => (
            <line key={i} className={i % 5 ? 'dh-tick' : 'dh-tick big'} x1="0" x2="0" y1={i % 5 ? -158 : -150} y2="-164" transform={`rotate(${i * 6})`} />
          ))}
          <g className="dh-hour"><path d="M-5 14 L0 -92 L5 14Z" /></g>
          <g className="dh-minute"><path d="M-3.5 20 L0 -146 L3.5 20Z" /></g>
          <circle r="7" className="dh-pin" />
        </svg>
      )}
      <canvas ref={canvas} />
    </div>
  )
}

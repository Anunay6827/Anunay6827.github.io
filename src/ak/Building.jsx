import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { profile } from '../content.js'
import { prefersCalm, useMode } from '../mode.js'
import { PANELS } from './panels.jsx'
import Plain from './Plain.jsx'
import NowPlaying from './NowPlaying.jsx'
import { player } from './sound.js'

const STOPS = [
  ['hero', 'Home'], ['about', 'About'], ['skills', 'Skills'], ['experience', 'Experience'],
  ['projects', 'Projects'], ['contact', 'Contact'], ['end', 'The end'],
]
const LAST = STOPS.length - 1
const LEG = 1.25 // screens of scrolling per stop

let savedScroll = 0 // survives a trip to the Persona side

const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight)

export default function Building({ midnight, waking }) {
  const canvas = useRef(null), world = useRef(null), hero = useRef(null), end = useRef(null)
  const els = useRef({})
  const [stop, setStop] = useState(0)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [minis, setMinis] = useState({}) // layout width of screens too small for the desktop one
  const bits = useRef(null), sky = useRef(null)
  const switchTo = useMode()
  const [night, setNight] = useState(false)
  const [looking, setLooking] = useState(null)
  const wakingAtMount = useRef(waking)

  /** Throws a few hearts up from a point on the screen. */
  const hearts = useCallback((x, y, n) => {
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i')
      b.className = 'bit'
      b.style.cssText = `left:${x}px;top:${y}px;--x:${(Math.random() - 0.5) * (50 + n * 18)}px;--y:${-70 - Math.random() * 90}px;--r:${(Math.random() - 0.5) * 60}deg;--s:${0.6 + Math.random() * 0.7};animation-delay:${i * 45}ms`
      b.onanimationend = () => b.remove()
      bits.current?.append(b)
    }
  }, [])

  useEffect(() => {
    let dead = false, w = null, queued = false, was = null
    const read = () => {
      // Leaving shrinks the page, which fires one last scroll to 0: ignore it.
      if (!canvas.current) return
      savedScroll = window.scrollY
      if (w) w.targetU = w.toU((window.scrollY / maxScroll()) * LAST)
    }
    const fit = () => setMinis(Object.fromEntries(Object.entries(PANELS)
      .map(([n, p]) => [n, w.restWidth(n), p])
      .filter(([, seen, p]) => seen < p.w * 0.6)
      // Never draw text below 90%: a smaller screen gets a narrower page that
      // scrolls. A roomier one (a short laptop window) gets a wider page.
      .map(([n, seen, p]) => [n, Math.round(seen > p.mini[0] * 1.2 ? seen / 1.2 : Math.min(p.mini[0], seen / 0.9))])))
    const size = () => { if (w) { w.resize(); fit() } read() }
    const move = (e) => {
      if (!w || e.pointerType === 'touch') return
      w.pointer.seen = true
      w.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      w.pointer.y = (e.clientY / window.innerHeight) * 2 - 1
      // Hit-testing the whole model is only worth doing once per frame.
      if (queued) return
      queued = true
      const { clientX: x, clientY: y } = e
      requestAnimationFrame(() => {
        queued = false
        if (dead || !canvas.current) return
        const over = e.target === canvas.current && w.play.hover(x, y, was ? Math.hypot(x - was.x, y - was.y) : 0)
        was = { x, y }
        canvas.current.style.cursor = over ? 'pointer' : ''
      })
    }
    const escape = (e) => { if (e.key === 'Escape') w?.lookAt(null) }
    history.scrollRestoration = 'manual'
    window.scrollTo(0, savedScroll)

    import('./world.js').then(({ World, scrollToU }) => {
      if (dead) return
      w = new World(canvas.current, {
        reducedMotion: prefersCalm(),
        onStop: setStop,
        onHearts: hearts,
        onNight: setNight,
        onLook: setLooking,
        onPlane: () => goTo(5, true),
        onFrame: (away, look) => {
          for (const [el, d] of [[hero.current, away(0)], [sky.current, away(0)], [end.current, away(LAST)]]) {
            if (!el) continue
            const o = Math.max(0, 1 - d * 5 - look * 4)
            el.style.opacity = o
            el.style.visibility = o > 0.01 ? 'visible' : 'hidden'
          }
        },
      })
      w.toU = scrollToU
      world.current = w
      if (wakingAtMount.current) w.dark = 1
      if (import.meta.env.DEV) window.__world = w
      for (const [name, el] of Object.entries(els.current)) if (el) w.attach(name, ...el)
      read()
      w.u = w.targetU
      fit()
      setReady(true)
    }).catch((err) => { console.error(err); if (!dead) setFailed(true) })

    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', size)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('keydown', escape)
    return () => {
      dead = true
      window.removeEventListener('scroll', read)
      window.removeEventListener('resize', size)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('keydown', escape)
      player.pause()
      w?.dispose()
      world.current = null
    }
  }, [hearts])

  useEffect(() => {
    if (world.current) world.current.darkTarget = midnight ? 1 : 0
    if (midnight) player.windDown()
  }, [midnight, ready])

  /** Scrolls to a stop; the camera passes the stops between, or with `direct` skips them. */
  const goTo = (i, direct = false) => {
    const w = world.current
    w?.lookAt(null)
    if (direct) w?.flyTo(i)
    window.scrollTo({ top: (i / LAST) * maxScroll(), behavior: 'instant' })
  }
  const touch = (egg) => world.current?.play.touch(egg)

  if (failed) return <Plain fallback />

  const current = STOPS[stop][0]

  return (
    <div className={`building${ready ? ' ready' : ''}${midnight ? ' midnight' : ''}${night ? ' night' : ''}`}>
      <canvas
        ref={canvas}
        className="stage"
        aria-hidden="true"
        onClick={(e) => world.current?.play.click(e.clientX, e.clientY, e.nativeEvent.pointerType === 'touch')}
      />
      <div className="bits" ref={bits} aria-hidden="true" />

      <div className="sky" ref={sky}>
        {night && (
          <button type="button" className="moon" onClick={() => switchTo('persona')} aria-label="The moon: enter the Dark Hour">
            <svg viewBox="-54 -54 108 108" aria-hidden="true">
              <circle r="48" /><g><circle cx="-16" cy="-13" r="11" /><circle cx="15" cy="12" r="15" /><circle cx="-14" cy="23" r="6" /><circle cx="19" cy="-22" r="5" /></g>
            </svg>
          </button>
        )}
      </div>

      <div className="hero" ref={hero}>
        <h1>Hi, I’m {profile.name}.</h1>
        <p>{profile.role}</p>
        <button type="button" className="btn" onClick={() => goTo(1)}>Look around</button>
      </div>

      {Object.entries(PANELS).map(([name, { Panel, w, h, mini }]) => {
        const small = minis[name]
        const [pw, ph] = small ? [small, Math.round((small * mini[1]) / mini[0])] : [w, h]
        return (
          <div
            key={name}
            className={small ? 'surface mini' : 'surface'}
            style={{ width: pw, height: ph }}
            ref={(el) => { els.current[name] = el && [el, pw, ph]; world.current?.attach(name, el, pw, ph) }}
          >
            <Panel active={current === name} onPick={(d) => world.current?.nudge(d)} />
          </div>
        )
      })}

      <div className="end" ref={end} style={{ visibility: 'hidden' }}>
        <h2>That’s the whole place.</h2>
        <div className="row">
          <button type="button" className="btn" onClick={() => goTo(5)}>Get in touch</button>
          <button type="button" className="btn ghost" onClick={() => goTo(0)}>Start again</button>
        </div>
      </div>

      <NowPlaying away={stop !== 0 && looking !== 'record'} />
      {looking && <button type="button" className="btn leave" onClick={() => world.current?.lookAt(null)}>Step back</button>}

      {/* The toys, for keyboards and screen readers. Appears on focus. */}
      <div className="toys" role="group" aria-label="Things to play with">
        <button type="button" onClick={() => touch('cat')}>Pet the cat</button>
        <button type="button" onClick={() => touch('record')}>Play a record</button>
        <button type="button" onClick={() => touch('coffee')}>Make a coffee</button>
        <button type="button" aria-pressed={night} onClick={() => touch('lamp')}>Turn the lights off</button>
      </div>

      <nav className="stops" aria-label="Places in the building">
        {STOPS.map(([id, label], i) => (
          <button key={id} type="button" aria-current={i === stop ? 'true' : undefined} onClick={() => goTo(i)}><span>{label}</span></button>
        ))}
      </nav>
      <Link className="textlink" to="/text">Text version</Link>

      <div style={{ height: `${(LAST * LEG + 1) * 100}vh` }} aria-hidden="true" />
    </div>
  )
}

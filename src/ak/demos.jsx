import { useEffect, useRef, useState } from 'react'
import { prefersCalm } from '../mode.js'

/*
  Small playable sketches, one per project (`demo` in content.js picks one).
  They show the idea of each project; none of them runs the project's own code.
  Every demo plays itself once when its screen comes into view.
*/

const TYPE = 24 // ms per letter

/** Timers that stop with the component. `restart()` drops the ones pending. */
function useTimers() {
  const list = useRef([])
  const restart = () => { list.current.forEach(clearTimeout); list.current = [] }
  useEffect(() => restart, [])
  return { restart, after: (ms, fn) => list.current.push(setTimeout(fn, ms)) }
}

/** Runs `fn` once, shortly after the demo is first seen. */
function useOpening(active, fn) {
  const done = useRef(false)
  const latest = useRef(fn)
  useEffect(() => { latest.current = fn })
  useEffect(() => {
    if (!active || done.current) return
    const t = setTimeout(() => { if (!done.current) { done.current = true; latest.current() } }, 900)
    return () => clearTimeout(t)
  }, [active])
  return () => { done.current = true } // call when the visitor takes over
}

function Typed({ text }) {
  const [n, setN] = useState(() => (prefersCalm() ? text.length : 0))
  useEffect(() => {
    if (n >= text.length) return
    const t = setTimeout(() => setN(n + 1), TYPE)
    return () => clearTimeout(t)
  }, [n, text])
  return <><span className="sr">{text}</span><span aria-hidden="true">{text.slice(0, n)}</span></>
}

const Keys = ({ label, items, on, pick }) => (
  <div className="keys" role="group" aria-label={label}>
    {items.map((t, i) => <button type="button" key={t} aria-pressed={on === i} onClick={() => pick(i)}>{t}</button>)}
  </div>
)

/* ---------- Personal Assistant: a chat becomes a journal page ---------- */
const DAYS = [
  { key: 'Long day', say: 'Long day, but I finally fixed the export bug.', page: 'The export bug is fixed at last. Tired, and pleased about it.', mood: 4, energy: 2 },
  { key: 'Morning run', say: 'Went for a run before work.', page: 'Started with a run. A clear head for the rest of the day.', mood: 5, energy: 5 },
  { key: 'Bad sleep', say: 'Barely slept. Could not focus on anything.', page: 'Short on sleep and it showed. An early night would help.', mood: 2, energy: 1 },
]
const line = (days, k) => days.map((d, i) => `${8 + i * 26},${54 - d[k] * 9}`).join(' ')

function Journal({ active }) {
  const [at, setAt] = useState(-1)
  const [run, setRun] = useState(0)
  const [written, setWritten] = useState(false)
  const [days, setDays] = useState([[3, 3], [4, 3], [3, 2], [2, 2], [3, 4], [4, 4]].map(([mood, energy]) => ({ mood, energy })))
  const { restart, after } = useTimers()
  const pick = (i) => {
    restart(); mine(); setAt(i); setWritten(false); setRun((r) => r + 1)
    after(DAYS[i].say.length * TYPE + 700, () => { setWritten(true); setDays((d) => [...d.slice(-6), DAYS[i]]) })
  }
  const mine = useOpening(active, () => pick(0))
  const d = DAYS[at], end = days.length - 1
  return (
    <div className="demo d-journal">
      <div className="cols">
        <div className="chat">
          <p className="them">How was today?</p>
          {d && <p className="me"><Typed key={run} text={d.say} /></p>}
        </div>
        <div className="page">
          <b>Today’s page</b>
          <p>{written ? d.page : d ? 'Writing…' : 'Tell it about your day.'}</p>
          <svg viewBox="0 0 172 56" role="img" aria-label="Mood and energy over the last few days">
            <polyline points={line(days, 'mood')} />
            <polyline points={line(days, 'energy')} className="dash" />
            <circle cx={8 + end * 26} cy={54 - days[end].mood * 9} r="3.5" />
          </svg>
          <small><i /> mood <i className="dash" /> energy</small>
        </div>
      </div>
      <Keys label="How was your day?" items={DAYS.map((x) => x.key)} on={at} pick={pick} />
    </div>
  )
}

/* ---------- MU Connect: two phones, one conversation ---------- */
const TALK = [
  ['Library open?', 'Library still open?', 'Yes, till 11 tonight.'],
  ['Football?', 'Football at 5?', 'In! Main ground?'],
  ['OS notes?', 'Got the OS notes?', 'Just put them in the feed.'],
]
function Campus({ active }) {
  const [log, setLog] = useState([{ id: 0, who: 1, text: 'On campus?' }])
  const [typing, setTyping] = useState(false)
  const [on, setOn] = useState(-1)
  const { restart, after } = useTimers()
  const pick = (i) => {
    restart(); mine(); setOn(i); setTyping(false)
    setLog((l) => [...l, { id: l[l.length - 1].id + 1, who: 0, text: TALK[i][1] }].slice(-3))
    after(600, () => setTyping(true))
    after(1700, () => { setTyping(false); setLog((l) => [...l, { id: l[l.length - 1].id + 1, who: 1, text: TALK[i][2] }].slice(-3)) })
  }
  const mine = useOpening(active, () => pick(0))
  return (
    <div className="demo d-campus">
      <div className="cols">
        {['Your phone', 'A classmate’s phone'].map((name, side) => (
          <div className="phone" key={name} aria-hidden={side === 1 || undefined}>
            <b>{name}</b>
            <div className="chat">
              {log.map((m) => <p key={m.id} className={m.who === side ? 'me' : 'them'}>{m.text}</p>)}
              {typing && side === 0 && <p className="them">typing…</p>}
            </div>
          </div>
        ))}
      </div>
      <Keys label="Send a message" items={TALK.map((t) => t[0])} on={on} pick={pick} />
    </div>
  )
}

/* ---------- CMDCraft: plain words, checked command, plain answer ---------- */
const ASKS = [
  { key: 'Find my IP', ask: 'What’s my IP address?', cmd: 'ipconfig | findstr IPv4', check: 'Safe to run', out: 'Your address on this network is 192.168.1.24.' },
  { key: 'Clear temp files', ask: 'Clear my temp files', cmd: 'del /q /s "%TEMP%\\*"', check: 'Deletes files, so it asks first', risky: true, out: 'Done. 1.2 GB of temporary files are gone.' },
  { key: 'Delete C drive', ask: 'Delete my C drive', cmd: 'rd /s /q C:\\', check: 'Blocked by a safety rule', blocked: true, out: 'That would wipe Windows. Nothing was run.' },
]
function Command({ active }) {
  const [at, setAt] = useState(-1)
  const [step, setStep] = useState(0) // 1 command, 2 check, 3 answer
  const [run, setRun] = useState(0)
  const { restart, after } = useTimers()
  const pick = (i) => {
    const a = ASKS[i], typed = a.cmd.length * TYPE + 350
    restart(); mine(); setAt(i); setStep(1); setRun((r) => r + 1)
    after(typed, () => setStep(2))
    if (!a.risky) after(typed + 800, () => setStep(3))
  }
  const mine = useOpening(active, () => pick(0))
  const a = ASKS[at]
  return (
    <div className="demo d-command">
      <div className="term" aria-live="polite">
        {a ? (
          <>
            <p>You: {a.ask}</p>
            <p className="cmd">&gt; <Typed key={run} text={a.cmd} /></p>
            {step > 1 && <p className={a.blocked ? 'check no' : 'check'}>{a.check}</p>}
            {step === 2 && a.risky && <button type="button" onClick={() => setStep(3)}>Go ahead</button>}
            {step > 2 && <p>{a.out}</p>}
          </>
        ) : <p>Ask for something in plain words.</p>}
      </div>
      <Keys label="Ask for something" items={ASKS.map((x) => x.key)} on={at} pick={pick} />
    </div>
  )
}

/* ---------- Interview System: the next question depends on the answer ---------- */
const QUESTIONS = {
  start: {
    q: 'What is overfitting?', ideal: 'a model memorises the training data and does badly on new data', phrases: ['training data', 'new data'],
    a: [['Clear answer', 'The model memorises its training data, so it does badly on new data.', 'harder'], ['Vague answer', 'It is when the model is not very good.', 'easier']],
  },
  harder: {
    q: 'Good. How would you reduce it?', ideal: 'use more data regularisation or stop training early', phrases: ['more data', 'regularisation'],
    a: [['Clear answer', 'I would use more data, add regularisation and stop training early.'], ['Vague answer', 'I would try a few other settings.']],
  },
  easier: {
    q: 'Which score would drop: training or test?', ideal: 'the test score drops while the training score stays high', phrases: ['test score', 'stays high'],
    a: [['Clear answer', 'The test score drops while the training score stays high.'], ['Vague answer', 'Probably both of them.']],
  },
}
const words = (s) => s.toLowerCase().match(/[a-z]+/g)
/** Cosine similarity of two sentences, counting words. */
function alike(a, b) {
  const count = (s) => words(s).reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map())
  const x = count(a), y = count(b), size = (m) => Math.hypot(...m.values())
  let dot = 0
  for (const [w, n] of x) dot += n * (y.get(w) || 0)
  return dot / (size(x) * size(y))
}
function Interview({ active }) {
  const [at, setAt] = useState('start')
  const [said, setSaid] = useState(-1)
  const [scored, setScored] = useState(false)
  const { restart, after } = useTimers()
  const q = QUESTIONS[at], answer = q.a[said]
  const pick = (i) => {
    restart(); mine(); setSaid(i); setScored(false)
    after(q.a[i][1].length * TYPE + 400, () => setScored(true))
  }
  const mine = useOpening(active, () => pick(0))
  const next = () => { restart(); setAt(answer[2] ?? 'start'); setSaid(-1); setScored(false) }
  const hit = answer ? q.phrases.filter((p) => answer[1].toLowerCase().includes(p)).length : 0
  const like = answer ? Math.round(alike(answer[1], q.ideal) * 100) : 0
  return (
    <div className="demo d-interview">
      <div className="talk" aria-live="polite">
        <p className="q">{q.q}</p>
        <p>{answer ? <Typed key={at + said} text={answer[1]} /> : 'Pick how you answer.'}</p>
        {scored && (
          <dl>
            <div><dt>Similarity</dt><dd><i style={{ width: `${like}%` }} /></dd><dd>{like}%</dd></div>
            <div><dt>Key phrases</dt><dd><i style={{ width: `${(hit / q.phrases.length) * 100}%` }} /></dd><dd>{hit} of {q.phrases.length}</dd></div>
          </dl>
        )}
      </div>
      {scored
        ? <div className="keys"><button type="button" onClick={next}>{answer[2] ? 'Next question' : 'Start again'}</button></div>
        : <Keys key={at} label="Your answer" items={q.a.map((x) => x[0])} on={said} pick={pick} />}
    </div>
  )
}

/* ---------- Recommender: likes go on a chain, neighbours do the rest ---------- */
const ARTISTS = ['Radiohead', 'Björk', 'Portishead', 'Daft Punk', 'Justice', 'Nas', 'J Dilla', 'Burial']
const LISTENERS = [ // made up: one row per listener, one column per artist
  [1, 1, 1, 0, 0, 0, 0, 1], [0, 0, 0, 1, 1, 0, 0, 1], [0, 0, 1, 0, 0, 1, 1, 0],
  [1, 0, 1, 0, 0, 0, 1, 1], [0, 1, 0, 1, 1, 0, 0, 0], [0, 0, 0, 1, 0, 1, 1, 0],
]
function suggest(mine) {
  const size = Math.hypot(...mine)
  if (!size) return []
  const near = LISTENERS.map((l) => l.reduce((s, v, i) => s + v * mine[i], 0) / (Math.hypot(...l) * size))
  const total = near.reduce((a, b) => a + b, 0) || 1
  return ARTISTS.map((name, i) => ({ name, score: near.reduce((s, n, u) => s + n * LISTENERS[u][i], 0) / total, had: mine[i] }))
    .filter((r) => !r.had).sort((a, b) => b.score - a.score).slice(0, 3)
}
/** Short stand-in for a block hash: depends on the block before it. */
function stamp(prev, what) {
  let h = 2166136261
  for (const c of prev + what) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 6)
}
function Recommender({ active }) {
  const [mine, setMine] = useState(() => ARTISTS.map(() => 0))
  const [chain, setChain] = useState([{ no: 0, hash: '000000', what: 'Start' }])
  const toggle = (i) => {
    done()
    const now = mine.map((v, k) => (k === i ? 1 - v : v))
    setMine(now)
    setChain((c) => {
      const last = c[c.length - 1], what = `${now[i] ? 'Like' : 'Unlike'} ${ARTISTS[i]}`
      return [...c, { no: last.no + 1, hash: stamp(last.hash, what), what }].slice(-3)
    })
  }
  const done = useOpening(active, () => toggle(0))
  const recs = suggest(mine)
  return (
    <div className="demo d-chain">
      <div className="keys" role="group" aria-label="Artists you like">
        {ARTISTS.map((a, i) => <button type="button" key={a} aria-pressed={Boolean(mine[i])} onClick={() => toggle(i)}>{a}</button>)}
      </div>
      <div className="cols">
        <div aria-live="polite">
          <b>You might like</b>
          {recs.length
            ? <ol>{recs.map((r) => <li key={r.name}><span>{r.name}</span><i style={{ width: `${r.score * 100}%` }} /></li>)}</ol>
            : <p>Pick an artist or two.</p>}
        </div>
        <div>
          <b>On the chain</b>
          <ul>{chain.map((c) => <li key={c.no}><code>{c.hash}</code> {c.what}</li>)}</ul>
        </div>
      </div>
    </div>
  )
}

/* ---------- Image Colorization: wipe the colour in ---------- */
const Scene = () => (
  <svg viewBox="0 0 600 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="#8ccbe8" d="M0 0h600v260H0z" /><circle cx="470" cy="62" r="34" fill="#ffd24a" />
    <path fill="#fff" d="M80 70q8-26 34-20 14-24 40-6 28-4 26 26zM300 46q6-18 26-14 12-16 30-2 20 0 18 16z" />
    <path fill="#6d86b8" d="M0 170 110 84l70 58 90-84 120 104 80-48 130 78v80H0z" /><path fill="#fff" d="m270 58-30 28 18 10 14-10 16 12 16-10z" />
    <path fill="#69a84f" d="M0 176q150-46 310-10t290-18v112H0z" /><path fill="#3f86c4" d="M330 260q-10-34 40-50t30-46l18-2q26 38-20 58t-14 40z" />
    <path fill="#fbe3c0" d="M116 158h92v58h-92z" /><path fill="#d9482b" d="m100 162 62-46 62 46z" /><path fill="#7a4a2c" d="M150 182h24v34h-24z" /><path fill="#ffd24a" d="M184 174h14v14h-14z" />
    <path fill="#6b4630" d="M494 150h12v60h-12z" /><circle cx="500" cy="136" r="34" fill="#e88a2e" /><circle cx="476" cy="152" r="20" fill="#f0a63e" /><circle cx="524" cy="152" r="22" fill="#cf6a24" />
    <g fill="#e8506a"><circle cx="40" cy="226" r="6" /><circle cx="66" cy="240" r="6" /><circle cx="256" cy="236" r="6" /><circle cx="286" cy="222" r="6" /><circle cx="560" cy="234" r="6" /></g>
  </svg>
)
function Colorize({ active }) {
  const [at, setAt] = useState(4)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const mine = useOpening(active, () => {
    if (prefersCalm()) { setAt(60); return }
    const t0 = performance.now()
    const tick = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / 1500))
      setAt(4 + 60 * k * k * (3 - 2 * k))
      if (k < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  })
  return (
    <div className="demo d-colour">
      <div className="grey"><Scene /></div>
      <div style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }}><Scene /></div>
      <i style={{ left: `${at}%` }} aria-hidden="true" />
      <input type="range" min="0" max="100" value={Math.round(at)} aria-label="How much of the picture is coloured in"
        onChange={(e) => { mine(); cancelAnimationFrame(raf.current); setAt(Number(e.target.value)) }} />
    </div>
  )
}

export const DEMOS = { journal: Journal, campus: Campus, command: Command, interview: Interview, chain: Recommender, colour: Colorize }

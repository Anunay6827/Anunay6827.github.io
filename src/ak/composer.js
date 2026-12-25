/*
  Writes and plays the tunes of the "Made for You" record. This part is music
  rules and dice, not AI: src/ak/taste.js decides what kind of tune to write.
*/

const hz = (m) => 440 * 2 ** ((m - 69) / 12)
export const BARS = 16
const STEPS = 16 // per bar

/* ---------- writing ---------- */

const m7 = [3, 7, 10], M7 = [4, 7, 11], D7 = [4, 7, 10], SUS = [5, 7, 10], ADD = [4, 7, 9]
// Four-bar chord loops, as [root above the key, notes above the root]. The bass has the root.
const LOOPS = {
  moody: [
    [[0, m7], [8, M7], [3, M7], [10, D7]], [[0, m7], [5, m7], [8, M7], [10, ADD]],
    [[0, m7], [10, ADD], [8, M7], [7, m7]], [[5, m7], [7, m7], [0, m7], [0, m7]],
  ],
  wistful: [
    [[2, m7], [7, D7], [0, M7], [9, m7]], [[5, M7], [4, m7], [9, m7], [7, SUS]],
    [[9, m7], [5, M7], [0, M7], [7, SUS]], [[5, M7], [7, ADD], [4, m7], [9, m7]],
  ],
  cheerful: [
    [[0, ADD], [9, m7], [5, M7], [7, D7]], [[0, ADD], [5, ADD], [0, ADD], [7, D7]],
    [[0, M7], [4, m7], [5, ADD], [7, SUS]], [[0, ADD], [7, ADD], [9, m7], [5, ADD]],
  ],
}

/** Turns a wish ({ traits, lead }) into a score: a list of notes per bar, in steps. */
export function compose({ traits, lead }, random = Math.random) {
  const [tempo, mood, busy, beat, swing, bright] = traits
  const pick = (a) => a[Math.floor(random() * a.length)]
  const chance = (p) => random() < p
  const bpm = Math.round(64 * (148 / 64) ** tempo)
  const feel = mood + (random() - 0.5) * 0.12
  const scale = feel < 0.36 ? 'moody' : feel < 0.64 ? 'wistful' : 'cheerful'
  const key = Math.floor(random() * 12)
  const steps = scale === 'moody' ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]
  const first = pick(LOOPS[scale]), second = pick(LOOPS[scale].filter((l) => l !== first))
  const loops = [first, first, second, first]

  // Chords: move each voice as little as possible from the chord before.
  let near = [57, 61, 65]
  const chords = Array.from({ length: BARS }, (_, bar) => {
    const [root, notes] = loops[bar >> 2][bar % 4]
    const pcs = notes.map((n) => (key + root + n) % 12)
    let best = null, least = Infinity
    for (let turn = 0; turn < 3; turn++) for (const base of [48, 60]) {
      const v = []
      for (let i = 0; i < 3; i++) { let n = base + pcs[(i + turn) % 3]; while (v.length && n <= v[v.length - 1]) n += 12; v.push(n) }
      const cost = v.reduce((s, n, i) => s + Math.abs(n - near[i]) + Math.abs(n - (57 + i * 4)) * 0.35, 0)
      if (cost < least) { least = cost; best = v }
    }
    near = best
    const low = (key + root) % 12
    return { pcs, voicing: best, bass: low < 4 ? 36 + low : 24 + low }
  })

  // Melody: a two-bar idea, answered, contrasted, and brought back.
  const home = 71 + Math.round(bright * 7)
  const idea = (count) => {
    const weight = (s) => (s % 8 === 0 ? 1 : s % 4 === 0 ? 0.75 : s % 2 === 0 ? 0.55 : 0.06 + swing * 0.22 + busy * 0.12)
    const spots = Array.from({ length: 26 }, (_, s) => [s, weight(s) * (0.35 + random())]).sort((a, b) => b[1] - a[1]).slice(0, count).map(([s]) => s).sort((a, b) => a - b)
    let h = pick([-2, 0, 3])
    return spots.map((at, i) => {
      if (i) h += pick([-5, -3, -2, -2, 2, 2, 3, 4]) - h * 0.22 // wander, but lean back home
      return { at, h }
    })
  }
  const count = Math.round(4 + busy * 9)
  const A = idea(count)
  A[0].at = Math.min(A[0].at, 2) // open with the melody: people decide quickly
  const B = idea(Math.max(3, count + pick([-2, 0, 1]))).map((n) => ({ ...n, h: n.h + 3 }))
  const answer = A.map((n, i) => (i > A.length * 0.55 ? { ...n, h: n.h + pick([-4, -2, 2]) } : n))
  const plan = [A, answer, A, answer, B, B, A, answer]
  const tune = []
  plan.forEach((phrase, p) => {
    let last = null
    phrase.forEach((n, i) => {
      const at = p * 32 + n.at, chord = chords[at >> 4], end = i === phrase.length - 1
      const next = end ? 32 : phrase[i + 1].at
      const strong = end || n.at % 8 === 0 || next - n.at >= 4
      // Never sit a semitone above a chord note: that is what makes random tunes sound wrong.
      const fits = (m) => {
        const pc = m % 12
        if (chord.pcs.includes((pc + 11) % 12)) return false
        return chord.pcs.includes(pc) || (!strong && steps.some((s) => (key + s) % 12 === pc))
      }
      let best = home, least = Infinity
      for (let m = home - 12; m <= home + 13; m++) {
        if (!fits(m)) continue
        const cost = Math.abs(m - home - n.h) + (m === last ? 1.6 : 0) + (last !== null && Math.abs(m - last) > 7 ? 2 : 0)
        if (cost < least) { least = cost; best = m }
      }
      last = best
      tune.push({ at, m: best, d: Math.min(end ? 7 : 6, next - n.at) * 0.95, v: n.at % 8 === 0 ? 1 : 0.84 })
    })
  })

  // The way the band plays: fixed for the whole tune.
  const comp = busy < 0.38 ? 'held' : busy < 0.68 ? pick(['stabs', 'held', 'broken']) : pick(['stabs', 'broken'])
  const stabs = pick([[0, 6, 10], [2, 6, 12], [0, 3, 10], [2, 5, 10, 13]])
  const walk = busy < 0.35 ? [[0, 0, 7], [10, 7, 5]] : busy < 0.7 ? [[0, 0, 5], [6, 0, 2], [8, 7, 4], [14, 12, 2]] : [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, s % 4 ? 12 : s === 12 ? 7 : 0, 1.7])
  const kicks = beat < 0.25 ? [] : beat < 0.5 ? [0, 10] : beat < 0.78 ? pick([[0, 7, 10], [0, 6, 8]]) : [0, 4, 8, 12]
  const hatEvery = busy > 0.6 || swing > 0.55 ? 1 : 2

  const bars = chords.map((c, bar) => {
    const notes = []
    const add = (kind, at, more) => notes.push({ kind, at, ...more, v: (more?.v ?? 1) * (0.92 + random() * 0.16) })
    if (comp === 'held') { add('keys', 0, { ms: c.voicing, d: 13 }); if (busy > 0.2) add('keys', 10, { ms: c.voicing, d: 5, v: 0.6 }) }
    if (comp === 'stabs') for (const s of stabs) add('keys', s, { ms: c.voicing, d: 1.8, v: 0.95 })
    if (comp === 'broken') for (let s = 0; s < 16; s += 2) add('keys', s, { ms: [c.voicing[[0, 1, 2, 1][(s / 2) % 4]] + (s % 8 === 4 ? 12 : 0)], d: 3, v: 1.25 })
    for (const [s, up, d] of walk) add('bass', s, { m: c.bass + up, d })
    for (const s of kicks) add('kick', s, { v: (s ? 0.75 : 1) * (0.5 + beat * 0.5) })
    if (beat > 0.3) for (const s of [4, 12]) add('snare', s, { v: 0.3 + beat * 0.7 })
    if (beat > 0.45 && bar % 8 === 7) for (const s of [13, 14, 15]) add('snare', s, { v: 0.3 + (s - 13) * 0.12 })
    if (beat > 0.12 || swing > 0.6) for (let s = 0; s < 16; s += hatEvery) add('hat', s, { v: s % 4 === 2 ? 1 : s % 2 ? 0.4 : 0.55 })
    for (const n of tune) if (n.at >> 4 === bar) add('lead', n.at % 16, { m: n.m, d: n.d, v: n.v })
    return notes
  })
  const step = 60 / bpm / 4
  // Swing: quick tunes lean on the eighths, slow ones on the sixteenths.
  const pair = bpm > 104 ? 4 : 2, long = 0.5 + swing * 0.17
  const bend = (s) => { const x = (s % pair) / pair; return s - (s % pair) + pair * (x < 0.5 ? x * 2 * long : long + (x - 0.5) * 2 * (1 - long)) }
  return { bpm, scale, key, comp, chords, tune, bars, step, length: STEPS * step, time: (s) => bend(s) * step, lead, bright }
}

/* ---------- playing ---------- */

/** A small band that plays into `out`. */
export function band(c, out, { lead, bright, step }) {
  const hiss = c.createBuffer(1, c.sampleRate, c.sampleRate), d = hiss.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const open = 0.6 + bright * 0.9 // how far the filters open
  const env = (t, peak, decay, attack = 0.004) => {
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    g.connect(out)
    return g
  }
  // Holds its level, then lets go: for wind-like sounds.
  const hold = (t, peak, len, attack) => {
    const g = c.createGain(), full = t + Math.min(attack, len * 0.4)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, full)
    g.gain.linearRampToValueAtTime(peak * 0.75, t + len)
    g.gain.linearRampToValueAtTime(0.0001, t + len + 0.08)
    g.connect(out)
    return g
  }
  const osc = (type, f, t, len, to, detune = 0) => {
    const o = c.createOscillator()
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune
    o.connect(to); o.start(t); o.stop(t + len)
    return o
  }
  const filter = (type, f, to, q = 0.7) => {
    const n = c.createBiquadFilter()
    n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to)
    return n
  }
  const burst = (t, len, to) => { const s = c.createBufferSource(); s.buffer = hiss; s.connect(to); s.start(t, 0, len) }
  const leads = [
    (t, m, len, v) => { // flute
      const g = hold(t, 0.07 * v, len, 0.05), o = osc('sine', hz(m), t, len + 0.1, g); osc('triangle', hz(m), t, len + 0.1, filter('lowpass', 1800 * open, g), 5)
      if (len > 0.35) { const w = c.createOscillator(), a = c.createGain(); w.frequency.value = 5; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(9, t + 0.35); w.connect(a).connect(o.detune); w.start(t); w.stop(t + len + 0.1) }
      burst(t, 0.05, filter('bandpass', 2200, env(t, 0.03 * v, 0.05)))
    },
    (t, m, len, v) => osc('square', hz(m), t, len + 0.1, filter('lowpass', 2600 * open, hold(t, 0.075 * v, len * 0.8, 0.004))), // arcade beeps
    (t, m, len, v) => { // bells
      for (const [r, a, k] of [[1, 0.17, 1.3], [2.76, 0.06, 0.5], [5.4, 0.025, 0.2]]) osc('sine', hz(m) * r, t, k + 0.1, env(t, a * v, k))
    },
    (t, m, len, v) => { // plucked strings
      const f = filter('lowpass', 3200 * open, env(t, 0.19 * v, 0.55), 1.5)
      f.frequency.setValueAtTime(3200 * open, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.3)
      osc('sawtooth', hz(m), t, 0.65, f); osc('triangle', hz(m), t, 0.65, f, 4)
    },
  ]
  const play = {
    lead: (t, n) => leads[lead](t, n.m, n.d * step, n.v),
    keys: (t, n) => {
      const f = filter('lowpass', 1300 * open, n.d > 4 ? hold(t, 0.045 * n.v, n.d * step, 0.03) : env(t, 0.075 * n.v, Math.max(0.3, n.d * step), 0.012))
      for (const m of n.ms) { osc('triangle', hz(m), t, Math.max(0.35, n.d * step + 0.1), f, -5); osc('sine', hz(m), t, Math.max(0.35, n.d * step + 0.1), f, 6) }
    },
    // The gramophone has no deep bass, so the octave above helps it come through.
    bass: (t, n) => { const f = filter('lowpass', 700, env(t, 0.3 * n.v, n.d * step + 0.1, 0.01)); osc('triangle', hz(n.m), t, n.d * step + 0.15, f); osc('triangle', hz(n.m + 12), t, n.d * step + 0.15, f) },
    kick: (t, n) => osc('sine', 140, t, 0.34, env(t, 0.6 * n.v, 0.3)).frequency.exponentialRampToValueAtTime(44, t + 0.1),
    snare: (t, n) => { burst(t, 0.2, filter('bandpass', 1900, env(t, 0.26 * n.v, 0.16))); osc('triangle', 190, t, 0.1, env(t, 0.13 * n.v, 0.08)) },
    hat: (t, n) => burst(t, 0.06, filter('highpass', 6500, env(t, 0.07 * n.v, 0.04, 0.001))),
  }
  return (notes, score, start) => { for (const n of notes) play[n.kind](start + score.time(n.at), n) }
}

/** Evens out loud and quiet tunes. Returns the node the band should play into. */
export function desk(c, to) {
  const even = c.createDynamicsCompressor(), level = c.createGain()
  even.threshold.value = -26; even.ratio.value = 5; even.attack.value = 0.004; even.release.value = 0.14; level.gain.value = 0.58
  even.connect(level).connect(to)
  return { input: even, level: level.gain }
}

/*
  The scores of the three built-in tunes. The site does not load this file: it
  plays the recordings in src/ak/assets (rooftop, coin and midnight .mp3).
  To change a tune, call renderTune(name) in a browser, then save the second
  half of the buffer plus 0.3 s of its own start, so that it loops cleanly.
*/

const rendered = new Map()

function noise(c, seconds, fn = () => Math.random() * 2 - 1) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = fn(i)
  return b
}

/* ---------- instruments ---------- */

const hz = (m) => 440 * 2 ** ((m - 69) / 12)

function band(c, out) {
  const hiss = noise(c, 1)
  const env = (t, peak, decay, attack = 0.004) => {
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    g.connect(out)
    return g
  }
  const osc = (type, f, t, d, to, detune = 0) => {
    const o = c.createOscillator()
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune
    o.connect(to); o.start(t); o.stop(t + d)
    return o
  }
  const filter = (type, f, to, q = 0.7) => {
    const n = c.createBiquadFilter()
    n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to)
    return n
  }
  const burst = (t, d, to) => { const s = c.createBufferSource(); s.buffer = hiss; s.connect(to); s.start(t, 0, d) }
  return {
    kick: (t, v = 0.7) => osc('sine', 140, t, 0.34, env(t, v, 0.3)).frequency.exponentialRampToValueAtTime(44, t + 0.1),
    snare: (t, v = 0.3) => { const g = env(t, v, 0.16); burst(t, 0.2, filter('bandpass', 1900, g)); osc('triangle', 190, t, 0.1, env(t, v * 0.5, 0.08)) },
    hat: (t, v = 0.08, d = 0.04) => burst(t, d + 0.02, filter('highpass', 7500, env(t, v, d, 0.001))),
    bass: (t, m, d, v = 0.34) => osc('triangle', hz(m), t, d + 0.05, filter('lowpass', 520, env(t, v, d, 0.01))),
    keys: (t, ms, d, v = 0.09) => {
      const f = filter('lowpass', 1500, env(t, v, d, 0.015))
      for (const m of ms) { osc('triangle', hz(m), t, d + 0.05, f, -5); osc('sine', hz(m), t, d + 0.05, f, 6) }
    },
    pulse: (t, m, d, v = 0.07) => osc('square', hz(m), t, d + 0.05, filter('lowpass', 3400, env(t, v, d))),
    lead: (t, m, d, v = 0.12) => { const f = filter('lowpass', 2200, env(t, v, d, 0.02)); osc('sine', hz(m), t, d + 0.05, f); osc('triangle', hz(m), t, d + 0.05, f, 7) },
  }
}

/* ---------- scores: (instrument band, time of step n, seconds per step) ---------- */

const TUNES = {
  // Slow, swung, a bit sleepy
  rooftop: { bpm: 78, bars: 8, swing: 0.3, play(b, at, s) {
    const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59], [53, 57, 60, 64], [52, 56, 59, 62], [57, 60, 64, 67], [55, 59, 62, 65]]
    const roots = [41, 40, 38, 36, 41, 40, 45, 43]
    const tune = { 4: 72, 7: 69, 10: 67, 20: 67, 23: 71, 26: 69, 36: 65, 38: 69, 42: 72, 52: 71, 55: 67, 68: 76, 71: 72, 74: 69, 84: 68, 87: 71, 90: 74, 100: 72, 103: 76, 106: 72, 116: 71, 119: 69, 122: 67 }
    chords.forEach((c, bar) => {
      const o = bar * 16
      b.keys(at(o), c, s * 9); b.keys(at(o + 10), c, s * 5, 0.06)
      b.bass(at(o), roots[bar], s * 5); b.bass(at(o + 7), roots[bar], s * 2, 0.24); b.bass(at(o + 10), roots[bar] + 7, s * 4, 0.26)
      for (const k of [0, 7, 10]) b.kick(at(o + k), k ? 0.45 : 0.65)
      for (const k of [4, 12]) b.snare(at(o + k), 0.2)
      for (let k = 0; k < 16; k += 2) b.hat(at(o + k), k % 4 ? 0.06 : 0.035)
    })
    for (const [k, m] of Object.entries(tune)) b.lead(at(+k), m, s * 3.4)
  } },
  // Bright chip tune for the arcade
  coin: { bpm: 142, bars: 8, swing: 0, play(b, at, s) {
    const chords = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62], [53, 57, 60], [55, 59, 62]]
    const tune = [[0, 79], [3, 76], [6, 72], [8, 74], [10, 76], [12, 74], [16, 71], [19, 74], [22, 79], [28, 77], [32, 76], [35, 72], [38, 69], [40, 71], [42, 72], [44, 76], [48, 77], [51, 76], [54, 72], [60, 74],
      [64, 79], [67, 76], [70, 84], [72, 83], [74, 79], [76, 76], [80, 74], [83, 79], [86, 83], [92, 81], [96, 81], [98, 79], [100, 77], [102, 76], [104, 77], [108, 81], [112, 83], [114, 79], [116, 74], [118, 79], [120, 83], [124, 86]]
    chords.forEach((c, bar) => {
      const o = bar * 16
      for (let k = 0; k < 16; k++) b.pulse(at(o + k), c[k % 3] + (k % 6 > 2 ? 12 : 0), s * 0.8, 0.028)
      for (let k = 0; k < 16; k += 2) b.bass(at(o + k), c[0] - 24 + (k % 4 ? 12 : 0), s * 1.6, 0.3)
      for (const k of [0, 4, 8, 12]) b.kick(at(o + k), 0.5)
      for (const k of [4, 12]) b.snare(at(o + k), 0.2)
      for (let k = 2; k < 16; k += 4) b.hat(at(o + k), 0.07)
    })
    for (const [k, m] of tune) b.pulse(at(k), m, s * 2, 0.075)
  } },
  // Late-night groove
  midnight: { bpm: 108, bars: 8, swing: 0.12, play(b, at, s) {
    const chords = [[57, 60, 64, 67], [57, 60, 64, 67], [54, 60, 62, 64], [54, 60, 62, 64], [53, 57, 60, 64], [53, 57, 60, 64], [52, 56, 59, 62], [52, 56, 62, 65]]
    const roots = [33, 33, 38, 38, 41, 41, 40, 40]
    const tune = [[2, 76], [5, 74], [8, 72], [11, 69], [18, 72], [21, 74], [24, 76], [34, 78], [37, 76], [40, 74], [43, 69], [50, 72], [54, 74], [66, 76], [69, 79], [72, 76], [75, 72], [82, 69], [85, 72], [88, 76], [98, 80], [101, 77], [104, 76], [107, 74], [114, 71], [117, 74], [120, 77], [124, 76]]
    chords.forEach((c, bar) => {
      const o = bar * 16, r = roots[bar]
      for (const k of [2, 5, 10, 13]) b.keys(at(o + k), c, s * 1.5, 0.085)
      for (const [k, m, d] of [[0, r, 2], [3, r, 1], [6, r + 12, 1], [8, r, 2], [11, r + 7, 1], [14, r + 10, 1.5]]) b.bass(at(o + k), m, s * d, 0.4)
      for (const k of [0, 6, 8]) b.kick(at(o + k), k === 6 ? 0.4 : 0.62)
      for (const k of [4, 12]) b.snare(at(o + k), 0.26)
      for (let k = 0; k < 16; k++) b.hat(at(o + k), k % 4 === 2 ? 0.075 : 0.03, k % 4 === 2 ? 0.09 : 0.03)
    })
    for (const [k, m] of tune) b.lead(at(k), m, s * 2.6, 0.11)
  } },
}

/** Renders two passes and loops the second, so echoes of the end reach the start. */
export function renderTune(name) {
  if (!rendered.has(name)) {
    const t = TUNES[name], step = 60 / t.bpm / 4, len = t.bars * 16 * step, rate = 44100
    const c = new OfflineAudioContext(1, Math.ceil(rate * len * 2), rate)
    // Even out the drums, then bring the whole mix up.
    const out = c.createDynamicsCompressor(), level = c.createGain()
    out.threshold.value = -26; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.14
    level.gain.value = 0.98
    out.connect(level).connect(c.destination)
    const b = band(c, out)
    for (const pass of [0, 1]) t.play(b, (n) => pass * len + (n + (n % 2 ? t.swing : 0)) * step, step)
    rendered.set(name, c.startRendering().then((buffer) => ({ buffer, len })))
  }
  return rendered.get(name)
}

import { records } from '../content.js'
import { fromPublic } from '../fromPublic.js'
import { BARS, band, compose, desk } from './composer.js'
import { Taste } from './taste.js'
import mewUrl from './assets/mew.mp3'
import rooftopUrl from './assets/rooftop.mp3'
import coinUrl from './assets/coin.mp3'
import midnightUrl from './assets/midnight.mp3'

/*
  All sound on the building side. Nothing plays until someone clicks.
  Records with a `tune` loop one of the built-in tunes. Records with a `src`
  play that audio file. The `live` record is composed as it plays, to the taste
  of whoever is listening (see taste.js and composer.js).
*/

let ctx, master, music, analyser, bins, crackle
const loaded = new Map()
const state = { index: 0, playing: false, started: false, error: false, ai: null }
let snapshot = { ...state }
const listeners = new Set()
const publish = (patch) => { Object.assign(state, patch); snapshot = { ...state }; listeners.forEach((f) => f()) }

function noise(c, seconds, fn = () => Math.random() * 2 - 1) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = fn(i)
  return b
}

const VOLUME = 0.22 // how loud the records are
const CIRCLE = 16 // seconds for the music to go once around you

/**
  Old record player across the room: small horn, slight wobble, echo. The sound
  also drifts in a slow circle around the listener (best on headphones).
*/
function gramophone(c, input) {
  const node = (make, set) => Object.assign(c[make](), set)
  const eq = (type, f, q, gain = 0) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = gain; return n }
  const gain = (v) => { const n = c.createGain(); n.gain.value = v; return n }
  const mono = node('createGain', { channelCount: 1, channelCountMode: 'explicit' })
  // A record that is not quite centred: the pitch drifts once per turn (33 rpm).
  const wobble = c.createDelay(0.1), turn = c.createOscillator(), drift = gain(0.0009)
  wobble.delayTime.value = 0.02; turn.frequency.value = 0.555
  turn.connect(drift).connect(wobble.delayTime); turn.start()
  // The horn: no deep bass, no sparkle, a honk in the middle, a little grit.
  const grit = node('createWaveShaper', { oversample: '2x', curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.8) / Math.tanh(1.8)) })
  const horn = [eq('highpass', 260, 0.7), eq('highpass', 200, 0.7), eq('peaking', 1100, 0.9, 5), grit, eq('lowpass', 2900, 0.7), eq('lowpass', 3600, 0.6)]
  const end = [input, mono, wobble, ...horn].reduce((a, b) => a.connect(b))
  // The room: the echo stays put while the player moves around in it.
  const size = 1.5, tail = c.createBuffer(2, c.sampleRate * size, c.sampleRate)
  for (const side of [0, 1]) {
    const d = tail.getChannelData(side)
    let soft = 0
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length
      soft += (Math.random() * 2 - 1 - soft) * (0.5 - 0.38 * t) // walls dull the echo over time
      d[i] = soft * (1 - t) ** 3.2
    }
  }
  const room = node('createConvolver', { buffer: tail }), late = c.createDelay(0.1), out = gain(VOLUME)
  late.delayTime.value = 0.022
  // The circle: two slow waves a quarter turn apart steer a 3D panner.
  const place = node('createPanner', { panningModel: 'HRTF', distanceModel: 'linear', refDistance: 10, maxDistance: 20 })
  const wave = (real, imag) => { const o = c.createOscillator(); o.setPeriodicWave(c.createPeriodicWave([0, real], [0, imag], { disableNormalization: true })); o.frequency.value = 1 / CIRCLE; return o }
  for (const [o, axis] of [[wave(0, 1), place.positionX], [wave(-1, 0), place.positionZ]]) { o.connect(gain(2)).connect(axis); o.start() }
  end.connect(place).connect(gain(0.6)).connect(out)
  end.connect(late).connect(room).connect(gain(0.3)).connect(out)
  return out
}

function wake() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain(); master.gain.value = 0.8
    const limit = ctx.createDynamicsCompressor()
    master.connect(limit).connect(ctx.destination)
    music = ctx.createGain()
    analyser = ctx.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.6
    bins = new Uint8Array(analyser.frequencyBinCount)
    music.connect(analyser) // the speaker in the building moves to the full sound
    gramophone(ctx, music).connect(master)
    crackle = noise(ctx, 4, () => (Math.random() < 0.00022 ? (Math.random() * 2 - 1) * 0.5 : (Math.random() * 2 - 1) * 0.004))
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

/* ---------- the built-in tunes ---------- */

const hz = (m) => 440 * 2 ** ((m - 69) / 12)

// Recorded from the scores in tools/tunes.js. `len` is one loop in seconds; each
// file runs a little longer, so the loop can start past the MP3's silent lead-in.
// `like` describes the tune to the model that learns, in the terms of taste.js.
const TUNES = {
  rooftop: { url: rooftopUrl, len: 8 * 240 / 78, like: { traits: [0.24, 0.5, 0.3, 0.4, 0.88, 0.3], lead: 0 } },
  coin: { url: coinUrl, len: 8 * 240 / 142, like: { traits: [0.95, 0.95, 0.9, 0.8, 0, 0.9], lead: 1 } },
  midnight: { url: midnightUrl, len: 8 * 240 / 108, like: { traits: [0.62, 0.25, 0.7, 0.75, 0.35, 0.5], lead: 0 } },
}
const LEAD = 0.1

function loadTune(name) {
  if (!loaded.has(name)) {
    const get = fetch(TUNES[name].url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))
    get.catch(() => loaded.delete(name)) // try again next time
    loaded.set(name, get)
  }
  return loaded.get(name)
}

/* ---------- the player ---------- */

let deck = null // whatever is on the platter right now
let ticket = 0
let average = 0.5

function lift() {
  ticket++
  if (!deck) return
  deck.stop()
  deck = null
}

/* ---------- the record that learns ---------- */

const SAVED = 'ak-taste' // the visitor's choices, kept in their own browser only
const AHEAD = 2.5 // seconds of music scheduled in advance
const CARD_AFTER = 4 // seconds of the first tune before the AI introduces itself

function remembered() {
  try { return JSON.parse(localStorage.getItem(SAVED)) ?? [] } catch { return [] }
}
const live = { taste: null, tune: null, score: null, number: 0 }
let kept = false // the tune playing now
let introduced = false

const taste = () => (live.taste ??= new Taste(remembered()))
/** What the model is told about the record that is on, or nothing for songs it knows nothing about. */
const current = () => (records[state.index].live ? live.tune : TUNES[records[state.index].tune]?.like)

function writeOne() {
  live.tune = taste().propose(live.tune)
  live.score = compose(live.tune)
  kept = false
  live.number++
}
const report = () => (introduced && current() ? { composed: !!records[state.index].live, number: live.number, kept, beliefs: taste().beliefs() } : null)

function judge(liked) {
  taste().learn(current(), liked, records[state.index].tune)
  try { localStorage.setItem(SAVED, JSON.stringify(live.taste.choices)) } catch { /* private window: just forget */ }
}

/** Plays the current tune bar by bar. It repeats until skipped, or moves on by itself a little after being kept. */
function perform(mine) {
  const { score } = live, { input, level } = desk(ctx, music), play = band(ctx, input, score)
  const begin = ctx.currentTime + 0.35
  let bar = 0, at = begin, leave = null, timer = null
  const pump = () => {
    while (at < ctx.currentTime + AHEAD) {
      if (kept) leave ??= Math.ceil((bar + 3) / 8) * 8
      if (bar === leave) {
        clearInterval(timer)
        timer = setTimeout(() => { if (mine === ticket) another() }, Math.max(0, at - ctx.currentTime) * 1000)
        return
      }
      at = Math.max(at, ctx.currentTime + 0.05) // the tab was asleep
      play(score.bars[bar % BARS], score, at)
      at += score.length
      bar++
    }
  }
  timer = setInterval(pump, 400)
  pump()
  return {
    heard: () => ctx.currentTime - begin,
    stop: () => {
      clearInterval(timer); clearTimeout(timer)
      level.setTargetAtTime(0, ctx.currentTime, 0.05)
      setTimeout(() => input.disconnect(), 500)
    },
  }
}

function another() { writeOne(); return drop(state.index) }

/** A built-in tune that was kept plays to the end of its loop, then makes way for the next record. */
function moveOn(mine) {
  const { len } = TUNES[records[state.index].tune], left = len - deck.at()
  setTimeout(() => { if (mine === ticket) player.next() }, (left < 8 ? left + len : left) * 1000)
}

/* ---------- the needle ---------- */

async function drop(index, resumeAt = 0) {
  wake()
  lift()
  const mine = ticket, rec = records[index]
  if (rec.live && !live.score) writeOne()
  if (rec.live) introduced = true
  state.index = index
  publish({ playing: true, started: true, error: false, ai: report() })
  if (!introduced) setTimeout(() => { if (mine === ticket) { introduced = true; publish({ ai: report() }) } }, CARD_AFTER * 1000)
  music.gain.cancelScheduledValues(ctx.currentTime)
  music.gain.setValueAtTime(1, ctx.currentTime)
  const dust = ctx.createBufferSource()
  dust.buffer = crackle; dust.loop = true; dust.connect(music); dust.start()
  deck = { stop: () => dust.stop(), at: () => resumeAt, slow: () => {} }
  try {
    if (rec.live) {
      const take = perform(mine)
      deck = { stop: () => { dust.stop(); take.stop() }, at: () => 0, slow: () => {}, heard: take.heard }
    } else if (rec.src) {
      const el = new Audio(fromPublic(rec.src))
      const level = ctx.createGain()
      level.gain.value = rec.gain ?? 1
      ctx.createMediaElementSource(el).connect(level).connect(music)
      el.currentTime = resumeAt
      el.onended = () => { if (mine === ticket) player.next() }
      deck = { stop: () => { dust.stop(); el.pause() }, at: () => el.currentTime, slow: () => {} }
      await el.play()
    } else {
      const buffer = await loadTune(rec.tune), { len } = TUNES[rec.tune]
      if (mine !== ticket) return
      const s = ctx.createBufferSource()
      Object.assign(s, { buffer, loop: true, loopStart: LEAD, loopEnd: LEAD + len })
      s.connect(music)
      const begin = ctx.currentTime + (resumeAt ? 0 : 0.35) // the needle's run-in
      s.start(begin, LEAD + (resumeAt % len))
      deck = {
        stop: () => { dust.stop(); s.stop() },
        heard: () => ctx.currentTime - begin,
        at: () => (resumeAt + Math.max(0, ctx.currentTime - begin)) % len,
        slow: (t) => s.playbackRate.exponentialRampToValueAtTime(0.05, ctx.currentTime + t),
      }
      if (kept) moveOn(mine)
      const after = records[(index + 1) % records.length].tune
      if (after) loadTune(after).catch(() => {}) // so the next record starts at once
    }
  } catch (err) {
    if (mine !== ticket) return // changed or paused before it could start
    console.warn('Could not play', rec.title, err)
    lift()
    publish({ playing: false, error: true })
  }
}

let heldAt = 0
export const player = {
  subscribe: (f) => { listeners.add(f); return () => listeners.delete(f) },
  get: () => snapshot,
  next: (dir = 1) => { heldAt = 0; kept = false; live.score = null; return drop((state.index + dir + records.length) % records.length) },
  play: () => drop(state.index, heldAt),
  pause: () => { if (!state.playing) return; heldAt = deck?.at() ?? 0; lift(); publish({ playing: false }) },
  toggle: () => (state.playing ? player.pause() : player.play()),
  /** Keep: more like this. The tune plays on for a bit, then the next one starts. */
  keep: () => {
    if (!state.ai || kept) return
    judge(true)
    kept = true
    publish({ ai: report() })
    if (!records[state.index].live && deck?.heard) moveOn(ticket)
  },
  /** Less like this. A tune that was kept, or barely started, is not held against it. */
  skip: () => {
    if (!state.ai) return
    if (!kept && !(deck?.heard?.() < 1.5)) judge(false)
    if (records[state.index].live) another()
    else player.next()
  },
  forget: () => {
    try { localStorage.removeItem(SAVED) } catch { /* nothing saved */ }
    Object.assign(live, { taste: new Taste(), tune: null, score: null, number: 0 })
    kept = false
    if (records[state.index].live) { if (state.playing) { another(); return } writeOne() }
    publish({ ai: report() })
  },
  /** Midnight: the record drags to a halt. */
  windDown: () => {
    if (!state.playing || !deck) return
    const d = deck
    d.slow(1.1)
    music.gain.setTargetAtTime(0, ctx.currentTime + 0.5, 0.25)
    setTimeout(() => { if (deck === d) player.pause() }, 1200)
  },
  /** 0 to 1: how hard the low end is hitting right now. */
  thump: () => {
    if (!state.playing || !analyser) return 0
    analyser.getByteFrequencyData(bins)
    const low = Math.max(bins[0], bins[1]) / 255
    average += (low - average) * 0.03 // beats stand out against the recent past
    return Math.min(1, Math.max(0, (low - average) * 4))
  },
}

/* ---------- small sounds ---------- */

const blip = (type, f, at, d, v) => {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.value = f
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(g).connect(master); o.start(t); o.stop(t + d + 0.02)
}
const rush = (seconds, type, freq, v) => {
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = noise(ctx, seconds); f.type = type; f.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.12)
  g.gain.setValueAtTime(v, t + seconds * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + seconds)
  s.connect(f).connect(g).connect(master)
  s.start(t)
}

/* ---------- the cat ---------- */

let meow = null // the recording, fetched on the first pet
let quietUntil = 0

async function mew() {
  wake()
  try {
    meow ??= fetch(mewUrl).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b))
    const buffer = await meow
    if (ctx.currentTime < quietUntil) return // one meow at a time
    quietUntil = ctx.currentTime + buffer.duration + 0.25
    const s = ctx.createBufferSource(), g = ctx.createGain()
    s.buffer = buffer
    s.playbackRate.value = 0.96 + Math.random() * 0.08 // never quite the same twice
    g.gain.value = 1.3
    s.connect(g).connect(master)
    s.start()
  } catch { meow = null } // try again on the next pet
}

export const sfx = {
  mew,
  pour: () => { wake(); rush(2.6, 'bandpass', 900, 0.12); blip('sawtooth', 62, 0, 2.4, 0.05); blip('sine', 1320, 2.7, 0.5, 0.1); blip('sine', 1760, 2.85, 0.6, 0.1) },
  click: () => { wake(); blip('square', 1900, 0, 0.025, 0.08); blip('square', 900, 0.03, 0.03, 0.06) },
  arcade: (i) => { wake(); const n = [72, 76, 79, 84][i]; blip('square', hz(n), 0, 0.09, 0.07); blip('square', hz(n + 12), 0.07, 0.14, 0.06) },
  whoosh: () => { wake(); rush(0.7, 'bandpass', 1400, 0.16) },
  chime: () => { wake(); [76, 80, 83, 88].forEach((n, i) => blip('sine', hz(n), i * 0.07, 0.6, 0.1)) },
}

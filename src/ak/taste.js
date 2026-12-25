/*
  The model behind the "Made for You" record. It really learns, in the browser,
  from Keep and Skip on every record, the three built-in tunes included. It is
  a Bayesian linear regression from what a tune is like (tempo, mood, lead
  instrument...) to whether this visitor keeps it. Each new tune is picked by
  Thompson sampling: draw one plausible taste from what the model believes, then
  choose the tune that taste would like best. Unsure means adventurous; sure
  means on target.
*/

// Each trait of a tune runs from 0 (first word) to 1 (second word).
export const TRAITS = [
  ['slow', 'fast'], ['moody', 'cheerful'], ['sparse', 'busy'],
  ['gentle', 'punchy'], ['straight', 'swung'], ['mellow', 'bright'],
]
export const LEADS = ['flute', 'arcade beeps', 'bells', 'plucked strings']

const N = TRAITS.length
const SIZE = 1 + 2 * N + LEADS.length
const NOISE = 0.35 // how often people contradict themselves
const PRIOR = [0.3, ...Array(N).fill(0.6), ...Array(N).fill(0.35), ...LEADS.map(() => 0.35)] // variance of each weight
const MEMORY = 60 // choices remembered
const DARING = 0.25 // how far it strays from its best guess; 1 is textbook Thompson sampling, too slow for a short visit

/** What the model sees. The squares let it learn "medium" as well as "more" or "less". */
function features({ traits, lead }) {
  const x = traits.map((v) => v * 2 - 1)
  return [1, ...x, ...x.map((v) => (v * v - 1 / 3) * 1.5), ...LEADS.map((_, i) => (i === lead ? 1 : 0) - 1 / LEADS.length)]
}
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)

/** Lower-triangular L with L * Lᵀ = m. */
function cholesky(m) {
  const L = m.map((r) => r.map(() => 0))
  for (let i = 0; i < m.length; i++) for (let j = 0; j <= i; j++) {
    let s = m[i][j]
    for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]
    L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j]
  }
  return L
}
const forward = (L, b) => { const y = []; for (let i = 0; i < b.length; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y.push(s / L[i][i]) } return y }
const backward = (L, y) => { const x = Array(y.length); for (let i = y.length - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < y.length; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i] } return x }

const valid = (c) => Array.isArray(c?.traits) && c.traits.length === N && c.traits.every((v) => v >= 0 && v <= 1) && c.lead in LEADS && Number.isFinite(c.liked)

export class Taste {
  constructor(choices = [], random = Math.random) {
    this.random = random
    this.choices = choices.filter(valid).slice(-MEMORY)
    this.fit()
  }

  /** The belief about the weights: a mean and a precision matrix (kept as its Cholesky factor). */
  fit() {
    const P = PRIOR.map((v, i) => PRIOR.map((_, j) => (i === j ? 1 / v : 0))), b = Array(SIZE).fill(0)
    for (const c of this.choices) {
      const f = features(c)
      for (let i = 0; i < SIZE; i++) { b[i] += f[i] * c.liked / NOISE; for (let j = 0; j < SIZE; j++) P[i][j] += f[i] * f[j] / NOISE }
    }
    this.L = cholesky(P)
    this.mean = backward(this.L, forward(this.L, b))
  }

  /** `id` is for tunes that come round again: a new opinion replaces the old one. */
  learn(tune, liked, id) {
    const rest = this.choices.filter((c) => !id || c.id !== id)
    this.choices = [...rest, { id, traits: tune.traits, lead: tune.lead, liked: liked ? 1 : -1 }].slice(-MEMORY)
    this.fit()
  }

  normal() { return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random()) }

  /** The next tune to try. */
  propose(last) {
    // Nothing to go on yet: start in the middle of the road.
    if (!this.choices.length && !last) return { traits: TRAITS.map(() => 0.3 + this.random() * 0.4), lead: Math.floor(this.random() * LEADS.length) }
    const nudge = backward(this.L, Array.from({ length: SIZE }, () => this.normal())) // spread as wide as the doubt
    const taste = this.mean.map((m, i) => m + nudge[i] * DARING)
    let best = null, top = -Infinity
    for (let k = 0; k < 160; k++) {
      const tune = { traits: TRAITS.map(() => this.random()), lead: Math.floor(this.random() * LEADS.length) }
      // Never the same thing twice in a row.
      const near = last ? Math.max(0, 0.5 - Math.hypot(...tune.traits.map((v, i) => v - last.traits[i]))) : 0
      const score = dot(taste, features(tune)) - near * 2
      if (score > top) { top = score; best = tune }
    }
    return best
  }

  /** How much better the model rates one feature direction than none, in standard deviations. */
  sureness(direction) {
    return dot(this.mean, direction) / Math.hypot(...forward(this.L, direction))
  }

  /** What it has picked up, for people: a favourite spot and a confidence (0 to 1) per trait, and the lead it favours. */
  beliefs() {
    const traits = TRAITS.map((words, i) => {
      const at = (v) => { const x = v * 2 - 1; return this.mean[1 + i] * x + this.mean[1 + N + i] * (x * x - 1 / 3) * 1.5 }
      let sum = 0, spot = 0
      for (let v = 0; v <= 1.001; v += 0.05) { const w = Math.exp(at(v) * 6); sum += w; spot += w * v }
      const direction = Array(SIZE).fill(0)
      direction[1 + i] = 1
      const z = this.sureness(direction)
      return { words, spot: spot / sum, sure: Math.min(1, Math.abs(z) / 2), word: words[z > 0 ? 1 : 0], z: Math.abs(z) }
    })
    const leads = LEADS.map((name, i) => {
      const direction = Array(SIZE).fill(0)
      LEADS.forEach((_, j) => { direction[1 + 2 * N + j] = (i === j ? 1 : 0) - 1 / LEADS.length })
      return { name, z: this.sureness(direction) }
    }).sort((a, b) => b.z - a.z)
    return { count: this.choices.length, traits, lead: leads[0] }
  }
}

/** Its opinion in words, such as "slow, mellow tunes with bells". `sure` is false while it is only a guess. */
export function describe({ count, traits, lead }) {
  if (count < 2) return null
  const say = (bar) => {
    const words = traits.filter((t) => t.z > bar).sort((a, b) => b.z - a.z).slice(0, 2).map((t) => t.word)
    if (lead.z > bar) return `${[words.join(', '), 'tunes with', lead.name].filter(Boolean).join(' ')}`
    return words.length ? `${words.join(', ')} tunes` : null
  }
  const known = say(1.4), guess = known ?? say(0.5)
  return guess && { text: guess, sure: !!known }
}

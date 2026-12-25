import { useEffect, useState, useSyncExternalStore } from 'react'
import { records } from '../content.js'
import { player } from './sound.js'
import { describe } from './taste.js'

const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="currentColor" /></svg>

/** What the model believes: a dot where it thinks the visitor's taste is, in a band as wide as its doubt. */
function Beliefs({ traits }) {
  return (
    <ul className="beliefs">
      {traits.map(({ words: [low, high], spot, sure }) => {
        const half = 0.5 - 0.42 * sure, from = Math.max(0, spot - half), to = Math.min(1, spot + half)
        return (
          <li key={low}>
            <span>{low}</span>
            <i aria-hidden="true"><s style={{ left: `${from * 100}%`, right: `${(1 - to) * 100}%` }} /><b style={{ left: `${spot * 100}%` }} /></i>
            <span>{high}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** The AI's card: Keep and Skip teach it, on every record. */
function Learner({ composed, number, kept, beliefs, playing }) {
  const [open, setOpen] = useState(false)
  const { count, traits } = beliefs, idea = describe(beliefs)
  return (
    <div className="learner">
      <p aria-live="polite">
        {!count && (composed ? 'This AI composer learns your taste. Like this one?' : 'An AI is learning your taste, to compose for you soon. Like this one?')}
        {count > 0 && composed && number === 1 && 'Just composed for you. '}
        {count > 0 && !idea && !(composed && number === 1) && 'Got it. Still working you out.'}
        {idea && <>{idea.sure ? 'You seem to like ' : 'Guess so far: '}<b>{idea.text}</b></>}
      </p>
      <div className="row">
        <button type="button" className="keep" aria-pressed={kept} disabled={!playing} onClick={() => player.keep()}>{kept ? 'Kept' : 'Keep'}</button>
        <button type="button" onClick={() => player.skip()}>{kept ? 'Next' : 'Skip'}</button>
        <button type="button" className="why" aria-expanded={open} onClick={() => setOpen(!open)}>What it knows</button>
      </div>
      {open && (
        <div className="mind">
          <Beliefs traits={traits} />
          <p>It has learned from {count} {count === 1 ? 'choice' : 'choices'}, stored only in this browser. <button type="button" onClick={() => player.forget()}>Forget me</button></p>
        </div>
      )}
    </div>
  )
}

/** Shows up once a record has been played. */
export default function NowPlaying({ away }) {
  const { index, playing, started, error, ai } = useSyncExternalStore(player.subscribe, player.get)
  // Out of the way while reading a screen; the title opens and closes it.
  const [open, setOpen] = useState(!away)
  useEffect(() => setOpen(!away), [away])
  if (!started) return null
  const r = records[index]
  return (
    <div className="playing" role="group" aria-label="Record player">
      <div className="deck">
        <button type="button" onClick={() => player.toggle()} aria-label={playing ? 'Pause' : 'Play'}>
          <Icon d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
        </button>
        {ai && !error
          ? <button type="button" className="title" aria-expanded={open} aria-label={`${r.title}: AI card`} onClick={() => setOpen(!open)}><b>{r.title}</b><Icon d={open ? 'M5 15l7-7 7 7z' : 'M5 9l7 7 7-7z'} /></button>
          : <p aria-live="polite"><b>{r.title}</b>{error && <span>Could not play this one</span>}</p>}
        <button type="button" onClick={() => player.next()} aria-label="Next record"><Icon d="M5 4l10 8-10 8zM16 4h3v16h-3z" /></button>
      </div>
      {ai && open && <Learner {...ai} playing={playing} />}
    </div>
  )
}

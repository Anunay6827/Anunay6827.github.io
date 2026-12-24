import { useSyncExternalStore } from 'react'
import { records } from '../content.js'
import { player } from './sound.js'

const Icon = ({ d }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="currentColor" /></svg>

/** Shows up once a record has been played. */
export default function NowPlaying() {
  const { index, playing, started, error } = useSyncExternalStore(player.subscribe, player.get)
  if (!started) return null
  const r = records[index]
  return (
    <div className="playing" role="group" aria-label="Record player">
      <button type="button" onClick={() => player.toggle()} aria-label={playing ? 'Pause' : 'Play'}>
        <Icon d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} />
      </button>
      <p aria-live="polite"><b>{r.title}</b>{error && <span>Could not play this one</span>}</p>
      <button type="button" onClick={() => player.next()} aria-label="Next record"><Icon d="M5 4l10 8-10 8zM16 4h3v16h-3z" /></button>
    </div>
  )
}

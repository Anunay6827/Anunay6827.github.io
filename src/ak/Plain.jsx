import { Link } from 'react-router-dom'
import { profile } from '../content.js'
import { PANELS } from './panels.jsx'

/** Everything on one ordinary page: no 3D, works anywhere. */
export default function Plain({ fallback = false }) {
  return (
    <main className="plain">
      <header>
        <h1>{profile.fullName}</h1>
        <p>{profile.role}</p>
        {!fallback && <Link to="/">Go to the 3D version</Link>}
      </header>
      {Object.entries(PANELS).map(([k, { Panel }]) => <div className="card" key={k}><Panel /></div>)}
    </main>
  )
}

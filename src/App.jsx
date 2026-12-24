import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import Building from './ak/Building.jsx'
import Plain from './ak/Plain.jsx'
import DarkHour from './DarkHour.jsx'
import { ModeContext } from './mode.js'
import { profile } from './content.js'

const loadPersona = () => import('./persona/Persona.jsx')
const Persona = lazy(loadPersona)

export default function App() {
  const navigate = useNavigate()
  const [trip, setTrip] = useState(null) // { to: 'persona' | 'ak', phase }
  const busy = useRef(false)

  useEffect(() => { document.title = profile.fullName }, [])

  const switchTo = useCallback((to) => {
    if (busy.current) return
    busy.current = true
    if (to === 'persona') loadPersona()
    setTrip({ to })
  }, [])

  // DarkHour calls this once the screen is fully covered.
  const arrive = useCallback(async () => {
    if (trip?.to === 'persona') {
      await loadPersona().catch(() => {})
      navigate('/persona')
    } else navigate('/')
  }, [trip, navigate])

  const finish = useCallback(() => { busy.current = false; setTrip(null) }, [])

  return (
    <ModeContext.Provider value={switchTo}>
      <Suspense fallback={<div className="persona-loading" />}>
        <Routes>
          <Route path="/persona/*" element={<Persona />} />
          <Route path="/text" element={<Plain />} />
          <Route path="*" element={<Building midnight={trip?.to === 'persona'} waking={trip?.to === 'ak'} />} />
        </Routes>
      </Suspense>
      {trip && <DarkHour to={trip.to} onCovered={arrive} onDone={finish} />}
    </ModeContext.Provider>
  )
}

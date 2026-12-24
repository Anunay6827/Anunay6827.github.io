import { createContext, useContext } from 'react'

/** Gives any component `switchTo('persona' | 'ak')`. */
export const ModeContext = createContext(() => {})
export const useMode = () => useContext(ModeContext)

export const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

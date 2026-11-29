import { createContext, useContext } from 'react'

export const AppContext = createContext(null)

export const useApp = () => {
  const value = useContext(AppContext)
  if (!value) throw new Error('App context is unavailable')
  return value
}

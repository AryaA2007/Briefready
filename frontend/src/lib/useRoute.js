import { useEffect, useState } from 'react'

const read = () => window.location.hash.replace(/^#\/?/, '') || 'brief'

// Small hash router, so the browser back button works without an extra library.
export function useRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = () => {
      setRoute(read())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export const go = (route) => {
  window.location.hash = `/${route}`
}

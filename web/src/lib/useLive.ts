import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribe } from './store'

/**
 * Runs `load`, and again whenever a matching file under data/ changes.
 * `data` is undefined until the first load finishes.
 */
export function useLive<T>(load: () => Promise<T>, matches: (path: string) => boolean, key: string) {
  const [state, setState] = useState<{ key: string; data?: T; error?: Error }>({ key })
  const latest = useRef({ load, matches })
  latest.current = { load, matches }
  const run = useRef(0)

  const reload = useCallback(async () => {
    const mine = ++run.current
    try {
      const data = await latest.current.load()
      if (mine === run.current) setState({ key, data })
    } catch (error) {
      if (mine === run.current) setState({ key, error: error as Error })
    }
  }, [key])

  useEffect(() => {
    void reload()
    return subscribe((path) => {
      if (latest.current.matches(path)) void reload()
    })
  }, [reload])

  // Never show the previous key's data while the new one loads.
  const current = state.key === key ? state : { key }
  return { data: current.data, error: current.error, reload }
}

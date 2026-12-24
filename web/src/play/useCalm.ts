import { useSyncExternalStore } from 'react'

const query = () => window.matchMedia('(prefers-reduced-motion: reduce)')

function subscribe(listener: () => void) {
  const q = query()
  q.addEventListener('change', listener)
  return () => q.removeEventListener('change', listener)
}

/** 움직임 줄이기를 켰는가 */
export const useCalm = (): boolean => useSyncExternalStore(subscribe, () => query().matches)

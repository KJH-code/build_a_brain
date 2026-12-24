import { useCallback, useRef } from 'react'
import type { Circuit } from '../core/types.ts'
import { SandboxScreen } from '../play/SandboxScreen.tsx'
import { go, goToMap } from './navigation.ts'
import { OwnFrame } from './OwnFrame.tsx'
import { sandboxPath } from './router.ts'
import { SharedFrame } from './SharedFrame.tsx'
import { hasWork, openCircuit, store } from './store.ts'
import { useSaved } from './useSaved.ts'
import { useShare } from './useShare.tsx'

export function OwnSandbox() {
  const { round, circuit, show } = useSaved(null)
  const [onShare, shareDialog] = useShare(sandboxPath)
  const onChange = useCallback((c: Circuit) => {
    show(c)
    store.saveSandbox(c)
  }, [show])
  return (
    <OwnFrame>
      <SandboxScreen key={round} initial={circuit} onChange={onChange} onExit={goToMap} onShare={onShare} />
      {shareDialog}
    </OwnFrame>
  )
}

export function SharedSandbox({ circuit }: { circuit: Circuit }) {
  const current = useRef(circuit)
  const [onShare, shareDialog] = useShare(sandboxPath)
  const onChange = useCallback((c: Circuit) => { current.current = c }, [])
  const take = () => {
    store.saveSandbox(current.current)
    store.flush()
    go(sandboxPath)
  }
  return (
    <SharedFrame replacesMine={() => hasWork(openCircuit(null, store.sandbox()))} onTake={take}>
      <SandboxScreen initial={circuit} onChange={onChange} onExit={goToMap} onShare={onShare} />
      {shareDialog}
    </SharedFrame>
  )
}

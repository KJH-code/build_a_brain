import { useCallback, useEffect, useRef, useState } from 'react'
import type { Circuit } from '../core/types.ts'
import { SandboxScreen } from '../play/SandboxScreen.tsx'
import { go, goToMap } from './navigation.ts'
import { sandboxPath } from './router.ts'
import { SharedFrame } from './SharedFrame.tsx'
import { hasWork, openCircuit, store } from './store.ts'
import { useShare } from './useShare.tsx'

export function OwnSandbox() {
  const [initial] = useState(() => openCircuit(null, store.sandbox()))
  const [onShare, shareDialog] = useShare(sandboxPath)
  const onChange = useCallback((c: Circuit) => store.saveSandbox(c), [])
  useEffect(() => store.flush, [])
  return (
    <>
      <SandboxScreen initial={initial} onChange={onChange} onExit={goToMap} onShare={onShare} />
      {shareDialog}
    </>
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

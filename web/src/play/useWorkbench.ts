import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { copyNodes } from '../core/circuit.ts'
import type { Circuit } from '../core/types.ts'
import type { Spot } from './board/useHand.ts'
import { clipboard } from './logic/clipboard.ts'
import { type EditorConfig, reduceEditor, startEditor } from './logic/editor.ts'
import type { Playhead, Reel } from './logic/playhead.ts'
import { createStore } from './logic/store.ts'
import { HOSTED } from '../hosted.ts'
import { modalOpen } from './modal.ts'

/** 알림이 떠 있는 시간 */
const NOTICE_MS = 3500

/** 플레이 화면과 자유 편집기가 함께 쓰는 편집 상태 */
export function useWorkbench(config: EditorConfig, start: () => Circuit, onChange: (c: Circuit) => void) {
  const [store] = useState(() => createStore(reduceEditor, startEditor(config, start())))
  const editor = useSyncExternalStore(store.subscribe, store.get)
  const clip = useSyncExternalStore(clipboard.subscribe, clipboard.get)
  const spotRef = useRef<Spot>({ gx: 0, gy: 0 })

  const changed = useEffectEvent(onChange)
  useEffect(() => {
    let seen = store.get().circuit
    return store.subscribe(() => {
      const { circuit } = store.get()
      if (circuit === seen) return
      seen = circuit
      changed(circuit)
    })
  }, [store])

  const { notice } = editor
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => store.dispatch({ type: 'hush', id: notice.id }), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, store])

  const copy = useCallback(() => {
    const { circuit, selection } = store.get()
    const picked = copyNodes(circuit, selection)
    if (picked.nodes.length === 0) {
      store.dispatch({ type: 'say', text: '고정된 장치는 복사할 수 없어요' })
      return
    }
    clipboard.set(picked)
    store.dispatch({ type: 'say', text: `부품 ${picked.nodes.length}개를 복사했어요. 다른 레벨에도 붙일 수 있어요` })
  }, [store])
  const paste = useCallback(() => {
    store.dispatch({ type: 'paste', clip: clipboard.get(), ...spotRef.current })
  }, [store])
  const shared = HOSTED ? '코드를 복사했어요. 받는 사람은 지도의 "받은 회로 열기"에 붙여 넣으면 돼요' : '링크를 복사했어요'
  const share = async (onShare: (c: Circuit) => Promise<boolean>) => {
    const ok = await onShare(store.get().circuit).catch(() => false)
    store.dispatch({ type: 'say', text: ok ? shared : '복사하지 못했어요' })
  }

  return { store, editor, spotRef, copy, paste, share, canPaste: clip !== null }
}

export type Workbench = ReturnType<typeof useWorkbench>

/** 기록이 바뀌면 커서에 물리고, 재생 중에만 화면 주기마다 시간을 흘린다. */
export function usePlayback(playhead: Playhead, reel: Reel): void {
  useLayoutEffect(() => playhead.load(reel), [playhead, reel])
  const playing = useSyncExternalStore(playhead.subscribe, () => playhead.playing)
  useEffect(() => {
    if (!playing) return
    let before = performance.now()
    let request = 0
    const turn = (now: number) => {
      playhead.frame(now - before)
      before = now
      request = requestAnimationFrame(turn)
    }
    request = requestAnimationFrame(turn)
    return () => cancelAnimationFrame(request)
  }, [playhead, playing])
}

/** 글자를 치는 칸에서는 단축키를 쓰지 않는다 */
const typing = (el: Element | null) => el !== null && el.matches('input, textarea, select')

export function useShortcuts({ store, copy, paste }: Workbench, playhead: Playhead): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const focus = document.activeElement
      if (modalOpen() || typing(focus) || e.altKey || e.isComposing) return
      const run = (action: () => void) => {
        e.preventDefault()
        action()
      }
      const { selection } = store.get()
      if (e.ctrlKey || e.metaKey) {
        // 한글 자판에서도 듣도록 글자가 아니라 자리로 본다
        if (e.code === 'KeyZ') run(() => store.dispatch({ type: e.shiftKey ? 'redo' : 'undo' }))
        else if (e.code === 'KeyC' && selection.length > 0) run(copy)
        else if (e.code === 'KeyV') run(paste)
        return
      }
      switch (e.key) {
        case ' ':
          // 키보드로 버튼에 와 있으면 그 버튼을 누른다
          if (focus?.matches('button, a')) return
          return run(() => playhead.toggle())
        case 'ArrowRight': return run(() => playhead.step(1))
        case 'ArrowLeft': return run(() => playhead.step(-1))
        case 'Delete':
        case 'Backspace':
          if (selection.length > 0) run(() => store.dispatch({ type: 'erase', nodes: selection, wires: [] }))
          return
        case 'Escape':
          return store.dispatch({ type: 'select', ids: [] })
      }
    }
    // 마우스나 손가락으로 누른 버튼에는 초점을 남기지 않는다. 스페이스가 그 버튼을 다시 누르지 않게 한다
    const onClick = (e: MouseEvent) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null
      if (e.detail > 0 && button === document.activeElement && !modalOpen()) button?.blur()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('click', onClick)
    }
  }, [store, copy, paste, playhead])
}

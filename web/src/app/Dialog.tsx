import { useLayoutEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  /** Esc 로 닫을 때도 불린다 */
  onClose(): void
}

/**
 * 화면을 막고 묻는 창. 초점 가두기와 되돌리기는 브라우저의 dialog 가 한다.
 * 마우스나 손가락으로 닫았으면 연 버튼에 초점을 남기지 않는다. 스페이스가 재생 대신 창을 다시 열지 않게 한다.
 */
export function Dialog({ title, children, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const byPointer = useRef(false)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => {
      dialog.close()
      if (byPointer.current && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="app-dialog-title"
      // 키보드로 누른 버튼의 click 은 detail 이 0 이다
      onClickCapture={(e) => { byPointer.current = e.detail > 0 }}
      onCancel={(e) => {
        byPointer.current = false
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id="app-dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}

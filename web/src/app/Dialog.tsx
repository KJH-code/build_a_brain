import { useLayoutEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  children: ReactNode
  /** Esc 로 닫을 때도 불린다 */
  onClose(): void
}

/** 화면을 막고 묻는 창. 초점 가두기와 되돌리기는 브라우저의 dialog 가 한다. */
export function Dialog({ title, children, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="app-dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id="app-dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}

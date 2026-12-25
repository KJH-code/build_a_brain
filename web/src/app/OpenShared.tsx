import { useState } from 'react'
import { Dialog } from './Dialog.tsx'
import { go } from './navigation.ts'
import { findShare } from './router.ts'

/** 공유 코드를 붙여 넣어 여는 창. 웹판의 공유 링크도 받는다 */
export function OpenShared({ onClose }: { onClose(): void }) {
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  return (
    <Dialog title="받은 회로 열기" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const path = findShare(text)
          if (path) go(path)
          else setWrong(true)
        }}
      >
        <p>받은 공유 코드를 붙여 넣으세요.</p>
        <input
          id="shared-code"
          className="app-link-field"
          aria-label="공유 코드"
          autoFocus
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.currentTarget.value)
            setWrong(false)
          }}
        />
        {wrong && <p className="own-warning" role="alert">공유 코드를 찾지 못했어요. 받은 글을 모두 붙여 넣으세요.</p>}
        <p className="app-dialog-actions">
          <button type="button" className="app-link" onClick={onClose}>닫기</button>
          <button type="submit" className="app-button">열기</button>
        </p>
      </form>
    </Dialog>
  )
}

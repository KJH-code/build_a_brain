import { useState, type ReactNode } from 'react'
import { Dialog } from './Dialog.tsx'

interface Props {
  /** 가져오면 사라지는 내 회로가 있는가. 누른 때에 확인한다 */
  replacesMine(): boolean
  onTake(): void
  children: ReactNode
}

/** 공유받은 회로를 보는 화면. 알림 띠가 높이를 쓰고 남은 만큼만 편집 화면에 준다. */
export function SharedFrame({ replacesMine, onTake, children }: Props) {
  const [asking, setAsking] = useState(false)
  return (
    <div className="shared">
      <div className="shared-bar">
        <p>공유받은 회로예요. 고쳐도 저장되지 않아요.</p>
        <button className="app-link" onClick={() => (replacesMine() ? setAsking(true) : onTake())}>
          내 회로로 가져오기
        </button>
      </div>
      <div className="shared-body">{children}</div>
      {asking && (
        <Dialog title="내 회로를 바꿀까요?" onClose={() => setAsking(false)}>
          <p>여기에는 만들던 회로가 이미 있어요. 가져오면 그 회로는 사라지고, 깬 기록은 남아요.</p>
          <p className="app-dialog-actions">
            <button className="app-link" onClick={() => setAsking(false)}>그대로 두기</button>
            <button className="app-button" onClick={onTake}>바꾸기</button>
          </p>
        </Dialog>
      )}
    </div>
  )
}

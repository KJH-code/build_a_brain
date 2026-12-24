import type { ReactNode } from 'react'
import { useSave } from './store.ts'

/**
 * 내 회로를 고치는 화면. 저장되지 않는 동안 위에 띠로 알린다.
 * 띠가 나타나고 사라져도 children 의 자리는 같다. 그래야 편집 화면이 다시 열리지 않는다.
 */
export function OwnFrame({ children }: { children: ReactNode }) {
  const { canSave } = useSave()
  return (
    <div className="own">
      {!canSave && (
        <div className="shared-bar">
          <p className="own-warning" role="status">지금은 저장할 수 없어요. 창을 닫으면 사라져요.</p>
        </div>
      )}
      <div className="own-body">{children}</div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { useSave } from './store.ts'

/**
 * 내 회로를 고치는 화면. 저장되지 않거나 저장본을 다 읽지 못했으면 위에 띠로 알린다.
 * 띠가 나타나고 사라져도 children 의 자리는 같다. 그래야 편집 화면이 다시 열리지 않는다.
 */
export function OwnFrame({ children }: { children: ReactNode }) {
  const { canSave, damaged } = useSave()
  const warning = !canSave ? '지금은 저장할 수 없어요. 창을 닫으면 사라져요.'
    : damaged ? '저장된 기록 일부를 읽지 못했어요. 원본은 따로 남겨 둬요.'
      : null
  return (
    <div className={warning ? 'own own-warned' : 'own'}>
      {warning && (
        <div className="shared-bar">
          <p className="own-warning" role="status">{warning}</p>
        </div>
      )}
      <div className="own-body">{children}</div>
    </div>
  )
}

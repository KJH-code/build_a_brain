import { useCallback, useState, type ReactNode } from 'react'
import type { Circuit } from '../core/types.ts'
import { Dialog } from './Dialog.tsx'
import { HOSTED } from '../hosted.ts'
import { shareCode, shareUrl } from './router.ts'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // http 로 열었거나(clipboard 가 없다) 권한이 거부됐다
    return false
  }
}

/** 링크를 쓸 수 없는 아티팩트에서는 같은 내용을 글로 주고받는다 */
const THING = HOSTED ? '코드' : '링크'

/** 공유 링크를 복사하는 함수와, 복사하지 못했을 때 링크를 직접 고르는 창. 자유 편집이면 levelId 는 null */
export function useShare(levelId: string | null): [(circuit: Circuit) => Promise<boolean>, ReactNode] {
  const [link, setLink] = useState<string | null>(null)
  const share = useCallback(async (circuit: Circuit) => {
    const url = HOSTED ? shareCode(levelId, circuit) : shareUrl(window.location.href, levelId, circuit)
    const copied = await copyText(url)
    if (!copied) setLink(url)
    return copied
  }, [levelId])

  const dialog = link !== null && (
    <Dialog title={`${THING}를 직접 복사하세요`} onClose={() => setLink(null)}>
      <p>브라우저가 자동 복사를 막았어요. 아래 {HOSTED ? '코드' : '주소'}를 골라 복사하세요.</p>
      <input
        className="app-link-field"
        aria-label={`공유 ${THING}`}
        readOnly
        autoFocus
        value={link}
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.currentTarget.select()}
      />
      <p className="app-dialog-actions">
        <button className="app-button" onClick={() => setLink(null)}>닫기</button>
      </p>
    </Dialog>
  )
  return [share, dialog]
}

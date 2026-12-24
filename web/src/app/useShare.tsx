import { useCallback, useState, type ReactNode } from 'react'
import type { Circuit } from '../core/types.ts'
import { Dialog } from './Dialog.tsx'
import { shareUrl } from './router.ts'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // http 로 열었거나(clipboard 가 없다) 권한이 거부됐다
    return false
  }
}

/** 공유 링크를 복사하는 함수와, 복사하지 못했을 때 링크를 직접 고르는 창 */
export function useShare(path: string): [(circuit: Circuit) => Promise<boolean>, ReactNode] {
  const [link, setLink] = useState<string | null>(null)
  const share = useCallback(async (circuit: Circuit) => {
    const url = shareUrl(window.location.href, path, circuit)
    const copied = await copyText(url)
    if (!copied) setLink(url)
    return copied
  }, [path])

  const dialog = link !== null && (
    <Dialog title="링크를 직접 복사하세요" onClose={() => setLink(null)}>
      <p>브라우저가 자동 복사를 막았어요. 아래 주소를 골라 복사하세요.</p>
      <input
        className="app-link-field"
        aria-label="공유 링크"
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

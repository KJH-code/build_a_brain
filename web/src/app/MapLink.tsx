import type { MouseEvent } from 'react'
import { goToMap } from './navigation.ts'
import { mapPath } from './router.ts'

/** 지도로 가는 링크. 지나온 지도가 있으면 새 칸을 쌓지 않고 그리로 되돌아간다. */
export function MapLink({ className }: { className?: string }) {
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    goToMap()
  }
  return <a className={className} href={`#${mapPath}`} onClick={onClick}>지도로 가기</a>
}

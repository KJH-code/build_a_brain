import { useSyncExternalStore } from 'react'
import { LEVELS, findLevel } from '../levels/index.ts'
import { PlayScreen } from '../play/PlayScreen.tsx'
import { SandboxScreen } from '../play/SandboxScreen.tsx'

/**
 * 해시 라우팅:  #/  지도   #/level/2-3  레벨   #/sandbox  자유 편집
 * 이 파일은 임시 껍데기다. 저장·지도·공유가 붙으면서 바뀐다.
 */
function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}
const go = (path: string) => { window.location.hash = path }

export function App() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  const id = /^#\/level\/(.+)$/.exec(hash)?.[1]
  const level = id ? findLevel(id) : undefined

  if (level) {
    const next = LEVELS[LEVELS.indexOf(level) + 1]
    return (
      <PlayScreen
        key={level.id}
        level={level}
        initial={null}
        best={null}
        onChange={() => {}}
        onClear={() => {}}
        onExit={() => go('/')}
        onNext={next ? () => go(`/level/${next.id}`) : null}
        onShare={async () => false}
      />
    )
  }
  if (hash === '#/sandbox') {
    return (
      <SandboxScreen initial={null} onChange={() => {}} onExit={() => go('/')} onShare={async () => false} />
    )
  }
  return (
    <main>
      <h1>reflex</h1>
      <ul>
        {LEVELS.map((lv) => (
          <li key={lv.id}><a href={`#/level/${lv.id}`}>{lv.id} {lv.name}</a></li>
        ))}
      </ul>
      <a href="#/sandbox">자유 편집</a>
    </main>
  )
}

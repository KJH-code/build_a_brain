import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { LEVELS, findLevel } from '../levels/index.ts'
import { HOSTED } from '../hosted.ts'
import './app.css'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { OwnLevel, SharedLevel } from './LevelRoute.tsx'
import { MapLink } from './MapLink.tsx'
import { MapScreen } from './MapScreen.tsx'
import { currentHash, go, subscribeHash } from './navigation.ts'
import { Notice } from './Notice.tsx'
import { openLevels } from './progress.ts'
import { levelPath, parseHash, sandboxPath } from './router.ts'
import { OwnSandbox, SharedSandbox } from './SandboxRoute.tsx'
import { openCircuit, useSave } from './store.ts'

export function App() {
  const hash = useSyncExternalStore(subscribeHash, currentHash)
  const route = useMemo(() => parseHash(hash), [hash])
  const cleared = useSave().data.levels
  // 잠긴 채로 열기로 한 레벨. 창을 닫으면 잊는다
  const [forced, setForced] = useState<ReadonlySet<string>>(new Set())
  const force = (id: string) => setForced((old) => new Set(old).add(id))

  let title = ''
  let screen: ReactNode

  if (route.name === 'map') {
    screen = <MapScreen />
  } else if (route.name === 'unknown') {
    title = '없는 주소'
    screen = (
      <Notice title="없는 주소예요" actions={<MapLink className="app-button" />}>
        <p>주소가 잘렸거나 잘못 적혔어요. 레벨은 모두 지도에 있어요.</p>
      </Notice>
    )
  } else if (route.name === 'sandbox') {
    const circuit = openCircuit(null, route.code)
    if (route.code === null) {
      title = '자유 편집'
      screen = <OwnSandbox />
    } else if (circuit) {
      title = '공유받은 회로 · 자유 편집'
      screen = <SharedSandbox circuit={circuit} />
    } else {
      title = '깨진 공유 링크'
      screen = <BrokenLink path={sandboxPath} place="자유 편집" />
    }
  } else {
    const { id, code } = route
    const level = findLevel(id)
    const name = level ? `${id} ${level.name}` : id
    const circuit = openCircuit(id, code)
    if (!level) {
      title = '없는 레벨'
      screen = (
        <Notice title={`${id} 레벨은 없어요`} actions={<MapLink className="app-button" />}>
          <p>주소가 잘못 적혔거나 번호가 바뀌었어요. 지도에서 레벨을 고르세요.</p>
        </Notice>
      )
    } else if (code !== null) {
      if (circuit) {
        title = `공유받은 회로 · ${name}`
        screen = (
          <SharedLevel
            level={level}
            circuit={circuit}
            onTaken={() => {
              force(id)
              go(levelPath(id))
            }}
          />
        )
      } else {
        title = '깨진 공유 링크'
        screen = <BrokenLink path={levelPath(id)} place={name} />
      }
    } else if (forced.has(id) || openLevels(LEVELS, (x) => cleared.get(x)?.cleared ?? false).has(id)) {
      title = name
      screen = <OwnLevel level={level} />
    } else {
      title = `잠긴 레벨 · ${name}`
      screen = (
        <Notice
          title="아직 잠겨 있어요"
          actions={
            <>
              <MapLink className="app-button" />
              <button className="app-link" onClick={() => force(id)}>그래도 열기</button>
            </>
          }
        >
          <p>{name} 앞에 풀지 않은 레벨이 둘 이상 있어요. 하나만 남기면 열려요.</p>
          <p>앞 레벨에서 배운 것을 여기서 써요.</p>
        </Notice>
      )
    }
  }

  useEffect(() => {
    document.title = title ? `${title} · reflex` : 'reflex'
  }, [title])
  useEffect(() => {
    // 긴 지도에서 내려온 만큼이 다음 화면에 남지 않게 한다
    if (route.name !== 'map') window.scrollTo(0, 0)
  }, [route])

  return <ErrorBoundary key={hash}>{screen}</ErrorBoundary>
}

/** 공유 코드를 열 수 없을 때 */
function BrokenLink({ path, place }: { path: string; place: string }) {
  return (
    <Notice
      title={HOSTED ? '공유 코드가 깨졌어요' : '공유 링크가 깨졌어요'}
      actions={
        <>
          <a className="app-button" href={`#${path}`}>{place} 열기</a>
          <MapLink className="app-link" />
        </>
      }
    >
      <p>{HOSTED ? '코드에 담긴 회로를 읽을 수 없어요. 코드가' : '링크에 담긴 회로를 읽을 수 없어요. 주소가'} 중간에 잘렸을 수 있어요.</p>
      <p>보낸 사람에게 {HOSTED ? '코드' : '링크'} 전체를 다시 받으세요.</p>
    </Notice>
  )
}

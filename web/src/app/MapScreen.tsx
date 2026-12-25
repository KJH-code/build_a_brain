import { useLayoutEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { par } from '../core/grade.ts'
import type { LevelDef, Score } from '../core/types.ts'
import { LEVELS } from '../levels/index.ts'
import { HOSTED } from '../hosted.ts'
import { groupChapters } from './chapters.ts'
import { forgetProgress } from './connectCloud.ts'
import { Dialog } from './Dialog.tsx'
import { previousHash } from './navigation.ts'
import { OpenShared } from './OpenShared.tsx'
import { SPECS, drawCord, drawNerve, placePlate, type Mode, type NerveArt, type Plate } from './plate.ts'
import { compareScore, nextLevel, openLevels } from './progress.ts'
import { levelPath, parseHash, sandboxPath } from './router.ts'
import { store, useSave } from './store.ts'

const wide = window.matchMedia('(min-width: 1080px)')
const medium = window.matchMedia('(min-width: 700px)')
function subscribeWidth(cb: () => void) {
  wide.addEventListener('change', cb)
  medium.addEventListener('change', cb)
  return () => {
    wide.removeEventListener('change', cb)
    medium.removeEventListener('change', cb)
  }
}
const currentMode = (): Mode => (wide.matches ? 'wide' : medium.matches ? 'medium' : 'narrow')

/** 깼다 / 지금 할 차례 / 열려 있다 / 잠겼다 */
type Status = 'cleared' | 'next' | 'open' | 'locked'

const CHAPTERS = groupChapters(LEVELS)

export function MapScreen() {
  const { data, canSave, damaged } = useSave()
  const mode = useSyncExternalStore(subscribeWidth, currentMode)
  const [erasing, setErasing] = useState(false)
  const [opening, setOpening] = useState(false)

  const isCleared = (id: string) => data.levels.get(id)?.cleared ?? false
  const next = nextLevel(LEVELS, isCleared)
  const open = openLevels(LEVELS, isCleared)
  const done = LEVELS.filter((lv) => isCleared(lv.id)).length
  const statusOf = (id: string): Status =>
    isCleared(id) ? 'cleared' : id === next?.id ? 'next' : open.has(id) ? 'open' : 'locked'

  const { plate, cord, nerves } = useMemo(() => {
    const placed = placePlate(mode, CHAPTERS.map((c) => c.levels.length))
    return {
      plate: placed,
      cord: drawCord(mode, placed),
      nerves: placed.segments.map((seg) => seg.levels.map((lv) => drawNerve(mode, placed, lv))),
    }
  }, [mode])

  // 레벨에서 돌아오면 그 레벨을 다시 보여준다
  useLayoutEffect(() => {
    const from = parseHash(previousHash() ?? '')
    if (from.name !== 'level') return
    const link = document.getElementById(`level-${from.id}`)
    link?.focus({ preventScroll: true })
    link?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <main className={`map map-${mode}`}>
      {!canSave && (
        <p className="map-warning" role="status">
          이 브라우저에는 진행을 저장할 수 없어요. 창을 닫으면 사라져요.
        </p>
      )}
      {damaged && (
        <p className="map-warning" role="status">
          저장된 기록에 읽을 수 없는 부분이 있어요. 읽은 만큼만 보여주고, 원본은 따로 남겨 둬요.
        </p>
      )}

      <div className="map-plate" style={{ '--reach': `${SPECS[mode].reach}px`, '--height': `${plate.height}px` } as CSSProperties}>
        <header className="map-head" style={mode === 'narrow' ? undefined : { height: SPECS[mode].head }}>
          <div className="map-title">
            <p className="map-figure">도판 1</p>
            <h1>reflex</h1>
            <p>뉴런을 이어 반사 신경을 만드는 퍼즐이에요.</p>
          </div>
          <div className="map-start">
            {next ? (
              <a className="app-button" href={`#${levelPath(next.id)}`}>
                {done === 0 ? '시작하기' : '이어서 하기'}
                <span className="map-start-level">{next.id} {next.name}</span>
              </a>
            ) : (
              <p>모든 레벨을 풀었어요. 기준보다 작은 회로에 도전하세요.</p>
            )}
            <a className="app-link" href={`#${sandboxPath}`}>자유 편집</a>
            {HOSTED && <button className="app-link" onClick={() => setOpening(true)}>받은 회로 열기</button>}
            <p className="map-count">푼 레벨 <strong>{done}/{LEVELS.length}</strong></p>
          </div>
        </header>

        <div className="map-body">
          <svg className="map-art" width={SPECS[mode].reach * 2 + 24} height={plate.height} aria-hidden="true">
            <g transform={`translate(${SPECS[mode].reach + 12} 0)`}>
              <path className="art-tail" d={cord.tail} />
              <path className="art-cord" d={cord.outline} />
              <path className="art-fine" d={cord.hatch} />
              <path className="art-groove" d={cord.grooves} />
              <path className="art-groove" d={cord.bands} />
              <ellipse className="art-cord" cx="0" cy={cord.cut.y} rx={cord.cut.rx} ry={cord.cut.ry} />
              <path className="art-grey" d={cord.cut.grey} />
              <Leaders mode={mode} plate={plate} />
              {CHAPTERS.map((chapter, c) => chapter.levels.map((level, i) => (
                <Nerve key={level.id} art={nerves[c][i]} status={statusOf(level.id)} />
              )))}
            </g>
          </svg>

          {CHAPTERS.map((chapter, c) => {
            const seg = plate.segments[c]
            return (
              <section key={chapter.number} aria-labelledby={`chapter-${chapter.number}`}>
                <h2
                  id={`chapter-${chapter.number}`}
                  className="map-chapter"
                  data-side={SPECS[mode].bothSides ? 'left' : 'right'}
                  style={{ top: seg.titleY }}
                >
                  <span>{chapter.number}장</span> {chapter.name}
                </h2>
                <ol>
                  {chapter.levels.map((level, i) => (
                    <li
                      key={level.id}
                      data-side={seg.levels[i].side === 1 ? 'right' : 'left'}
                      style={{ top: seg.levels[i].y }}
                    >
                      <LevelLink level={level} status={statusOf(level.id)} best={data.levels.get(level.id)?.best ?? null} />
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>

        <footer className="map-foot">
          <div className="map-about">
            <p>눈과 피부로 들어온 신호를 근육까지 잇는 퍼즐이에요. 뉴런 하나가 하는 일은 단순하지만, 잇는 모양에 따라 때를 맞추고, 수를 기억하고, 계산도 해요.</p>
          </div>
          <div className="map-key">
            <p>도판 1. 척수에서 갈라져 나온 신경. 진한 선은 푼 레벨, 가는 선은 열린 레벨, 점선은 잠긴 레벨이에요.</p>
            <button className="app-link" onClick={() => setErasing(true)}>진행 지우기</button>
          </div>
        </footer>
      </div>

      {opening && <OpenShared onClose={() => setOpening(false)} />}
      {erasing && (
        <Dialog title="진행을 모두 지울까요?" onClose={() => setErasing(false)}>
          <p>깬 기록과 만들던 회로, 자유 편집 회로가 모두 사라져요. 되돌릴 수 없어요.</p>
          <p className="app-dialog-actions">
            <button className="app-link" onClick={() => setErasing(false)}>그대로 두기</button>
            <button
              className="app-button"
              onClick={() => {
                store.clear()
                forgetProgress()
                setErasing(false)
              }}
            >
              모두 지우기
            </button>
          </p>
        </Dialog>
      )}
    </main>
  )
}

/** 장 이름에서 분절로 가는 지시선 */
function Leaders({ mode, plate }: { mode: Mode; plate: Plate }) {
  const { reach, half, bothSides } = SPECS[mode]
  const side = bothSides ? -1 : 1
  return plate.segments.map(({ titleY }) => (
    <g key={titleY}>
      <path className="art-leader" d={`M${side * reach} ${titleY}H${side * half * 0.28}`} />
      <circle className="art-dot" cx={side * half * 0.28} cy={titleY} r="1.8" />
    </g>
  ))
}

function Nerve({ art, status }: { art: NerveArt; status: Status }) {
  const { end, knot } = art
  return (
    <g className={`nerve nerve-${status}`}>
      <path className="nerve-root" d={art.rootlets} />
      <path className="nerve-trunk" d={art.trunk} />
      <ellipse className="nerve-knot" cx={knot.x} cy={knot.y} rx="6" ry="3.6" />
      {status === 'next' ? (
        // 신경을 한 번 타고 내려와 레벨 앞에 머문다. 움직이지 못하면 처음부터 거기 있다
        <circle className="nerve-spike" r="6" cx="0" cy="0" style={{ offsetPath: `path('${art.trunk}')` }} />
      ) : (
        <circle className="nerve-end" cx={end.x} cy={end.y} r="4" />
      )}
    </g>
  )
}

const STATUS_TEXT = { next: '지금 할 차례', open: '열려 있어요', locked: '잠겨 있어요' }

function LevelLink({ level, status, best }: { level: LevelDef; status: Status; best: Score | null }) {
  return (
    <a id={`level-${level.id}`} className={`level level-${status}`} href={`#${levelPath(level.id)}`}>
      <span className="level-name"><span className="level-number">{level.id}</span> {level.name}</span>{' '}
      <span className="level-note">
        {status === 'cleared' ? <Record best={best} base={par(level)} /> : STATUS_TEXT[status]}
      </span>
    </a>
  )
}

function Record({ best, base }: { best: Score | null; base: Score }) {
  if (!best) return '풀었어요'
  const gap = compareScore(best, base)
  return (
    <>
      <span>뉴런 {best.neurons} · 시냅스 {best.synapses}</span>{' '}
      <span>(기준 {base.neurons} · {base.synapses})</span>{' '}
      {gap <= 0 && <strong>{gap < 0 ? '기준보다 작아요' : '기준 달성'}</strong>}
    </>
  )
}

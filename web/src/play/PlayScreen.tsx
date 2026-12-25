import { type MouseEvent, useMemo, useRef, useState } from 'react'
import { newBoard, score } from '../core/circuit.ts'
import { expand } from '../core/expand.ts'
import { expected, grade, par } from '../core/grade.ts'
import { runTrace } from '../core/trace.ts'
import type { CaseResult, Circuit, GradeResult, LevelDef } from '../core/types.ts'
import { Board } from './board/Board.tsx'
import { isLively } from './lively.ts'
import type { EditorConfig, Tool } from './logic/editor.ts'
import { GUIDE_STEPS, type GuideStep, SELECT_HINT, guideStep } from './logic/guide.ts'
import { titlesOf } from './logic/names.ts'
import { Playhead } from './logic/playhead.ts'
import { type Recording, traceRecording } from './logic/recording.ts'
import { levelRows } from './logic/rows.ts'
import { firstMismatch, mismatchText, reasons } from './logic/verdict.ts'
import { CasePanel, Hints } from './panels/CasePanel.tsx'
import { Cleared } from './panels/Cleared.tsx'
import { NodeBar } from './panels/NodeBar.tsx'
import { Timeline } from './panels/Timeline.tsx'
import { ToolBar } from './panels/ToolBar.tsx'
import { TopBar } from './panels/TopBar.tsx'
import { Transport } from './panels/Transport.tsx'
import p from './panels/panels.module.css'
import type { PlayScreenProps } from './props.ts'
import { actsOf } from './scene/acts.ts'
import { Scene } from './scene/Scene.tsx'
import { type Story, curtain, storyOf } from './scene/stories.ts'
import s from './screen.module.css'
import { playSound } from './sound.ts'
import { useCalm } from './useCalm.ts'
import { usePerformance } from './usePerformance.ts'
import { usePlayback, useShortcuts, useWorkbench } from './useWorkbench.ts'

const configOf = (level: LevelDef): EditorConfig => (
  { cols: level.cols, rows: level.rows, titles: titlesOf(level), parts: level.palette }
)

function record(level: LevelDef, circuit: Circuit, index: number): Recording {
  const expanded = expand(circuit)
  return traceRecording(expanded, runTrace(expanded.net, level.cases[index].inputs, level.end), level.settle)
}

const NO_WORDS: string[] = []
/** 이 안에 이어서 누른 것은 두 번 누르기로 본다 (ms) */
const DOUBLE = 500
/** 이보다 빨리 이어진 누름은 브라우저가 몇 번째라고 하든 두 번 누르기다. 늘 첫 번째라고 알리는 터치 화면이 있을 수 있다 */
const TWICE = 300

/** 케이스마다 장면이 어떻게 흘러가고 끝나는지 */
const playsOf = (level: LevelDef, story: Story, circuit: Circuit) => level.cases.map((_, i) => {
  const acts = actsOf(level, circuit, record(level, circuit, i), expected(level)[i])
  return { acts, finish: story.ending(acts) }
})

function toolHint(tool: Tool, chapter: number): string {
  if (tool === 'erase') return '누르거나 문질러서 지우세요'
  if (tool === 'select') return SELECT_HINT
  return chapter > 1
    ? '빈 칸을 눌러 놓고 끌어서 이으세요. 선을 누르면 흥분과 억제가 바뀌어요'
    : '빈 칸을 눌러 놓고, 부품에서 부품으로 끌어 이으세요'
}

function Guide({ guide }: { guide: GuideStep }) {
  return <p data-testid="guide"><span className={p.step}>{guide.step}/{GUIDE_STEPS}</span>{guide.text}</p>
}

/** 실패한 이유와, 예시와 처음 달라지는 틱으로 가는 버튼. 장면이 있으면 몸에 벌어진 일을 앞세우고 틱은 버튼에만 적는다 */
function Failure({ level, result, why, tick, onGo }: {
  level: LevelDef; result: CaseResult; why: string[]; tick: number | null; onGo(tick: number): void
}) {
  const where = tick === null || why.length > 0 ? [] : [mismatchText(level, result, tick)]
  return (
    <>
      <p className={p.reason} data-testid="reason"><b>{why.length > 0 ? `${why.join('. ')}.` : '실패'}</b> {[...reasons(level, result), ...where].join('. ')}</p>
      {tick !== null && <button className={p.goTick} onClick={() => onGo(tick)}>{tick}틱으로 가기</button>}
    </>
  )
}

export function PlayScreen({ level, initial, best, onChange, onClear, onExit, onNext, onShare }: PlayScreenProps) {
  const bench = useWorkbench(configOf(level), () => initial ?? newBoard(level), onChange)
  const { store, editor, spotRef, copy, paste, share, canPaste } = bench
  const { circuit, notice } = editor

  const [index, setIndex] = useState(0)
  const rec = useMemo(() => record(level, circuit, index), [level, circuit, index])
  const example = useMemo(() => record(level, level.reference, index), [level, index])
  const rows = useMemo(() => levelRows(level, circuit, rec, example), [level, circuit, rec, example])
  const [playhead] = useState(() => new Playhead(rec))
  usePlayback(playhead, rec)
  useShortcuts(bench, playhead)

  // 판정은 그때의 회로에만 붙는다. 회로를 고치면 저절로 사라진다
  const [graded, setGraded] = useState<{ circuit: Circuit; result: GradeResult } | null>(null)
  const [closed, setClosed] = useState(false)
  const judged = graded?.circuit === circuit ? graded.result : null

  // 1장은 채점 결과를 바로 내놓지 않는다. 몸이 움직이는 장면을 끝까지 보여준 뒤에 말한다
  const story = storyOf(level.id)
  const acts = useMemo(() => actsOf(level, circuit, rec, expected(level)[index]), [level, circuit, rec, index])
  const plays = useMemo(() => story && playsOf(level, story, circuit), [level, story, circuit])
  const calm = useCalm()
  const stage = useRef<HTMLDivElement>(null)
  const started = useRef(0)
  const button = useRef<HTMLButtonElement>(null)
  /** 공연이 끝난 때와, 그때 버튼이 있던 자리 */
  const ended = useRef<{ at: number; spot: DOMRect } | null>(null)
  const markEnd = () => { ended.current = { at: performance.now(), spot: button.current!.getBoundingClientRect() } }
  const { showing, start, skip } = usePerformance({
    playhead, store, onCase: setIndex, onFinish: () => {
      markEnd()
      if (judged?.ok) playSound('clear')
    },
  })
  const result = showing ? null : judged
  const why = (i: number) => (plays && !plays[i].finish.ok ? [plays[i].finish.text] : NO_WORDS)

  /** 케이스를 고른다. 실패한 케이스면 예시와 처음 달라지는 틱에 세우고, 아니면 처음부터 재생한다 */
  const openCase = (i: number, next: GradeResult | null) => {
    setIndex(i)
    const now = store.get().circuit
    const off = next && !next.cases[i].ok
      ? firstMismatch(level, next.cases[i], levelRows(level, now, record(level, now, i), record(level, level.reference, i)))
      : null
    if (off === null) playhead.replay()
    else playhead.seek(off)
  }

  const verify = () => {
    setClosed(false)
    if (result?.ok) return
    const now = store.get().circuit
    const next = grade(level, now)
    setGraded({ circuit: now, result: next })
    if (next.ok) {
      onClear(next.score, now)
      return
    }
    openCase(next.cases.findIndex((c) => !c.ok), next)
  }

  const perform = (story: Story) => {
    setClosed(false)
    const now = store.get().circuit
    const next = graded?.circuit === now ? graded.result : grade(level, now)
    if (next !== graded?.result) {
      setGraded({ circuit: now, result: next })
      // 공연을 보다가 떠나도 기록은 남는다
      if (next.ok) onClear(next.score, now)
    }
    const fall = next.cases.findIndex((c) => !c.ok)
    const shown = playsOf(level, story, now).slice(0, fall < 0 ? undefined : fall + 1)
    stage.current?.scrollIntoView({ block: 'nearest' })
    start({ circuit: now, stops: shown.map(({ acts, finish }) => curtain(acts, finish)) })
  }

  /** 결과가 뜨면 버튼이 밀리고 이름도 바뀐다. 건너뛰려고 이어 누른 것이 그 자리에 온 다른 것을 누르지 않게 한다 */
  const dropLate = (e: MouseEvent) => {
    const end = ended.current
    if (!end || e.timeStamp - end.at > DOUBLE) return
    const { left, right, top, bottom } = end.spot
    const there = e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom
    if (!there && !button.current?.contains(e.target as Node)) return
    end.at = e.timeStamp
    e.preventDefault()
    e.stopPropagation()
  }

  const failed = result && !result.cases[index].ok ? result.cases[index] : null
  const mismatch = useMemo(() => result && firstMismatch(level, result.cases[index], rows), [level, result, index, rows])
  const guide = level.id === '1-1' && !result?.ok ? guideStep(circuit, editor.tool) : null
  const message = notice ? <p data-testid="notice">{notice.text}</p>
    : showing ? <p><span className={p.step}>{index + 1}/{level.cases.length}</span>{level.cases[index].note}</p>
      : guide ? <Guide guide={guide} />
        : <p className={p.quiet}>{editor.moving ? '옮길 칸을 누르거나 고른 것을 끌어 옮기세요' : toolHint(editor.tool, level.chapter)}</p>
  const calling = guide?.cue?.kind === 'verify' && !failed && !showing

  return (
    <main className={story ? s.staged : s.play} onClickCapture={dropLate}>
      <div className={s.first}>
        <TopBar
          code={level.id} name={level.name} task={level.desc} score={score(circuit)} par={par(level)}
          onExit={onExit} onShare={() => share(onShare)}
        />
        {story && (
          <div className={s.scene} ref={stage}>
            <Scene story={story} acts={acts} playhead={playhead} calm={calm} />
          </div>
        )}
        <div className={s.main}>
          <Board
            store={store} editor={editor} rec={rec} playhead={playhead} shoots={false} onFire={() => {}} spotRef={spotRef}
            lively={isLively(level)} cue={guide?.cue ?? null} message={message} hushed={notice !== null}
            verdict={failed && <Failure level={level} result={failed} why={why(index)} tick={mismatch} onGo={(t) => playhead.seek(t)} />}
            bar={editor.selection.length > 0 && <NodeBar editor={editor} dispatch={store.dispatch} onCopy={copy} />}
          />
          <ToolBar
            editor={editor} canPaste={canPaste}
            onTool={(tool) => store.dispatch({ type: 'tool', tool })}
            onUndo={() => store.dispatch({ type: 'undo' })}
            onRedo={() => store.dispatch({ type: 'redo' })}
            onPaste={paste}
            onReset={() => store.dispatch({ type: 'reset', circuit: newBoard(level) })}
          >
            <button
              className={`${calling ? p.verifyCalling : p.verify} ${story ? p.renamed : ''}`} data-testid="verify" ref={button}
              // 눌러 둔 엔터로 시작과 건너뛰기를 되풀이하지 않는다
              onKeyDown={(e) => { if (story && e.repeat && e.key === 'Enter') e.preventDefault() }}
              onClick={(e) => {
                if (!story) verify()
                // 이어서 누르는 중에는 다시 시작하지 않는다. 방금 뜬 결과가 사라진다
                else if (!showing) {
                  if (e.detail > 1) return
                  started.current = e.timeStamp
                  perform(story)
                // 두 번 누르기의 둘째 누름으로 건너뛰지 않는다
                } else if (e.timeStamp - started.current > (e.detail > 1 ? DOUBLE : TWICE)) {
                  markEnd()
                  skip()
                }
              }}
            >
              {!story ? '검증' : showing ? '건너뛰기' : '해보기'}
            </button>
          </ToolBar>
        </div>
      </div>
      <div className={s.time}>
        <Transport playhead={playhead} end={level.end} sound={isLively(level)} />
        <Timeline rows={rows} first={rec.first} last={rec.last} settle={level.settle} mismatch={mismatch} playhead={playhead} />
      </div>
      <aside className={s.side}>
        {result?.ok && !closed && (
          <Cleared
            level={level} title={story?.done ?? '모두 통과했어요'} score={result.score} par={par(level)} best={best} onNext={onNext} onExit={onExit}
            onClose={() => setClosed(true)}
          />
        )}
        <CasePanel
          level={level} current={index} result={result} title={story ? '일어날 일' : '시험할 경우'} why={why}
          onPick={(i) => openCase(i, judged)}
        />
        <Hints hints={level.hints} />
      </aside>
    </main>
  )
}

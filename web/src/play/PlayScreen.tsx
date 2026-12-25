import { useMemo, useState } from 'react'
import { newBoard, score } from '../core/circuit.ts'
import { expand } from '../core/expand.ts'
import { grade, par } from '../core/grade.ts'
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
import s from './screen.module.css'
import { usePlayback, useShortcuts, useWorkbench } from './useWorkbench.ts'

const configOf = (level: LevelDef): EditorConfig => (
  { cols: level.cols, rows: level.rows, titles: titlesOf(level), parts: level.palette }
)

function record(level: LevelDef, circuit: Circuit, index: number): Recording {
  const expanded = expand(circuit)
  return traceRecording(expanded, runTrace(expanded.net, level.cases[index].inputs, level.end), level.settle)
}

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

/** 실패한 이유와, 예시와 처음 달라지는 틱으로 가는 버튼 */
function Failure({ level, result, tick, onGo }: {
  level: LevelDef; result: CaseResult; tick: number | null; onGo(tick: number): void
}) {
  const where = tick === null ? [] : [mismatchText(level, result, tick)]
  return (
    <>
      <p className={p.reason} data-testid="reason"><b>실패</b> {[...reasons(level, result), ...where].join('. ')}</p>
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
  const result = graded?.circuit === circuit ? graded.result : null

  /** 케이스를 고른다. 실패한 케이스면 예시와 처음 달라지는 틱에 세우고, 아니면 처음부터 재생한다 */
  const openCase = (i: number, judged: GradeResult | null) => {
    setIndex(i)
    const now = store.get().circuit
    const off = judged && !judged.cases[i].ok
      ? firstMismatch(level, judged.cases[i], levelRows(level, now, record(level, now, i), record(level, level.reference, i)))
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

  const failed = result && !result.cases[index].ok ? result.cases[index] : null
  const mismatch = useMemo(() => result && firstMismatch(level, result.cases[index], rows), [level, result, index, rows])
  const guide = level.id === '1-1' && !result?.ok ? guideStep(circuit, editor.tool) : null
  const message = notice ? <p data-testid="notice">{notice.text}</p>
    : guide ? <Guide guide={guide} />
      : <p className={p.quiet}>{editor.moving ? '옮길 칸을 누르거나 고른 것을 끌어 옮기세요' : toolHint(editor.tool, level.chapter)}</p>
  const calling = guide?.cue?.kind === 'verify' && !failed

  return (
    <main className={s.play}>
      <TopBar
        code={level.id} name={level.name} task={level.desc} score={score(circuit)} par={par(level)}
        onExit={onExit} onShare={() => share(onShare)}
      />
      <div className={s.main}>
        <Board
          store={store} editor={editor} rec={rec} playhead={playhead} shoots={false} onFire={() => {}} spotRef={spotRef}
          lively={isLively(level)} cue={guide?.cue ?? null} message={message} hushed={notice !== null}
          verdict={failed && <Failure level={level} result={failed} tick={mismatch} onGo={(t) => playhead.seek(t)} />}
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
          <button className={calling ? p.verifyCalling : p.verify} data-testid="verify" onClick={verify}>검증</button>
        </ToolBar>
      </div>
      <div className={s.time}>
        <Transport playhead={playhead} end={level.end} sound={isLively(level)} />
        <Timeline rows={rows} first={rec.first} last={rec.last} settle={level.settle} mismatch={mismatch} playhead={playhead} />
      </div>
      <aside className={s.side}>
        {result?.ok && !closed && (
          <Cleared
            level={level} score={result.score} par={par(level)} best={best} onNext={onNext} onExit={onExit}
            onClose={() => setClosed(true)}
          />
        )}
        <CasePanel
          level={level} current={index} result={result}
          onPick={(i) => openCase(i, result)}
        />
        <Hints hints={level.hints} />
      </aside>
    </main>
  )
}

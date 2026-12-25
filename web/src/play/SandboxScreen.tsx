import { useMemo, useState, useSyncExternalStore } from 'react'
import { FREE_BOARD, emptyCircuit, score } from '../core/circuit.ts'
import type { Circuit } from '../core/types.ts'
import { Board } from './board/Board.tsx'
import type { EditorConfig } from './logic/editor.ts'
import { SELECT_HINT } from './logic/guide.ts'
import { Playhead } from './logic/playhead.ts'
import { LiveRun } from './logic/recording.ts'
import { freeRows } from './logic/rows.ts'
import { NodeBar } from './panels/NodeBar.tsx'
import { Timeline } from './panels/Timeline.tsx'
import { ToolBar } from './panels/ToolBar.tsx'
import { TopBar } from './panels/TopBar.tsx'
import { Transport } from './panels/Transport.tsx'
import p from './panels/panels.module.css'
import type { SandboxScreenProps } from './props.ts'
import s from './screen.module.css'
import { usePlayback, useShortcuts, useWorkbench } from './useWorkbench.ts'

const CONFIG: EditorConfig = {
  ...FREE_BOARD, titles: {}, parts: ['neuron', 'seed', 'delay', 'memory', 'input', 'output', 'tonic'],
}

/** 기록이 늘어날 때마다 다시 그리는 부분을 여기로 가둔다 */
function LiveTimeline({ circuit, run, playhead }: { circuit: Circuit; run: LiveRun; playhead: Playhead }) {
  useSyncExternalStore(playhead.subscribe, () => run.last)
  const rows = freeRows(circuit, run, CONFIG.titles)
  if (rows.length === 0) return <p className={p.empty}>입력과 출력을 놓으면 여기에 신호가 기록돼요</p>
  return <Timeline rows={rows} first={run.first} last={run.last} settle={null} playhead={playhead} />
}

export function SandboxScreen({ initial, onChange, onExit, onShare, visiting }: SandboxScreenProps) {
  const bench = useWorkbench(CONFIG, () => initial ?? emptyCircuit(), onChange)
  const { store, editor, spotRef, copy, paste, share, canPaste } = bench
  const { circuit, notice, moving, tool } = editor

  const run = useMemo(() => new LiveRun(circuit), [circuit])
  const [playhead] = useState(() => new Playhead(run))
  usePlayback(playhead, run)
  useShortcuts(bench, playhead)
  const playing = useSyncExternalStore(playhead.subscribe, () => playhead.playing)

  const fire = (id: number) => {
    // 지난 틱을 보고 있었다면 지금으로 돌아와서 쏜다
    if (playhead.tick < run.last) {
      const wasPlaying = playhead.playing
      playhead.seek(run.last)
      if (wasPlaying) playhead.play()
    }
    run.fire(id)
    playhead.emit()
    if (!playhead.playing) store.dispatch({ type: 'say', text: '다음 틱에 1발 들어가요' })
  }

  const hint = moving ? '옮길 칸을 누르거나 고른 것을 끌어 옮기세요'
    : playing ? '입력을 누르면 다음 틱에 1발 들어가요'
      : tool === 'erase' ? '누르거나 문질러서 지우세요'
        : tool === 'select' ? SELECT_HINT
          : '빈 칸을 눌러 놓고 끌어서 이으세요. 선을 누르면 흥분과 억제가 바뀌어요'

  return (
    <main className={s.free}>
      <div className={s.first}>
        <TopBar
          code="" name="자유 편집" task="부품을 마음대로 놓고 입력을 직접 쏠 수 있어요." score={score(circuit)} par={null}
          onExit={onExit} onShare={() => share(onShare)} visiting={visiting}
        />
        <div className={s.main}>
          <Board
            store={store} editor={editor} rec={run} playhead={playhead} shoots verdict={null} hushed={false} onFire={fire} spotRef={spotRef} cue={null} lively={false}
            message={notice ? <p data-testid="notice">{notice.text}</p> : <p className={p.quiet}>{hint}</p>}
            bar={editor.selection.length > 0 && (
              <NodeBar editor={editor} dispatch={store.dispatch} onCopy={copy} onFire={fire} />
            )}
          />
          <ToolBar
            editor={editor} canPaste={canPaste}
            onTool={(next) => store.dispatch({ type: 'tool', tool: next })}
            onUndo={() => store.dispatch({ type: 'undo' })}
            onRedo={() => store.dispatch({ type: 'redo' })}
            onPaste={paste}
            onReset={() => store.dispatch({ type: 'reset', circuit: emptyCircuit() })}
          />
        </div>
      </div>
      <div className={s.time}>
        <Transport playhead={playhead} end={null} />
        <LiveTimeline circuit={circuit} run={run} playhead={playhead} />
      </div>
    </main>
  )
}

import { type PointerEvent, memo, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Playhead } from '../logic/playhead.ts'
import type { Row } from '../logic/rows.ts'
import s from './timeline.module.css'

const ROW = 24
const RULER = 26
/** 한 틱의 최소 폭. 이보다 좁아지면 가로로 스크롤한다 */
const MIN_TICK = 10
/** 달라지는 틱에 붙는 이름표의 폭 */
const LABEL = 38

interface Props {
  rows: readonly Row[]
  first: number
  last: number
  /** 관찰 창의 첫 틱. 자유 편집기에는 관찰 창이 없어 null */
  settle: number | null
  /** 예시와 처음 달라지는 틱. 실패한 케이스가 아니면 null */
  mismatch?: number | null
  playhead: Playhead
}

interface TrackProps { row: Row; y: number; x(t: number): number; w: number; width: number }

function Track({ row, y, x, w, width }: TrackProps) {
  const bar = Math.min(8, w - 3)
  const single = row.marks.filter((m) => m.n === 1)
  const several = row.marks.filter((m) => m.n > 1)
  const limit = row.earliest
  return (
    <g data-row={row.key} data-marks={row.marks.map((m) => (m.n > 1 ? `${m.t}x${m.n}` : m.t)).join(' ')}>
      <path className={s.base} d={`M0 ${y + ROW - 0.5}H${width}`} />
      {limit !== undefined && (
        <>
          <rect className={s.tooEarly} x={x(0)} y={y + 3} width={Math.max(0, x(limit) - x(0))} height={ROW - 7} />
          <path className={s.limit} d={`M${x(limit)} ${y + 1}V${y + ROW - 2}`} />
          <text className={s.limitText} x={x(limit) - 4} y={y + 16}>{limit}틱부터</text>
        </>
      )}
      <path
        className={row.kind === 'in' ? s[`in${row.tint}`] : row.kind === 'out' ? s.out : s.example}
        d={single.map((m) => `M${x(m.t) + (w - bar) / 2} ${y + 5}h${bar}v${ROW - 10}h${-bar}z`).join('')}
      />
      {several.map((m) => (
        <text key={m.t} className={row.kind === 'example' ? s.manyExample : s.many} x={x(m.t) + w / 2} y={y + 17}>{m.n}</text>
      ))}
    </g>
  )
}

const Tracks = memo(function Tracks({ rows, first, last, settle, w, width }: Omit<Props, 'playhead' | 'mismatch'> & { w: number; width: number }) {
  const x = (t: number) => (t - first) * w
  const height = RULER + rows.length * ROW
  const ticks: number[] = []
  for (let t = Math.max(0, Math.ceil(first / 5) * 5); t <= last; t += 5) ticks.push(t)
  return (
    <>
      {settle !== null && (
        <>
          <rect className={s.watch} x={x(settle)} y={0} width={x(last + 1) - x(settle)} height={height} />
          {settle > 0 && <text className={s.zone} x={x(0) + 4} y={11}>세지 않아요</text>}
          <text className={s.zone} x={x(settle) + 4} y={11}>관찰</text>
        </>
      )}
      {ticks.map((t) => (
        <g key={t}>
          <path className={s.grid} d={`M${x(t) + w / 2} ${RULER}V${height}`} />
          <text className={s.tick} x={x(t) + w / 2} y={23}>{t}</text>
        </g>
      ))}
      {rows.map((row, i) => <Track key={row.key} row={row} y={RULER + i * ROW} x={x} w={w} width={width} />)}
    </>
  )
})

/** 예시와 처음 달라지는 틱: 칸을 두르는 선과 곱표, 글자 */
function MismatchMark({ t, first, last, settle, w, height }: {
  t: number; first: number; last: number; settle: number; w: number; height: number
}) {
  const x = (t - first) * w
  // 글자는 오른쪽에 둔다. 끝이라 자리가 없거나 "관찰" 과 겹치면 왼쪽이다
  const cramped = x + w + LABEL > (last + 1 - first) * w
  const overZone = settle >= t && (settle - t) * w < LABEL + w && x > LABEL * 2.5
  const at = cramped || overZone ? x - LABEL - 6 : x + w + 6
  return (
    <g className={s.mismatch} data-testid="mismatch" data-tick={t}>
      <rect className={s.mismatchCell} x={x + 0.75} y={RULER} width={w - 1.5} height={height - RULER - 1} />
      <rect className={s.mismatchBack} x={at - 2} y={1} width={LABEL} height={13} />
      <path className={s.mismatchCross} d={`M${at + 1} 3.5l7 7m0 -7l-7 7`} />
      <text x={at + 12} y={11}>다름</text>
    </g>
  )
}

function Cursor({ playhead, first, w, height }: { playhead: Playhead; first: number; w: number; height: number }) {
  const tick = useSyncExternalStore(playhead.subscribe, () => playhead.tick)
  const x = (tick - first) * w
  return (
    <g className={s.cursor} transform={`translate(${x} 0)`}>
      <rect className={s.cursorBand} width={w} height={height} />
      <path className={s.cursorLine} d={`M${w / 2} 0V${height}`} />
      <path className={s.cursorGrip} d={`M${w / 2 - 6} 0H${w / 2 + 6}V7L${w / 2} 13L${w / 2 - 6} 7Z`} />
    </g>
  )
}

export function Timeline({ rows, first, last, settle, mismatch = null, playhead }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const el = scroller.current!
    const names = el.firstElementChild!
    const measure = () => setRoom(el.clientWidth - names.clientWidth - 1)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    watch.observe(names)
    return () => watch.disconnect()
  }, [])

  // 끝없는 실행은 칸 폭이 흔들리지 않게 고정한다
  const count = last - first + 1
  const w = settle === null ? 14 : Math.max(MIN_TICK, room / count)
  const width = Math.max(count * w, settle === null ? room : 0)
  const height = RULER + rows.length * ROW

  const dragging = useRef(false)
  // 커서가 보이는 범위를 벗어나면 따라간다
  useLayoutEffect(() => {
    const el = scroller.current!
    const follow = () => {
      const x = (playhead.tick - first) * w
      const margin = Math.min(48, room / 4)
      const hidden = x + w <= el.scrollLeft || x >= el.scrollLeft + room
      // 보이지 않던 틱으로 건너뛰면 앞뒤가 함께 보이게 가운데에 둔다. 끄는 중에는 넘어간 만큼만 따라간다
      if (hidden && !dragging.current) el.scrollLeft = x - room / 2
      else if (x < el.scrollLeft + margin) el.scrollLeft = x - margin
      else if (x + w > el.scrollLeft + room - margin) el.scrollLeft = x + w - room + margin
    }
    follow()
    return playhead.subscribe(follow)
  }, [playhead, first, w, room])

  const track = useRef<SVGSVGElement>(null)
  const seek = (e: PointerEvent) => {
    const box = track.current!.getBoundingClientRect()
    playhead.seek(first + Math.floor((e.clientX - box.left) / w))
  }

  return (
    <div className={s.scroller} ref={scroller}>
      <div className={s.names}>
        <div style={{ height: RULER }} />
        {rows.map((row) => (
          <div key={row.key} className={row.kind === 'example' ? s.nameExample : s.name} style={{ height: ROW }}>
            {row.kind === 'in' && <i className={s[`swatch${row.tint}`]} />}
            <span title={row.name}>{row.name}</span>
          </div>
        ))}
      </div>
      <svg
        ref={track}
        className={s.track}
        width={width}
        height={height}
        role="img"
        aria-label="타임라인. 끌면 그 틱의 상태를 볼 수 있어요. 화살표 키로 한 틱씩 움직여요"
        data-testid="timeline"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          dragging.current = true
          seek(e)
        }}
        onLostPointerCapture={() => { dragging.current = false }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e) }}
      >
        {room > 0 && <Tracks rows={rows} first={first} last={last} settle={settle} w={w} width={width} />}
        {mismatch !== null && settle !== null && (
          <MismatchMark t={mismatch} first={first} last={last} settle={settle} w={w} height={height} />
        )}
        <Cursor playhead={playhead} first={first} w={w} height={height} />
      </svg>
    </div>
  )
}

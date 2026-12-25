import { type ReactNode, useState } from 'react'
import type { Score } from '../../core/types.ts'
import { Icon } from './Icon.tsx'
import s from './panels.module.css'

interface Props {
  /** 레벨 번호. 자유 편집기면 '' */
  code: string
  name: string
  task: ReactNode
  score: Score
  par: Score | null
  onExit(): void
  onShare(): void
  visiting?: boolean
}

/** panels.module.css 의 낮은 폰과 같다 */
const LOW = '(max-width: 959px) and (max-height: 619px)'

function Count({ name, value, par }: { name: string; value: number; par?: number }) {
  return (
    <span className={s.count}>
      {name} <b>{value}</b>
      {par !== undefined && <small> / 기준 {par}</small>}
    </span>
  )
}

export function TopBar({ code, name, task, score, par, onExit, onShare, visiting }: Props) {
  // 낮은 폰에서 공유받은 회로를 열면 과제를 접어 판에 자리를 준다
  const [open, setOpen] = useState(() => !(visiting && matchMedia(LOW).matches))
  return (
    <header className={s.top}>
      <button className={s.textKey} onClick={onExit}><Icon name="list" size={18} />목록</button>
      <h1 className={s.levelName}>{code && <span>{code}</span>}{name}</h1>
      <button className={s.fold} aria-expanded={open} aria-label={open ? '과제 접기' : '과제 펴기'} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'up' : 'down'} />
      </button>
      <p className={open ? s.task : s.taskShut}>{task}</p>
      <div className={s.score} data-testid="score">
        <Count name="뉴런" value={score.neurons} par={par?.neurons} />
        <Count name="시냅스" value={score.synapses} par={par?.synapses} />
      </div>
      <button className={s.shareKey} onClick={onShare}><Icon name="share" size={18} />공유</button>
    </header>
  )
}

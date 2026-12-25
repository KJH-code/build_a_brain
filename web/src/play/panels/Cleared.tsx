import type { LevelDef, Score } from '../../core/types.ts'
import { Icon } from './Icon.tsx'
import s from './panels.module.css'

interface Props {
  level: LevelDef
  title: string
  score: Score
  par: Score
  /** 저장된 내 최고 기록. 없으면 null */
  best: Score | null
  onNext: (() => void) | null
  onExit(): void
  onClose(): void
}

function Line({ name, score }: { name: string; score: Score }) {
  return (
    <tr>
      <th scope="row">{name}</th>
      <td>{score.neurons}</td>
      <td>{score.synapses}</td>
    </tr>
  )
}

export function Cleared({ level, title, score, par, best, onNext, onExit, onClose }: Props) {
  return (
    <section className={s.cleared} data-testid="cleared" aria-label="통과">
      <button className={s.clearedClose} aria-label="닫기" onClick={onClose}><Icon name="close" /></button>
      <h2 className={s.clearedTitle}>{title}</h2>
      <p>{level.learned}</p>
      <table className={s.scores}>
        <thead><tr><td /><th scope="col">뉴런</th><th scope="col">시냅스</th></tr></thead>
        <tbody>
          <Line name="이번" score={score} />
          <Line name="기준 기록" score={par} />
          {best && <Line name="최고 기록" score={best} />}
        </tbody>
      </table>
      <div className={s.clearedActions}>
        <button className={s.primary} onClick={onNext ?? onExit}>{onNext ? '다음 레벨' : '목록으로'}</button>
        <button className={s.plain} onClick={onClose}>더 줄여 보기</button>
      </div>
    </section>
  )
}

import { useState } from 'react'
import { expected } from '../../core/grade.ts'
import type { GradeResult, LevelDef } from '../../core/types.ts'
import { reasons, wantText } from '../logic/verdict.ts'
import { Icon } from './Icon.tsx'
import s from './panels.module.css'

interface Props {
  level: LevelDef
  current: number
  result: GradeResult | null
  title: string
  /** 실패한 케이스에서 틱 이야기보다 먼저 할 말 */
  why(index: number): string[]
  onPick(index: number): void
}

export function CasePanel({ level, current, result, title, why, onPick }: Props) {
  const wants = expected(level)
  return (
    <section className={s.block}>
      <h2 className={s.heading}>{title}</h2>
      <ol className={s.cases}>
        {level.cases.map((c, i) => {
          const graded = result?.cases[i]
          const verdict = graded && (graded.ok ? 'pass' : 'fail')
          return (
            <li key={c.note}>
              <button
                className={s.case} data-case-index={i} data-verdict={verdict} aria-pressed={i === current}
                onClick={() => onPick(i)}
              >
                <span className={s.caseNumber}>{i + 1}</span>
                <span className={s.caseText}>
                  {c.note}
                  <small>{wantText(level, wants[i])}</small>
                  {graded && !graded.ok && [...why(i), ...reasons(level, graded)].map((line) => <small key={line} className={s.why}>{line}</small>)}
                </span>
                {verdict && (
                  <span className={verdict === 'pass' ? s.pass : s.fail}>
                    <Icon name={verdict === 'pass' ? 'check' : 'close'} size={16} />
                    {verdict === 'pass' ? '통과' : '실패'}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function Hints({ hints }: { hints: readonly string[] }) {
  const [open, setOpen] = useState(0)
  if (hints.length === 0) return null
  return (
    <section className={s.block}>
      <h2 className={s.heading}>힌트</h2>
      {open > 0 && (
        <ol className={s.hints} data-testid="hints">
          {hints.slice(0, open).map((hint) => <li key={hint}>{hint}</li>)}
        </ol>
      )}
      {open < hints.length && (
        <button className={s.plain} onClick={() => setOpen(open + 1)}>
          {open === 0 ? '힌트 하나 열기' : '다음 힌트 열기'} ({open}/{hints.length})
        </button>
      )}
    </section>
  )
}

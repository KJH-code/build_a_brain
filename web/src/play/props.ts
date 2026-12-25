import type { Circuit, LevelDef, Score } from '../core/types.ts'

/** 레벨 화면. 저장·이동은 모른다. 바깥(app)이 콜백으로 처리한다. */
export interface PlayScreenProps {
  level: LevelDef
  /** 저장된 회로. 없으면 null -> 빈 판에서 시작 */
  initial: Circuit | null
  /** 저장된 내 최고 기록. 없으면 null */
  best: Score | null
  /** 회로가 바뀔 때마다 (자동 저장용) */
  onChange(circuit: Circuit): void
  /** 모든 케이스를 통과했을 때 */
  onClear(score: Score, circuit: Circuit): void
  onExit(): void
  /** 다음 레벨로. 마지막 레벨이면 null */
  onNext: (() => void) | null
  /** 공유 링크 만들기. 성공하면 true */
  onShare(circuit: Circuit): Promise<boolean>
  /** 공유받은 회로를 보는 중. 위에 띠가 붙어 자리가 좁다 */
  visiting?: boolean
}

/** 자유 편집기. 장치를 마음대로 놓고 입력을 손으로 쏜다. */
export interface SandboxScreenProps {
  initial: Circuit | null
  onChange(circuit: Circuit): void
  onExit(): void
  onShare(circuit: Circuit): Promise<boolean>
  /** 공유받은 회로를 보는 중. 위에 띠가 붙어 자리가 좁다 */
  visiting?: boolean
}

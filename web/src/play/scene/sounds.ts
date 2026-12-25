import type { SoundName } from '../synth.ts'
import type { Acts } from './acts.ts'

/** 몸이 내는 소리 하나. t 틱에 들어설 때 울린다 */
export interface Noise { t: number; name: SoundName }

/** 출력이 신호를 받을 때마다 난다 */
export const eachTime = (output: string, name: SoundName) => (acts: Acts): Noise[] => (
  acts.outputs[output].map(({ t }) => ({ t, name }))
)

/** 매 틱 이어지는 신호: 이어지기 시작할 때와 끊길 때만 난다. 틱마다 울리면 귀에 거슬린다 */
export const heldAs = (output: string, start: SoundName, stop: SoundName) => (acts: Acts): Noise[] => {
  const on = new Set(acts.outputs[output].map(({ t }) => t))
  return [...on].flatMap((t): Noise[] => [
    ...(on.has(t - 1) ? [] : [{ t, name: start }]),
    ...(on.has(t + 1) || t === acts.end ? [] : [{ t: t + 1, name: stop }]),
  ])
}

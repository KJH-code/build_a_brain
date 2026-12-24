import type { Clip } from '../../core/circuit.ts'

/** 복사한 조각. 화면을 옮겨도 남아서 다른 레벨에 붙일 수 있다. */
let held: Clip | null = null
const listeners = new Set<() => void>()

export const clipboard = {
  get: (): Clip | null => held,
  set(clip: Clip): void {
    held = clip
    listeners.forEach((listener) => listener())
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}

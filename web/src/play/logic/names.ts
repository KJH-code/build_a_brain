import type { CircuitNode, LevelDef, NodeKind } from '../../core/types.ts'

export const KIND_NAME: Record<NodeKind, string> = {
  neuron: '뉴런', delay: '지연선', memory: '기억', input: '입력', output: '출력', tonic: '상시 발화',
}

/** 장치 이름(영문 키) -> 화면에 보일 이름. 없으면 이름 그대로 보인다 */
export type Titles = Readonly<Record<string, string>>

export function titlesOf(level: Pick<LevelDef, 'inputs' | 'outputs'>): Titles {
  return Object.fromEntries([...level.inputs, ...level.outputs].map((d) => [d.name, d.title]))
}

export function nodeName(n: Pick<CircuitNode, 'kind' | 'label'>, titles: Titles): string {
  return (Object.hasOwn(titles, n.label) ? titles[n.label] : n.label) || KIND_NAME[n.kind]
}

/** 받침에 맞는 조사를 붙인다. 숫자는 읽는 소리(영, 일, 이...)를 따르고, 그 밖의 글자는 받침 없는 쪽을 쓴다. */
export function josa(word: string, closed: string, open: string): string {
  if (/[013678]$/.test(word)) return word + closed
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return word + (code >= 0 && code < 11172 && code % 28 > 0 ? closed : open)
}

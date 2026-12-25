import { describe, expect, it } from 'vitest'
import { addNode, connect, newBoard, toggleWire } from '../../core/circuit.ts'
import { expand } from '../../core/expand.ts'
import { expected, grade } from '../../core/grade.ts'
import { runTrace } from '../../core/trace.ts'
import type { Circuit, LevelDef } from '../../core/types.ts'
import { findLevel } from '../../levels/index.ts'
import { traceRecording } from '../logic/recording.ts'
import { type Acts, actsOf } from './acts.ts'
import { curtain, storyOf } from './stories.ts'

/** 판 위에 손으로 짓듯 회로를 만든다. 칸이 모자라면 판을 넓힌다 */
class Maker {
  c: Circuit
  private spot = 0

  constructor(level: LevelDef) {
    this.c = newBoard(level)
  }

  get inputs(): number[] { return this.c.nodes.filter((n) => n.kind === 'input').map((n) => n.id) }
  get input(): number | undefined { return this.inputs[0] }
  get outputs(): number[] { return this.c.nodes.filter((n) => n.kind === 'output').map((n) => n.id) }
  get output(): number { return this.outputs[0] }

  neuron(seed = 0): number {
    this.spot += 1
    const next = addNode(this.c, { kind: 'neuron', gx: this.spot % 40, gy: 10 + Math.floor(this.spot / 40), seed }, 40, 40)
    if (!next) throw new Error('놓을 칸이 없다')
    this.c = next.circuit
    return next.id
  }

  link(src: number, dst: number, stops = false): this {
    this.c = connect(this.c, src, 'out', dst, 'in')!
    if (stops) this.c = toggleWire(this.c, this.c.wires.length - 1)
    return this
  }

  /** from 에서 뉴런 n 개를 거쳐 출력까지 */
  chain(from: number, n: number, to = this.output): this {
    let at = from
    for (let i = 0; i < n; i++) {
      const id = this.neuron()
      this.link(at, id)
      at = id
    }
    return this.link(at, to)
  }
}

/** 신호가 나오는 곳: 입력이 있으면 입력, 없으면 씨앗 */
const source = (m: Maker) => m.input ?? m.neuron(1)

export function circuits(level: LevelDef): Record<string, Circuit> {
  const make = (build: (m: Maker) => void) => {
    const m = new Maker(level)
    build(m)
    return m.c
  }
  const out: Record<string, Circuit> = {
    '빈 판': make(() => {}),
    '참조 해답': level.reference,
    '자기 고리와 씨앗': make((m) => { const n = m.neuron(1); m.link(n, n).link(n, m.output) }),
    '자기 고리 둘 (매 틱 2발)': make((m) => {
      for (const n of [m.neuron(1), m.neuron(1)]) m.link(n, n).link(n, m.output)
    }),
    '입력으로 켜지는 자기 고리': make((m) => { const n = m.neuron(); m.link(source(m), n).link(n, n).link(n, m.output) }),
    '씨앗 여러 개를 담은 뉴런': make((m) => { m.link(m.neuron(5), m.output) }),
    '억제선 하나': make((m) => { m.link(source(m), m.output, true) }),
    '한 발은 막고 한 발은 보낸다': make((m) => { const s = source(m); m.link(s, m.output, true).chain(s, 3) }),
    '고리를 나중에 끈다': make((m) => {
      const n = m.neuron(1)
      const stop = m.neuron(1)
      const relay = m.neuron()
      m.link(n, n).link(n, m.output).link(stop, relay).link(relay, n, true)
    }),
    '한 틱에 2발': make((m) => {
      const s = source(m)
      const [a, b] = [m.neuron(), m.neuron()]
      m.link(s, a).link(s, b).link(a, m.output).link(b, m.output)
    }),
    // 넘친 만큼 거르면 합은 맞는다. 심장은 채점의 이 규칙을 그대로 따른다
    '두 틱에 한 번 2발과 한 번 더': make((m) => {
      for (let i = 0; i < 2; i++) {
        const [a, b] = [m.neuron(1), m.neuron()]
        m.link(a, b).link(b, a).link(b, m.output)
      }
      m.chain(m.neuron(1), 8)
    }),
    '세 틱에 한 번': make((m) => {
      const [a, b, c] = [m.neuron(1), m.neuron(), m.neuron()]
      m.link(a, b).link(b, c).link(c, a).link(a, m.output)
    }),
  }
  for (let n = 0; n <= 14; n++) {
    out[`뉴런 ${n}개 사슬`] = make((m) => { m.chain(source(m), n) })
    out[`씨앗에서 ${n}개 사슬`] = make((m) => { m.chain(m.neuron(1), n) })
    out[`${n}개와 5개 두 갈래`] = make((m) => { const s = source(m); m.chain(s, n).chain(s, 5) })
    // 같은 두 부품 사이에는 선을 하나만 둘 수 있다
    if (n > 0) out[`한 틱에 2발, ${n}틱 늦게`] = make((m) => {
      const s = source(m)
      m.chain(s, n)
      m.chain(s, n)
    })
  }
  // 장치가 여럿이면 짝마다 이어 본다
  const sample = new Maker(level)
  sample.inputs.forEach((_, i) => sample.outputs.forEach((__, j) => {
    for (const n of [0, 1, 4]) {
      out[`입력 ${i} 에서 ${n}개 거쳐 출력 ${j}`] = make((m) => { m.chain(m.inputs[i], n, m.outputs[j]) })
    }
  }))
  if (sample.inputs.length > 1) {
    out['모든 입력을 출력마다'] = make((m) => m.inputs.forEach((s) => m.outputs.forEach((o) => m.link(s, o))))
    out['첫 입력은 보내고 나머지는 막는다'] = make((m) => m.inputs.forEach((s, i) => m.link(s, m.output, i > 0)))
  }
  // 거의 맞는 회로: 참조 해답에서 선 하나를 지우거나 뒤집거나, 무언가를 하나 더한다
  level.reference.wires.forEach((_, i) => {
    out[`해답에서 ${i}번 선이 없다`] = { ...level.reference, wires: level.reference.wires.filter((__, k) => k !== i) }
    out[`해답에서 ${i}번 선이 반대다`] = toggleWire(level.reference, i)
  })
  const extra = (build: (m: Maker) => void) => make((m) => { m.c = level.reference; build(m) })
  sample.outputs.forEach((_, j) => {
    out[`해답과 씨앗 하나, 출력 ${j}`] = extra((m) => { m.chain(m.neuron(1), 2, m.outputs[j]) })
    out[`해답과 막는 씨앗, 출력 ${j}`] = extra((m) => { m.link(m.neuron(3), m.outputs[j], true) })
    out[`해답과 쉬지 않는 뉴런, 출력 ${j}`] = extra((m) => { const n = m.neuron(1); m.link(n, n).link(n, m.outputs[j]) })
  })
  return out
}

/** 회로를 i 번째 케이스로 돌린 사실 */
export const play = (level: LevelDef, circuit: Circuit, i: number): Acts => {
  const expanded = expand(circuit)
  return actsOf(level, circuit, traceRecording(expanded, runTrace(expanded.net, level.cases[i].inputs, level.end), level.settle), expected(level)[i])
}

/** 장면마다 지켜야 하는 것. 레벨 id 하나를 받아 시험을 만든다 */
export function testScene(id: string): void {
  const level = findLevel(id)!
  const story = storyOf(id)!
  describe(`${id} 장면`, () => {
    const all = Object.entries(circuits(level)).flatMap(([name, circuit]) => {
      const { cases } = grade(level, circuit)
      return cases.map((judged, i) => ({ name: `${name}, 케이스 ${i + 1}`, judged, acts: play(level, circuit, i) }))
    })

    it('좋은 결말과 케이스 통과가 언제나 같다', () => {
      const wrong = all.filter(({ judged, acts }) => story.ending(acts).ok !== judged.ok).map(({ name }) => name)
      expect(wrong).toEqual([])
      // 두 결말을 모두 지나갔는지
      expect(new Set(all.map(({ judged }) => judged.ok)).size).toBe(2)
    })

    it('결말과 막이 내리는 틱은 필름 안의 정수다', () => {
      for (const { name, acts } of all) {
        const finish = story.ending(acts)
        for (const t of [finish.tick, curtain(acts, finish)]) {
          expect(Number.isInteger(t) && t >= 0 && t <= level.end, `${name}: ${t}`).toBe(true)
        }
        if (!finish.ok) expect(curtain(acts, finish)).toBe(finish.tick)
      }
    })

    it('자세는 시각만의 함수이고 모든 값이 유한하다', () => {
      // 긴 레벨은 듬성듬성 본다. 딱 떨어지지 않는 간격이라 위상이 골고루 섞인다
      const step = Math.max(0.1, (level.end + 2) / 263)
      const times = Array.from({ length: Math.floor((level.end + 2) / step) + 1 }, (_, i) => -1 + i * step)
      const odd: string[] = []
      for (const { name, acts } of all) {
        // 자세가 수만 건이라 하나씩 단언하면 느리다. 글로 바꿔 한꺼번에 견준다
        const at = (t: number) => {
          const pose = story.pose(acts, t)
          for (const [key, v] of Object.entries(pose)) if (!Number.isFinite(v)) odd.push(`${name}: ${t}틱의 ${key}`)
          return JSON.stringify(pose)
        }
        const forward = times.map(at)
        const backward = times.toReversed().map(at).toReversed()
        const moved = times.filter((_, i) => forward[i] !== backward[i])
        expect(moved, name).toEqual([])
      }
      expect(odd).toEqual([])
    // 회로와 케이스가 많은 레벨은 바쁜 기계에서 5초를 넘긴다
    }, 30_000)

    it('말은 해요체이고 케이스마다 틱마다 있다', () => {
      for (const { acts } of all) {
        const said = [story.ending(acts).text]
        for (let t = -1; t <= level.end; t++) said.push(story.say(acts, t))
        for (const text of said) expect(text).toMatch(/요$/)
      }
    })
  })
}

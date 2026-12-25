import { describe, expect, it } from 'vitest'
import { addNode, connect, newBoard, toggleWire } from '../../core/circuit.ts'
import { expand } from '../../core/expand.ts'
import { grade } from '../../core/grade.ts'
import { runTrace } from '../../core/trace.ts'
import type { Circuit, LevelDef } from '../../core/types.ts'
import { findLevel } from '../../levels/index.ts'
import { traceRecording } from '../logic/recording.ts'
import { type Acts, actsOf } from './acts.ts'
import * as eye from './eye.ts'
import { type Beat, swing } from './motion.ts'
import { curtain, storyOf } from './stories.ts'

const SCENES = ['1-1', '1-2', '1-3'].map((id) => ({ id, level: findLevel(id)!, story: storyOf(id)! }))

/** 판 위에 손으로 짓듯 회로를 만든다. 칸이 모자라면 판을 넓힌다 */
class Maker {
  c: Circuit
  private spot = 0

  constructor(level: LevelDef) {
    this.c = newBoard(level)
  }

  get input(): number | undefined { return this.c.nodes.find((n) => n.kind === 'input')?.id }
  get output(): number { return this.c.nodes.find((n) => n.kind === 'output')!.id }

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
  chain(from: number, n: number): this {
    let at = from
    for (let i = 0; i < n; i++) {
      const id = this.neuron()
      this.link(at, id)
      at = id
    }
    return this.link(at, this.output)
  }
}

/** 신호가 나오는 곳: 입력이 있으면 입력, 없으면 씨앗 */
const source = (m: Maker) => m.input ?? m.neuron(1)

function circuits(level: LevelDef): Record<string, Circuit> {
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
  return out
}

const play = (level: LevelDef, circuit: Circuit, i: number): Acts => {
  const expanded = expand(circuit)
  return actsOf(level, circuit, traceRecording(expanded, runTrace(expanded.net, level.cases[i].inputs, level.end), level.settle))
}

describe.each(SCENES)('$id 장면', ({ level, story }) => {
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
    const times = Array.from({ length: (level.end + 2) * 10 + 1 }, (_, i) => -1 + i / 10)
    for (const { name, acts } of all) {
      const forward = times.map((t) => story.pose(acts, t))
      const backward = times.toReversed().map((t) => story.pose(acts, t)).toReversed()
      expect(backward).toEqual(forward)
      const odd = forward.flatMap((p) => Object.entries(p)).filter(([, v]) => !Number.isFinite(v))
      expect(odd, name).toEqual([])
    }
  })

  it('말은 해요체이고 케이스마다 틱마다 있다', () => {
    for (const { acts } of all) {
      const said = [story.ending(acts).text]
      for (let t = -1; t <= level.end; t++) said.push(story.say(acts, t))
      for (const text of said) expect(text).toMatch(/요$/)
    }
  })
})

describe('몸의 움직임', () => {
  const MOVE = { wind: 0.2, reach: 0.3, hold: 0.8, back: 1.2, snap: 2 }
  const at = (beats: Beat[], time: number) => swing(beats, time, MOVE)

  it('받은 틱에 세우면 가장 강한 자세다. 바로 다음 틱에 또 와도 같다', () => {
    expect(at([{ t: 4 }], 4.5)).toBe(1)
    const row = [{ t: 4 }, { t: 5 }, { t: 6 }]
    for (const t of [4.5, 5.5, 6.5]) expect(at(row, t)).toBeCloseTo(1)
    // 사이에는 돌아온다
    expect(at(row, 4.95)).toBeLessThan(0.1)
  })

  it('튀지 않고 이어진다', () => {
    const beats = [{ t: 1 }, { t: 2 }, { t: 5 }]
    for (let t = -1; t < 9; t += 0.01) expect(Math.abs(at(beats, t + 0.01) - at(beats, t))).toBeLessThan(0.12)
  })

  it('신호가 없으면 가만히 있다', () => {
    for (const t of [-1, 0, 7.3]) expect(at([], t)).toBe(0)
  })
})

describe('먼지가 눈에 붙는 결말', () => {
  it('끝보다 두 틱 넘게 앞에서 벌어져, 아파하는 모습이 보인다', () => {
    const { level } = SCENES[0]
    const acts: Acts = { inputs: { eye: [2] }, outputs: { lid: [] }, settle: level.settle, end: level.end, earliest: level.earliest }
    const { fall, tick } = eye.ending(acts)
    expect(tick - fall!).toBeGreaterThan(2)
    expect(eye.pose(acts, fall!).tear).toBe(0)
    expect(eye.pose(acts, fall! + 0.5).squeeze).toBe(1)
    expect(eye.pose(acts, tick).tear).toBe(1)
  })

  it('언제 감든 통과하는 회로면 먼지가 눈동자에 닿지 않는다', () => {
    const { level } = SCENES[0]
    for (let hit = 3; hit <= level.end; hit++) {
      const acts: Acts = { inputs: { eye: [2] }, outputs: { lid: [{ t: hit, n: 1 }] }, settle: level.settle, end: level.end, earliest: level.earliest }
      expect(eye.ending(acts).ok).toBe(true)
      for (let t = -1; t <= level.end + 0.5; t += 0.05) {
        const { dust, dustX, dustY, lookX, lookY } = eye.pose(acts, t)
        const gap = Math.hypot(dustX - eye.GAZE[0] - lookX, dustY - eye.GAZE[1] - lookY)
        // 홍채의 반지름 34 와 큰 티끌의 반지름 7
        if (dust > 0) expect(gap, `${hit}틱에 감을 때 ${t.toFixed(2)}`).toBeGreaterThan(41)
      }
    }
  })
})

describe('결말의 문장과 틱', () => {
  const acts = (id: string, marks: [number, number][], dust = true): Acts => {
    const { level, story } = SCENES.find((x) => x.id === id)!
    return {
      inputs: id === '1-1' ? { eye: dust ? [2] : [] } : id === '1-2' ? { skin: [2] } : {},
      outputs: { [story.output]: marks.map(([t, n]) => ({ t, n })) },
      settle: level.settle, end: level.end, earliest: level.earliest,
    }
  }
  const finish = (id: string, marks: [number, number][], dust = true) => storyOf(id)!.ending(acts(id, marks, dust))
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i): [number, number] => [from + i, 1])

  it.each([
    ['1-1', [], 16, false], ['1-1', [[3, 1]], 3, true], ['1-1', [[0, 1]], 2, true], ['1-1', [[16, 1]], 16, true],
    ['1-1', [[3, 1], [7, 1]], 7, false], ['1-1', [[4, 2]], 4, false],
    ['1-2', [], 16, false], ['1-2', [[7, 1]], 7, false], ['1-2', [[8, 1]], 8, true], ['1-2', [[16, 1]], 16, true],
    ['1-2', [[8, 1], [11, 1]], 11, false], ['1-2', [[9, 2]], 9, false], ['1-2', [[1, 1], [9, 1]], 1, false],
    ['1-3', [], 8, false], ['1-3', [[0, 1]], 8, false], ['1-3', range(0, 24), 24, true], ['1-3', range(8, 23), 24, false],
    ['1-3', [...range(8, 11), ...range(13, 24)], 12, false], ['1-3', [...range(8, 23), [24, 2]], 24, false],
  ] as [string, [number, number][], number, boolean][])('%s %j', (id, marks, tick, ok) => {
    expect(finish(id, marks)).toMatchObject({ tick, ok })
  })

  it('먼지가 없는데 감으면 그 틱이 결말이다', () => {
    expect(finish('1-1', [[5, 1]], false)).toMatchObject({ ok: false, tick: 5 })
    expect(finish('1-1', [], false).ok).toBe(true)
  })

  it('심장이 거른 틱이 있어도 합이 맞으면 통과이고, 문장은 거른 것을 숨기지 않는다', () => {
    const marks: [number, number][] = [...range(8, 9).map(([t]): [number, number] => [t, 2]), ...range(12, 24)]
    expect(finish('1-3', marks)).toMatchObject({ ok: true, text: '거른 틱이 있지만 모두 17번 뛰었어요' })
  })

  it('아무 일도 없는 케이스는 1초쯤만 보여주고, 심장은 끝까지 보여준다', () => {
    const shown = (id: string, marks: [number, number][], dust = true) => {
      const a = acts(id, marks, dust)
      return curtain(a, storyOf(id)!.ending(a))
    }
    expect(shown('1-1', [], false)).toBe(5)
    expect(shown('1-1', [[3, 1]])).toBe(5)
    expect(shown('1-2', [[16, 1]])).toBe(16)
    expect(shown('1-3', range(0, 24))).toBe(24)
  })
})

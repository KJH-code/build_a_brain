import { describe, expect, it, test } from 'vitest'
import { canPlace, newBoard } from '../core/circuit.ts'
import { loadOnto } from '../core/codec.ts'
import { expected, grade } from '../core/grade.ts'
import type { Circuit, LevelDef } from '../core/types.ts'
import { Build } from './build.ts'
import { LEVELS, findLevel } from './index.ts'

/** 판의 빈 칸에 차례로 놓는다. 채점은 위치를 보지 않는다 */
class Lab extends Build {
  private readonly board: LevelDef
  private made = 0

  constructor(board: LevelDef) {
    super(board)
    this.board = board
  }

  private free(kind: 'neuron' | 'memory'): [number, number] {
    const { cols, rows } = this.board
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (canPlace(this.circuit, kind, x, y, cols, rows)) return [x, y]
      }
    }
    throw new Error('빈 칸이 없다')
  }

  private name = () => `#${++this.made}`
  cell = () => this.neuron(this.name(), ...this.free('neuron'))
  wait = (length: number) => this.delay(this.name(), ...this.free('neuron'), length)
  block = () => this.memory(this.name(), ...this.free('memory'))
  tonic = () => this.bias(this.name(), ...this.free('neuron'))

  /** from 에서 여러 곳으로 흥분선을 잇는다 */
  to(from: string, ...targets: string[]): void {
    for (const t of targets) this.excite(from, t)
  }

  /** from 에서 여러 곳으로 억제선을 잇는다 */
  stop(from: string, ...targets: string[]): void {
    for (const t of targets) this.inhibit(from, t)
  }

  /** 새 노드를 하나 거쳐 잇는다 */
  via(from: string, middle: string, target: string): void {
    this.to(from, middle)
    this.to(middle, target)
  }

  latch(...sources: string[]): string {
    const m = this.cell()
    for (const s of [...sources, m]) this.to(s, m)
    return m
  }

  /** 둘이 같은 틱에 올 때만 발화한다 */
  both(p: string, q: string): string {
    const m = this.cell()
    this.to(p, m)
    this.to(q, m)
    this.stop(this.tonic(), m)
    return m
  }

  ring(length = 4): string[] {
    const cells = Array.from({ length }, () => this.cell())
    cells.forEach((c, i) => this.to(c, cells[(i + 1) % length]))
    return cells
  }
}

interface Store { in: string; take: string; some: string; none: string }

const block = (b: Lab): Store => {
  const m = b.block()
  return { in: `${m}.in`, take: `${m}.take`, some: `${m}.some`, none: `${m}.none` }
}

/** 원시 뉴런으로 만든 기억. forget 이 거짓이면 기다린 뒤에도 요청을 끄지 않는다 */
const raw = (b: Lab, wait = 7, forget = true): Store => {
  const r = b.ring()
  const [take, req, kill, some, none] = Array.from({ length: 5 }, () => b.cell())
  const hold = b.tonic()
  const end = b.wait(wait)
  b.to(take, req, end)
  b.to(req, req, kill, none)
  b.to(r[2], kill)
  b.stop(kill, kill, r[0], req)
  b.stop(hold, kill, none)
  b.to(end, some, none)
  b.stop(req, some)
  if (forget) b.stop(end, req)
  return { in: r[0], take, some, none }
}

/** 4-5: 요청이 고리의 tap 칸을 보고 하나를 지운다 */
const remover = (b: Lab, r: string[], opt: { rest?: boolean; clear?: boolean } = {}) => {
  const { rest = true, clear = true } = opt
  const req = b.latch('forget')
  const kill = b.both(req, r[r.length - 2])
  b.stop(kill, r[0])
  if (rest) b.stop(kill, kill)
  if (clear) b.stop(kill, req)
}

const loadRing = (b: Lab, length = 4) => {
  const r = b.ring(length)
  b.to('tap', r[0])
  b.to(r[length - 1], 'out')
  return r
}

type Make = (b: Lab) => Store

const readOut = (mem: Make, slow = 0) => (b: Lab) => {
  const x = mem(b)
  b.to('a', x.in)
  b.to('go', x.take)
  b.to(x.some, 'out')
  if (slow) b.via(x.some, b.wait(slow), x.take)
  else b.to(x.some, x.take)
}

/** 고리에서 신호가 지나갈 때마다 빼내 result 로 보낸다. 시작이 오면 열린다 */
const drain = (b: Lab, ...results: string[]) => {
  const r = b.ring()
  b.to('a', r[0])
  const kill = b.both(b.latch('go'), r[2])
  b.stop(kill, r[0])
  b.to(kill, ...results)
}

/** x 를 꺼내며 copy 에 옮기고 되돌린다. 끝나면 copy.none 이 나온다 */
const readBack = (b: Lab, mem: Make, start: string | null, opt: { slow?: number; late?: boolean } = {}) => {
  const x = mem(b)
  const copy = mem(b)
  b.to('a', x.in)
  if (start) b.to(start, x.take)
  b.to(x.some, copy.in)
  b.to(x.none, copy.take)
  b.to(copy.some, x.in)
  b.to(opt.late ? copy.some : x.some, 'out')
  for (const m of [x, copy]) {
    if (opt.slow) b.via(m.some, b.wait(opt.slow), m.take)
    else b.to(m.some, m.take)
  }
  return { x, copy }
}

const subtract = (mem: Make, slow = 0) => (b: Lab) => {
  const x = mem(b)
  const y = mem(b)
  b.to('a', x.in)
  b.to('b', y.in)
  b.to('go', x.take)
  b.to(x.some, y.take)
  b.to(y.none, 'out')
  let again = x.take
  if (slow) {
    again = b.wait(slow)
    b.to(again, x.take)
  }
  b.to(y.some, again)
  b.to(y.none, again)
}

const multiply = (mem: Make, opt: { slow?: number; late?: boolean } = {}) => (b: Lab) => {
  const { x, copy } = readBack(b, mem, null, opt)
  const y = mem(b)
  b.to('b', y.in)
  b.to('go', y.take)
  b.to(y.some, x.take)
  b.to(copy.none, y.take)
}

/** B 를 지연시켜 A 가 들어가는 칸에 억제선으로 바로 잇는다 */
const cancel = (delays: number[]) => (b: Lab) => {
  const x = block(b)
  b.to('a', x.in)
  b.to('go', x.take)
  b.to(x.some, 'out', x.take)
  for (const d of delays) {
    if (d === 0) b.stop('b', x.in)
    else {
      const w = d === 1 ? b.cell() : b.wait(d)
      b.to('b', w)
      b.stop(w, x.in)
    }
  }
}

/** 0..3 의 비지 않은 부분집합 15개 */
const subsets = Array.from({ length: 15 }, (_, i) => [0, 1, 2, 3].filter((k) => ((i + 1) >> k) & 1))

type Solution = [string, (b: Lab) => void]

interface Plan {
  /** 케이스 입력으로 기대 개수를 계산한다 */
  want: (n: Record<string, number>, inputs: Record<string, number[]>) => Record<string, number>
  good: Solution[]
  bad: Solution[]
}

const slowRaw: Make = (b) => raw(b, 10)
const wire = (from: string): Solution => ['입력을 출력에 바로 잇기', (b) => b.to(from, 'out')]
const lateWire = (k: number): Solution => ['A 를 늦춰서 바로 내보내기', (b) => b.via('a', b.wait(k), 'out')]

const plans: Record<string, Plan> = {
  '4-1': {
    want: ({ tap }) => ({ out: tap > 0 ? 13 : 0 }),
    good: [
      ['뉴런 2개 고리를 신호 둘로 채운다', (b) => {
        const r = b.ring(2)
        b.to('tap', ...r)
        b.to(r[0], 'out')
      }],
      ['켜두는 뉴런 앞뒤로 길이 더 있다', (b) => {
        const first = b.cell()
        b.to('tap', first)
        b.via(b.latch(first), b.wait(2), 'out')
      }],
    ],
    bad: [
      wire('tap'),
      ['늘 켜져 있는 회로', (b) => b.to(b.tonic(), 'out')],
      ['신호 하나가 도는 2칸 고리', (b) => {
        const r = b.ring(2)
        b.to('tap', r[0])
        b.to(r[0], 'out')
      }],
    ],
  },
  '4-2': {
    want: (_, { on, off }) => ({ out: Math.max(-1, ...on) > Math.max(-1, ...off) ? 13 : 0 }),
    good: [
      ['뉴런 2개 고리를 켜고 끈다', (b) => {
        const r = b.ring(2)
        b.to('on', ...r)
        b.stop('off', ...r)
        b.to(r[0], 'out')
      }],
      ['쥐기와 놓기를 똑같이 늦춘다', (b) => {
        const [on, off] = [b.wait(2), b.wait(2)]
        b.to('on', on)
        b.to('off', off)
        const m = b.latch(on)
        b.stop(off, m)
        b.via(m, b.cell(), 'out')
      }],
    ],
    bad: [
      wire('on'),
      ['놓기를 무시한다', (b) => b.to(b.latch('on'), 'out')],
      ['회로는 켜 둔 채 손만 억제한다', (b) => {
        b.to(b.latch('on'), 'out')
        b.stop('off', 'out')
      }],
    ],
  },
  '4-3': {
    want: ({ tap }) => ({ out: 3 * tap }),
    good: [
      ['지연선을 자기 자신에게 이은 고리', (b) => {
        const r = b.wait(4)
        b.to('tap', r)
        b.to(r, r, 'out')
      }],
      ['가운데 칸으로 넣고 멀리 돌아 나온다', (b) => {
        const r = b.ring()
        b.to('tap', r[2])
        b.via(r[1], b.wait(5), 'out')
      }],
    ],
    bad: [
      wire('tap'),
      ['자기 자신에게 이은 뉴런 하나', (b) => b.to(b.latch('tap'), 'out')],
      ['3칸 고리', (b) => { loadRing(b, 3) }],
      ['5칸 고리', (b) => { loadRing(b, 5) }],
    ],
  },
  '4-4': {
    want: ({ tap, forget }) => ({ out: 3 * Math.max(0, tap - forget) }),
    good: [
      ['고리의 셋째 칸을 바로 억제한다', (b) => b.stop('forget', loadRing(b)[2])],
      ['한 바퀴 더 기다렸다 억제한다', (b) => {
        const r = loadRing(b)
        const late = b.wait(6)
        b.to('forget', late)
        b.stop(late, r[0])
      }],
    ],
    bad: [
      wire('tap'),
      ['잊기를 무시한다', (b) => { loadRing(b) }],
      ...[0, 1, 3].map((k): Solution => [
        `고리의 ${k + 1}번 칸을 바로 억제한다`, (b) => b.stop('forget', loadRing(b)[k]),
      ]),
      ['고리의 3, 4번 칸을 같이 억제한다', (b) => b.stop('forget', ...loadRing(b).slice(2))],
      ['고리의 모든 칸을 억제한다', (b) => b.stop('forget', ...loadRing(b))],
    ],
  },
  '4-5': {
    want: ({ tap, forget }) => ({ out: 3 * Math.max(0, tap - forget) }),
    good: [
      ['잊기가 늦게 전해지고 출력도 돌아 나온다', (b) => {
        const r = b.ring()
        b.to('tap', r[0])
        b.via(r[1], b.wait(3), 'out')
        const late = b.wait(3)
        b.to('forget', late)
        const req = b.latch(late)
        const kill = b.both(req, r[2])
        b.stop(kill, kill, r[0], req)
      }],
      ['고리를 지연선과 뉴런 하나로 만든다', (b) => {
        const [line, last] = [b.wait(3), b.cell()]
        b.to('tap', line)
        b.to(line, last)
        b.to(last, line, 'out')
        const req = b.latch('forget')
        const kill = b.both(req, line)
        b.stop(kill, kill, line, req)
      }],
    ],
    bad: [
      wire('tap'),
      ...subsets.map((cells): Solution => [
        `잊기로 고리의 ${cells.map((k) => k + 1).join(', ')}번 칸을 바로 억제한다`, (b) => {
          const r = loadRing(b)
          b.stop('forget', ...cells.map((k) => r[k]))
        },
      ]),
      ['첫 칸을 세 틱 이어서 억제한다', (b) => {
        const r = loadRing(b)
        const [p, q] = [b.cell(), b.cell()]
        b.to('forget', p)
        b.to(p, q)
        for (const s of ['forget', p, q]) b.stop(s, r[0])
      }],
      ['지우기가 쉬지 않는다', (b) => remover(b, loadRing(b), { rest: false })],
      ['지운 뒤 요청을 끄지 않는다', (b) => remover(b, loadRing(b), { clear: false })],
    ],
  },
  '4-6': {
    want: (_, { tap, take }) => {
      let [taken, empty] = [0, 0]
      for (const at of take) {
        if (tap.filter((t) => t < at).length > taken) taken++
        else empty++
      }
      return { taken, empty }
    },
    good: [
      ['더 오래 기다린다', (b) => {
        const x = raw(b, 10)
        b.to('tap', x.in)
        b.to('take', x.take)
        b.to(x.some, 'taken')
        b.to(x.none, 'empty')
      }],
      ['지우기가 뺐다고 바로 알린다', (b) => {
        const r = b.ring()
        b.to('tap', r[0])
        const req = b.latch('take')
        const kill = b.both(req, r[2])
        b.stop(kill, kill, r[0], req)
        b.to(kill, 'taken')
        const end = b.wait(8)
        b.to('take', end)
        b.stop(end, req)
        b.to(b.both(end, req), 'empty')
      }],
    ],
    bad: [
      ['입력을 출력에 바로 잇기', (b) => b.to('take', 'taken')],
      ['기다린 뒤 남은 요청을 끄지 않는다', (b) => {
        const x = raw(b, 7, false)
        b.to('tap', x.in)
        b.to('take', x.take)
        b.to(x.some, 'taken')
        b.to(x.none, 'empty')
      }],
      ['한 바퀴를 기다리지 않는다', (b) => {
        const x = raw(b, 3)
        b.to('tap', x.in)
        b.to('take', x.take)
        b.to(x.some, 'taken')
        b.to(x.none, 'empty')
      }],
    ],
  },
  '5-1': {
    want: ({ a, go }) => ({ out: a * go }),
    good: [
      ['원시 뉴런으로 만든 기억', readOut(slowRaw)],
      ['뺄 때마다 6틱 쉰다', readOut(block, 6)],
      ['고리에서 지나가는 신호를 모두 빼낸다', (b) => drain(b, 'out')],
    ],
    bad: [
      wire('a'),
      lateWire(16),
      ['되풀이하지 않는다', (b) => {
        const x = block(b)
        b.to('a', x.in)
        b.to('go', x.take)
        b.to(x.some, 'out')
      }],
      ['시작 없이 저절로 꺼낸다', (b) => {
        const x = block(b)
        b.to('a', x.in, x.take)
        b.to(x.some, 'out', x.take)
      }],
    ],
  },
  '5-2': {
    want: ({ a, go }) => ({ out: 2 * a * go }),
    good: [
      ['처음부터 두 번씩 넣는다', (b) => {
        const x = block(b)
        b.to('a', x.in)
        b.via('a', b.cell(), x.in)
        b.to('go', x.take)
        b.to(x.some, 'out', x.take)
      }],
      ['원시 뉴런으로 만들고 뺄 때마다 쉰다', (b) => {
        const x = slowRaw(b)
        b.to('a', x.in)
        b.to('go', x.take)
        b.to(x.some, 'out')
        const later = b.wait(5)
        b.to(x.some, later)
        b.to(later, 'out', x.take)
      }],
      ['고리에서 빼내며 두 길로 보낸다', (b) => {
        const late = b.cell()
        b.to(late, 'out')
        drain(b, 'out', late)
      }],
    ],
    bad: [
      wire('a'),
      ['A 를 늦춰서 두 번 내보내기', (b) => {
        lateWire(16)[1](b)
        lateWire(15)[1](b)
      }],
      ['꺼내기 회로 그대로', readOut(block)],
    ],
  },
  '5-3': {
    want: ({ a, go }) => ({ out: a * go }),
    good: [
      ['원시 뉴런으로 만든 기억', (b) => { readBack(b, slowRaw, 'go') }],
      ['뺄 때마다 3틱 쉰다', (b) => { readBack(b, block, 'go', { slow: 3 }) }],
      ['되돌려 담을 때 내보낸다', (b) => { readBack(b, block, 'go', { late: true }) }],
      ['지우지 않고 8칸 고리를 한 바퀴만 읽는다', (b) => {
        const r = b.ring(8)
        b.to('a', r[0])
        const open = b.latch('go')
        const lap = b.wait(8)
        b.to('go', lap)
        b.stop(lap, open)
        b.to(b.both(open, r[2]), 'out')
      }],
    ],
    bad: [
      wire('a'),
      lateWire(16),
      ['꺼내기 회로 그대로', readOut(block)],
      ['옮겨 담고 되돌리지 않는다', (b) => {
        const [x, copy] = [block(b), block(b)]
        b.to('a', x.in)
        b.to('go', x.take)
        b.to(x.some, 'out', copy.in, x.take)
      }],
    ],
  },
  '5-4': {
    want: ({ a, b, go }) => ({ out: go * Math.max(0, a - b) }),
    good: [
      ['원시 뉴런으로 만든 기억', subtract(slowRaw)],
      ['한 번 뺄 때마다 4틱 쉰다', subtract(block, 4)],
      ['B 를 먼저 다 뺀 다음 남은 A 를 내보낸다', (b) => {
        const [x, y] = [block(b), block(b)]
        b.to('a', x.in)
        b.to('b', y.in)
        b.to('go', y.take)
        b.to(y.some, x.take)
        b.to(y.none, x.take)
        b.to(x.some, y.take)
        b.to(b.both(b.latch(y.none), x.some), 'out')
      }],
    ],
    bad: [
      wire('a'),
      lateWire(16),
      ['B 를 무시한다', readOut(block)],
      ...subsets.map((d): Solution => [`B 를 ${d.join(', ')}틱 늦춰 A 에 억제선으로 잇는다`, cancel(d)]),
      ['B 를 A 의 빼기에 바로 잇는다', (b) => {
        const x = block(b)
        b.to('a', x.in)
        b.to('b', x.take)
        b.to('go', x.take)
        b.to(x.some, 'out', x.take)
      }],
    ],
  },
  '5-5': {
    want: ({ a, b, go }) => ({ out: a * b * go }),
    good: [
      ['원시 뉴런으로 만든 기억', multiply(slowRaw)],
      ['뺄 때마다 4틱 쉰다', multiply(block, { slow: 4 })],
      ['되돌려 담을 때 내보낸다', multiply(block, { late: true })],
    ],
    bad: [
      wire('a'),
      lateWire(16),
      ['뺄셈 회로', subtract(block)],
      ['여러 번 꺼내기 회로', (b) => { readBack(b, block, 'go') }],
      ['A 를 되돌려 담지 않는다', (b) => {
        const [x, y] = [block(b), block(b)]
        b.to('a', x.in)
        b.to('b', y.in)
        b.to('go', y.take)
        b.to(y.some, x.take)
        b.to(x.some, 'out', x.take)
        b.to(x.none, y.take)
      }],
    ],
  },
}

const solve = (level: LevelDef, make: (b: Lab) => void): Circuit => {
  const b = new Lab(level)
  make(b)
  return b.circuit
}

it('레벨은 19개이고 순서대로다', () => {
  expect(LEVELS.map((lv) => lv.id)).toEqual([
    '1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2',
    '4-1', '4-2', '4-3', '4-4', '4-5', '4-6', '5-1', '5-2', '5-3', '5-4', '5-5',
  ])
  expect(Object.keys(plans)).toEqual(LEVELS.filter((lv) => lv.chapter >= 4).map((lv) => lv.id))
})

describe.each(Object.keys(plans))('%s', (id) => {
  const level = findLevel(id)!
  const { want, good, bad } = plans[id]

  test.each(level.cases)('기대값이 산식과 같다: $note', ({ inputs }) => {
    const i = level.cases.findIndex((c) => c.inputs === inputs)
    const all = Object.fromEntries(level.inputs.map((d) => [d.name, inputs[d.name] ?? []]))
    const counts = Object.fromEntries(Object.entries(all).map(([name, ticks]) => [name, ticks.length]))
    const got = Object.entries(expected(level)[i]).map(([name, { count }]) => [name, count])
    expect(Object.fromEntries(got)).toEqual(want(counts, all))
  })

  it('변형 2개 이상, 오답 2개 이상을 확인한다', () => {
    expect(good.length).toBeGreaterThanOrEqual(2)
    expect(bad.length).toBeGreaterThanOrEqual(2)
    expect(grade(level, newBoard(level)).ok).toBe(false)
  })

  test.each(good)('통과: %s', (_, make) => {
    const circuit = solve(level, make)
    expect(loadOnto(level, circuit)).not.toBeNull()
    expect(grade(level, circuit).ok).toBe(true)
  })

  test.each(bad)('실패: %s', (_, make) => {
    expect(grade(level, solve(level, make)).ok).toBe(false)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { addNode, connect, emptyCircuit, newBoard, toggleWire } from '../../core/circuit.ts'
import { expand } from '../../core/expand.ts'
import { grade } from '../../core/grade.ts'
import { memoryValue, runTrace } from '../../core/trace.ts'
import type { Circuit } from '../../core/types.ts'
import { LEVELS, findLevel } from '../../levels/index.ts'
import { guideStep } from './guide.ts'
import { josa } from './names.ts'
import { Playhead, advance } from './playhead.ts'
import { LiveRun, activeWires, liveLook, traceRecording } from './recording.ts'
import { levelRows } from './rows.ts'
import { reasons, wantText } from './verdict.ts'

const link = (c: Circuit, src: number, dst: number) => connect(c, src, 'out', dst, 'in')!

describe('재생 시계', () => {
  it('프레임 간격이 달라도 지나간 틱 수는 같다', () => {
    const ticks = (step: number) => {
      let phase = 0
      let sum = 0
      for (let ms = 0; ms < 4000; ms += step) {
        const next = advance(phase, step, 2)
        phase = next.phase
        sum += next.ticks
      }
      return sum
    }
    expect(ticks(16)).toBe(ticks(40))
    expect(advance(0, 1e9, 1).ticks).toBe(0)
    expect(advance(0.4, -5, 16)).toEqual({ ticks: 0, phase: 0.4 })
  })

  it('끝에서 멈추고, 다시 재생하면 처음부터다', () => {
    const p = new Playhead({ first: -1, last: 3 })
    p.play()
    for (let i = 0; i < 40; i++) p.frame(200)
    expect([p.tick, p.playing]).toEqual([3, false])
    p.step(1)
    expect(p.tick).toBe(3)
    p.play()
    expect(p.tick).toBe(-1)
    p.seek(-50)
    expect([p.tick, p.playing]).toEqual([-1, false])
  })

  it('틱이 바뀔 때만 구독자에게 알린다', () => {
    const p = new Playhead({ first: -1, last: 9 })
    const heard = vi.fn()
    const painted = vi.fn()
    p.play()
    p.subscribe(heard)
    p.onPaint(painted)
    p.frame(10)
    expect([heard.mock.calls.length, painted.mock.calls.length]).toEqual([0, 1])
  })
})

describe('자유 편집기의 실행', () => {
  const wired = () => {
    const a = addNode(emptyCircuit(), { kind: 'input', gx: 0, gy: 0 }, 5, 5)!
    return link(addNode(a.circuit, { kind: 'output', gx: 1, gy: 0 }, 5, 5)!.circuit, 1, 2)
  }
  it('쏘면 다음 틱에 1발 들어가고 그 다음 틱에 출력이 센다', () => {
    const c = wired()
    const run = new LiveRun(c)
    run.fire(1)
    run.fire(1)
    expect(liveLook(run, c.nodes[0], -1)).toBe('0|!')
    run.grow()
    expect(liveLook(run, c.nodes[0], 0)).toBe('1|')
    expect(activeWires(run, c, 0)).toEqual([0])
    run.grow()
    expect(liveLook(run, c.nodes[1], 1)).toBe('1|1')
  })
  it('최근 300틱만 남긴다', () => {
    const run = new LiveRun(wired())
    for (let i = 0; i < 1000; i++) run.grow()
    expect([run.first, run.last]).toEqual([700, 999])
    expect(run.frame(0)).toBe(run.frame(700))
    expect(new LiveRun(emptyCircuit()).frame(5).fired).toEqual([])
  })
  it('기억의 값은 core 와 같다', () => {
    let c = addNode(emptyCircuit(), { kind: 'input', gx: 0, gy: 0, label: 'a' }, 9, 9)!.circuit
    c = connect(addNode(c, { kind: 'memory', gx: 2, gy: 0 }, 9, 9)!.circuit, 1, 'out', 2, 'in')!
    const ex = expand(c)
    const trace = runTrace(ex.net, { a: [1, 2, 3] }, 12)
    const rec = traceRecording(ex, trace, 0)
    for (let t = -1; t <= 12; t++) {
      expect(liveLook(rec, c.nodes[1], t).split('|')[1]).toBe(String(memoryValue(trace, ex.map.get(2)!, t)))
    }
    expect(liveLook(rec, c.nodes[1], 12).split('|')[1]).toBe('3')
  })
})

describe('타임라인과 판정', () => {
  it('모든 레벨에서 관찰 창 안의 표시를 더하면 채점한 개수와 같다', () => {
    for (const level of LEVELS) {
      const result = grade(level, level.reference)
      level.cases.forEach(({ inputs }, i) => {
        const ex = expand(level.reference)
        const rec = traceRecording(ex, runTrace(ex.net, inputs, level.end), level.settle)
        const rows = levelRows(level, level.reference, rec, rec)
        expect(rows).toHaveLength(level.inputs.length + level.outputs.length * 2)
        for (const { name } of level.outputs) {
          const row = rows.find((r) => r.key === `out:${name}`)!
          const seen = row.marks.filter((m) => m.t >= level.settle).reduce((sum, m) => sum + m.n, 0)
          expect(seen).toBe(result.cases[i].got[name].count)
          const node = level.reference.nodes.find((n) => n.label === name)!
          expect(liveLook(rec, node, level.end).split('|')[1]).toBe(String(seen))
        }
      })
    }
  })

  it('실패한 이유를 문장으로 말한다', () => {
    const early = findLevel('1-2')!
    const [first] = grade(early, link(newBoard(early), 1, 2)).cases
    expect(reasons(early, first)).toEqual(['손에 8틱보다 빠른 3틱에 도착했다'])
    expect(reasons(early, grade(early, newBoard(early)).cases[0])).toEqual(['손에 1번 와야 하는데 한 번도 오지 않았다'])
    const beat = findLevel('1-3')!
    expect(reasons(beat, grade(beat, newBoard(beat)).cases[0])[0]).toMatch(/^8틱부터 24틱까지 심장에 17번 와야/)
    expect(reasons(beat, grade(beat, beat.reference).cases[0])).toEqual([])
    expect(wantText(early, first.want)).toBe('손 1번')
  })

  it('조사를 받침에 맞춘다', () => {
    expect([josa('눈', '은', '는'), josa('귀', '은', '는'), josa('A', '은', '는'), josa('', '은', '는')]).toEqual(['눈은', '귀는', 'A는', '는'])
  })
})

describe('1-1 첫 안내', () => {
  const level = findLevel('1-1')!
  const board = newBoard(level)
  const one = addNode(board, { kind: 'neuron', gx: 2, gy: 1 }, 5, 3)!.circuit
  const step = (c: Circuit) => guideStep(c, 'neuron')?.step

  it('어떤 순서로 해도 다음 할 일이 있다', () => {
    expect(step(board)).toBe(1)
    expect(step(one)).toBe(2)
    expect(step(link(one, 1, 3))).toBe(3)
    expect(guideStep(link(one, 3, 2), 'neuron')).toMatchObject({ step: 2, cue: { from: 1, to: 3 } })
    expect(step(link(link(one, 3, 2), 1, 3))).toBe(4)
  })
  it('뉴런 없이 바로 이어도 검증으로 간다. 실제로 통과하는 회로다', () => {
    const direct = link(board, 1, 2)
    expect(step(direct)).toBe(4)
    expect(grade(level, direct).ok).toBe(true)
  })
  it('억제선이면 되돌리라고 한다', () => {
    expect(guideStep(toggleWire(link(board, 1, 2), 0), 'neuron')?.text).toContain('파란 선')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { addNode, connect, emptyCircuit, newBoard, toggleWire } from '../../core/circuit.ts'
import { expand } from '../../core/expand.ts'
import { grade } from '../../core/grade.ts'
import { memoryValue, runTrace } from '../../core/trace.ts'
import type { Circuit } from '../../core/types.ts'
import { LEVELS, findLevel } from '../../levels/index.ts'
import { guideStep } from './guide.ts'
import { whyNotConnect, whyNotPaste } from './explain.ts'
import { KIND_NAME, josa, titlesOf } from './names.ts'
import { Playhead, advance, advanceBy } from './playhead.ts'
import { LiveRun, activeWires, liveLook, traceRecording } from './recording.ts'
import { levelRows } from './rows.ts'
import { firstMismatch, mismatchText, reasons, wantText } from './verdict.ts'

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

  it('공연은 제 속도로 가고 고른 속도를 바꾸지 않는다. 도중에 고르면 그 속도로 이어진다', () => {
    const run = (pick?: number) => {
      const p = new Playhead({ first: -1, last: 99 })
      p.perform(2)
      if (pick) p.setSpeed(pick)
      for (let i = 0; i < 10; i++) p.frame(100)
      expect([p.speed, p.rate, p.playing]).toEqual([pick ?? 1, pick ?? 2, true])
      const { tick } = p
      p.pause()
      expect(p.rate).toBe(pick ?? 1)
      return tick
    }
    expect(run()).toBe(run(2))
    expect(run(1)).toBeLessThan(run(2))
    expect(run(4)).toBeGreaterThan(run(2))
  })

  it('공연은 틱마다 다른 빠르기로 가고, 사람이 고르면 끝까지 그 속도다', () => {
    const tempo = (t: number) => (t < 3 ? 2 : 16)
    const p = new Playhead({ first: -1, last: 99 })
    p.perform(tempo)
    expect([p.rate, p.chosen]).toEqual([2, null])
    while (p.tick < 3) p.frame(16)
    expect([p.rate, p.speed]).toEqual([16, 1])
    p.setSpeed(4)
    for (let i = 0; i < 9; i++) p.frame(16)
    expect([p.rate, p.chosen]).toEqual([4, 4])
    p.pause()
    expect([p.rate, p.chosen]).toEqual([4, null])
  })

  it('빠르기가 바뀌는 틱을 한 프레임에 넘어도 시간이 맞다', () => {
    const tempo = (t: number) => (t < 2 ? 1 : 64)
    const small = { ticks: 0, phase: 0 }
    for (let i = 0; i < 200; i++) {
      const from = small.ticks
      const next = advanceBy(small.phase, 1, (k) => tempo(from + k))
      small.ticks += next.ticks
      small.phase = next.phase
    }
    const big = advanceBy(0, 200, tempo)
    expect(big.ticks + big.phase).toBeCloseTo(small.ticks + small.phase)
    expect(advanceBy(0.4, -5, () => 16)).toEqual({ ticks: 0, phase: 0.4 })
    expect(advanceBy(0, 1e9, () => 64).ticks).toBeLessThanOrEqual(48)
  })

  it('뒤따르는 함수가 커서를 세워도, 늦게 붙은 그리기 함수까지 그 틱을 재생으로 본다', () => {
    const p = new Playhead({ first: -1, last: 99 })
    const seen: string[] = []
    p.onPainted(() => { if (p.playing && p.tick >= 1) p.seek(1) })
    p.onPaint(() => { seen.push(`${p.tick} ${p.cause}`) })
    p.perform(16)
    for (let i = 0; i < 9; i++) p.frame(16)
    expect(seen).toContain('1 play')
    expect(seen.indexOf('1 play')).toBeLessThan(seen.indexOf('1 seek'))
  })

  it('사람이 만지면 공연이 아니다', () => {
    for (const touch of [(p: Playhead) => p.pause(), (p: Playhead) => p.seek(1), (p: Playhead) => p.step(1), (p: Playhead) => p.toggle()]) {
      const p = new Playhead({ first: -1, last: 9 })
      p.perform(2)
      touch(p)
      expect(p.pace).toBe(0)
    }
    // 끝까지 간 것은 사람이 만진 것이 아니다
    const p = new Playhead({ first: -1, last: 3 })
    p.perform(2)
    for (let i = 0; i < 20; i++) p.frame(200)
    expect([p.tick, p.playing, p.pace]).toEqual([3, false, 2])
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
    expect(reasons(early, first)).toEqual(['손에 8틱보다 빠른 3틱에 도착했어요'])
    expect(reasons(early, grade(early, newBoard(early)).cases[0])).toEqual(['손에 1번 와야 하는데 한 번도 오지 않았어요'])
    const beat = findLevel('1-3')!
    expect(reasons(beat, grade(beat, newBoard(beat)).cases[0])[0]).toMatch(/^8틱부터 24틱까지 심장에 17번 와야/)
    expect(reasons(beat, grade(beat, beat.reference).cases[0])).toEqual([])
    expect(wantText(early, first.want)).toBe('손 1번')
  })

  const mismatches = (id: string, circuit: Circuit) => {
    const level = findLevel(id)!
    const run = (c: Circuit, i: number) => {
      const ex = expand(c)
      return traceRecording(ex, runTrace(ex.net, level.cases[i].inputs, level.end), level.settle)
    }
    return grade(level, circuit).cases.map((result, i) => (
      firstMismatch(level, result, levelRows(level, circuit, run(circuit, i), run(level.reference, i)))
    ))
  }
  it('예시와 처음 달라지는 틱을 찾는다', () => {
    // 통과한 케이스에는 없다
    for (const level of LEVELS) expect(mismatches(level.id, level.reference).every((t) => t === null)).toBe(true)
    // 너무 일찍 오면 도착한 틱, 관찰 창이 있으면 그 안의 첫 틱
    const early = newBoard(findLevel('1-2')!)
    expect(mismatches('1-2', link(early, 1, 2))).toEqual([3])
    expect(mismatches('1-3', newBoard(findLevel('1-3')!))).toEqual([8])
    // 되먹임 하나가 빠지면 두 번째로 꺼낼 때에야 어긋난다
    const { reference } = findLevel('5-3')!
    const [x, copy] = reference.nodes.filter((n) => n.kind === 'memory')
    expect(copy.gx).toBeGreaterThan(x.gx)
    const cut = { ...reference, wires: reference.wires.filter((w) => w.src !== copy.id || w.dst !== copy.id) }
    expect(cut.wires).toHaveLength(reference.wires.length - 1)
    expect(mismatches('5-3', cut)[1]).toBe(160)
  })
  it.each(LEVELS)('$id: 처음 달라진다고 말한 틱보다 앞서 달라 보이는 곳이 없다', (level) => {
    const { reference } = level
    const cuts = reference.wires.map((_, i) => ({ ...reference, wires: reference.wires.filter((__, k) => k !== i) }))
    const run = (c: Circuit, i: number) => {
      const ex = expand(c)
      return traceRecording(ex, runTrace(ex.net, level.cases[i].inputs, level.end), level.settle)
    }
    const examples = level.cases.map((_, i) => run(reference, i))
    let checked = 0
    // 입력을 출력에 바로 이으면 너무 일찍 도착하는 레벨도 있다
    const board = newBoard(level)
    const ends = (kind: string) => board.nodes.filter((n) => n.kind === kind).map((n) => n.id)
    const direct = ends('input').flatMap((a) => ends('output').map((b) => link(board, a, b)))
    for (const circuit of [board, ...direct, ...cuts]) {
      grade(level, circuit).cases.forEach((result, i) => {
        const rows = levelRows(level, circuit, run(circuit, i), examples[i])
        const tick = firstMismatch(level, result, rows)
        if (tick === null) return
        const text = mismatchText(level, result, tick)
        const said = /^(세기 시작한 뒤로는 )?(.*[이가] )?(\d+)틱에서 예시와 처음 달라져요$/.exec(text)!
        // 타임라인에 보이는 그대로: 말한 출력(말이 없으면 모든 출력)이 받은 수가 예시와 다른 첫 틱
        const outputs = level.outputs.filter(({ title }) => !said[2] || said[2].includes(`"${title}"`))
        expect(outputs).not.toHaveLength(0)
        const shown = (key: string, t: number) => rows.find((r) => r.key === key)!.marks.find((m) => m.t === t)?.n ?? 0
        let t = said[1] ? level.settle : 0
        while (outputs.every(({ name }) => shown(`out:${name}`, t) === shown(`ref:${name}`, t))) t++
        expect([text, t]).toEqual([text, Number(said[3])])
        checked++
      })
    }
    expect(checked).toBeGreaterThan(0)
  })
  it('출력이 여럿이면 개수가 틀린 것 가운데 가장 이른 틱이다', () => {
    const level = { outputs: ['a', 'b', 'c'].map((name) => ({ name, title: name, gx: 0, gy: 0 })), settle: 2, end: 9 }
    const row = (key: string, marks: [number, number][]) => ({ key, name: '', kind: 'out' as const, tint: 0, marks: marks.map(([t, n]) => ({ t, n })) })
    const rows = [
      row('out:a', [[1, 1], [8, 1]]), row('ref:a', []),
      row('out:b', [[3, 1], [5, 2]]), row('ref:b', [[3, 1], [5, 1]]),
      // 개수는 맞고 때만 다르다. 실패한 까닭이 아니다
      row('out:c', [[2, 1]]), row('ref:c', [[4, 1]]),
    ]
    const count = (a: number, b: number, c: number) => Object.fromEntries(
      [['a', a], ['b', b], ['c', c]].map(([k, n]) => [k, { count: n as number, first: null }]),
    )
    expect(firstMismatch(level, { ok: false, early: [], got: count(1, 3, 1), want: count(0, 2, 1) }, rows)).toBe(5)
  })

  it('조사를 받침에 맞춘다', () => {
    expect([josa('눈', '은', '는'), josa('귀', '은', '는'), josa('A', '은', '는'), josa('', '은', '는')]).toEqual(['눈은', '귀는', 'A는', '는'])
    const nums = Array.from({ length: 11 }, (_, n) => josa(String(n), '이', '가'))
    expect(nums).toEqual(['0이', '1이', '2가', '3이', '4가', '5가', '6이', '7이', '8이', '9가', '10이'])
  })

  it('모든 장치와 부품 이름에 맞는 조사가 붙는다', () => {
    const titles = new Set(LEVELS.flatMap((lv) => Object.values(titlesOf(lv))))
    expect([...titles].map((t) => josa(t, '은', '는')).sort()).toEqual([
      '눈은', '눈꺼풀은', '피부는', '손은', '심장은', '귀는', '고개는', '굽힘 신호는', '펴는 근육은', '혀는', '뒷발은', '반응은',
      '닿음은', '쥐기는', '놓기는', '잊기는', '넣기는', '빼기는', '비었다는', '뺐다는', '수 A는', '수 B는', '시작은', '결과는',
    ].sort())
    const why = Object.keys(KIND_NAME).map((kind) => (
      whyNotPaste({ nodes: [{ kind: kind as keyof typeof KIND_NAME, gx: 0, gy: 0 }], wires: [] }, [])
    ))
    expect(why).toEqual(['뉴런을', '지연선을', '기억을', '입력을', '출력을', '상시 발화를'].map((w) => `여기서는 ${w} 쓸 수 없어요`))
  })

  it('조립한 문장은 모든 레벨의 이름과 숫자에서 해요체로 끝난다', () => {
    for (const lv of LEVELS) {
      const board = newBoard(lv)
      const titles = titlesOf(lv)
      for (const n of board.nodes) {
        const text = whyNotConnect(board, n.id, 'out', n.id, 'in', titles)
        expect(text).toBe(n.kind === 'output' ? `${titles[n.label]}에서는 선이 나갈 수 없어요` : `${titles[n.label]}에는 선이 들어갈 수 없어요`)
      }
      for (const [want, got] of [[0, 1], [1, 0], [2, 9], [10, 3]]) {
        const all = (count: number) => Object.fromEntries(lv.outputs.map((o) => [o.name, { count, first: 1 }]))
        const lines = reasons(lv, { ok: false, early: lv.outputs.map((o) => o.name), got: all(got), want: all(want) })
        expect(lines).toHaveLength(lv.outputs.length * 2)
        for (const line of lines) expect(line).toMatch(/(오지 않았|번 왔|틱에 도착했)어요$/)
      }
    }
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

import { describe, expect, it } from 'vitest'
import { findLevel, LEVELS } from '../levels/index.ts'
import {
  FREE_BOARD, MAX_NODES, MAX_WIRES, addNode, connect, copyNodes, emptyCircuit, inPorts, moveNodes, newBoard, outPorts,
  pasteNodes, removeNodes, removeWire, setLength, setSeed, toggleWire,
} from './circuit.ts'
import { cropFree, decodeCircuit, encodeCircuit, loadFree, loadOnto } from './codec.ts'
import { expand } from './expand.ts'
import { grade } from './grade.ts'
import type { Circuit, NodeKind } from './types.ts'

function everything(): Circuit {
  let c = emptyCircuit()
  const kinds: NodeKind[] = ['neuron', 'input', 'output', 'tonic', 'delay', 'memory']
  kinds.forEach((kind, i) => {
    c = addNode(c, { kind, gx: i * 2, gy: 0, seed: 9, length: 16, label: i === 1 ? '눈-1_.🙂' : '' }, 40, 40)!.circuit
  })
  c = connect(c, 2, 'out', 1, 'in')!
  c = connect(c, 6, 'some', 6, 'take')!
  c = connect(c, 6, 'none', 3, 'in', -1)!
  c = connect(c, 5, 'out', 6, 'in', -1)!
  return c
}

describe('encode / decode', () => {
  it('모든 종류와 단자가 그대로 돌아온다', () => {
    const c = everything()
    expect(decodeCircuit(encodeCircuit(c))).toEqual(c)
    expect(decodeCircuit(encodeCircuit(emptyCircuit()))).toEqual(emptyCircuit())
    const locked = findLevel('2-3')!.reference
    expect(decodeCircuit(encodeCircuit(locked))).toEqual(locked)
  })

  it('URL 에서 바뀌지 않는 글자만 쓴다', () => {
    const text = encodeCircuit(everything())
    expect(text).toMatch(/^[0-9A-Za-z._-]+$/)
    expect(encodeURIComponent(text)).toBe(text)
  })

  it('상한까지는 받고 넘으면 null', () => {
    const nodes = Array.from({ length: MAX_NODES + 1 }, (_, i) => `n-${(i + 1).toString(36)}-${i.toString(36)}-0-0`)
    const wires = Array.from({ length: MAX_WIRES + 1 }, (_, i) =>
      `${(1 + Math.floor(i / 100)).toString(36)}-${(1 + (i % 100)).toString(36)}-0`)
    const make = (n: number, w: number) =>
      decodeCircuit(`r1.${nodes.slice(0, n).join('_')}.${wires.slice(0, w).join('_')}.zzz`)
    const full = make(MAX_NODES, MAX_WIRES)!
    expect(full.wires).toHaveLength(MAX_WIRES)
    expect(connect(full, 399, 'out', 400, 'in')).toBeNull()
    expect(make(MAX_NODES + 1, 0)).toBeNull()
    expect(make(MAX_NODES, MAX_WIRES + 1)).toBeNull()
  })

  it.each([
    ['빈 문자열', ''],
    ['긴 한글', '반사신경'.repeat(100_000)],
    ['한글 노드', 'r1.가나다..1'],
    ['다른 버전', 'r2...1'],
    ['버전만', 'r1'],
    ['칸이 많다', 'r1...1.1'],
    ['nextId 없음', 'r1...'],
    ['nextId 0', 'r1...0'],
    ['nextId 가 id 이하', 'r1.n-5-0-0-0..5'],
    ['깨진 백분율 표기', '%E0%A4%A'],
    ['짝 없는 대리 문자', '\ud800'],
    ['큰 id', `r1.n-${'z'.repeat(500)}-0-0-0..2`],
    ['안전한 정수를 넘는 nextId', 'r1...zzzzzzzzzzzz'],
    ['큰 좌표', 'r1.n-1-zzzz-0-0..2'],
    ['음수 좌표', 'r1.n-1--1-0-0..2'],
    ['id 0', 'r1.n-0-0-0-0..2'],
    ['앞에 붙은 0', 'r1.n-01-0-0-0..2'],
    ['중복 id', 'r1.n-1-0-0-0_n-1-1-0-0..2'],
    ['겹친 칸', 'r1.n-1-0-0-0_n-2-0-0-0..3'],
    ['기억 블록과 겹친 칸', 'r1.m-1-0-0-0_n-2-1-1-0..3'],
    ['모르는 종류', 'r1.x-1-0-0-0..2'],
    ['프로토타입 이름', 'r1.constructor-1-0-0-0..2'],
    ['씨앗 10', 'r1.n-1-0-0-a..2'],
    ['길이 1', 'r1.d-1-0-0-1..2'],
    ['길이 17', 'r1.d-1-0-0-h..2'],
    ['입력에 값', 'r1.i-1-0-0-1..2'],
    ['깨진 UTF-8 이름', 'r1.i-1-0-0-0-ff..2'],
    ['홀수 16진수', 'r1.i-1-0-0-0-abc..2'],
    ['41글자 이름', `r1.i-1-0-0-0-${'61'.repeat(41)}..2`],
    ['빈 이름 칸', 'r1.i-1-0-0-0-..2'],
    ['빈 노드 칸', 'r1.n-1-0-0-0_..2'],
    ['없는 끝점', 'r1.n-1-0-0-0.1-2-0.2'],
    ['없는 단자', 'r1.n-1-0-0-0.1-1-2.2'],
    ['기억의 out', 'r1.m-1-0-0-0.1-1-0.2'],
    ['입력으로 들어가는 선', 'r1.i-1-0-0-0.1-1-0.2'],
    ['모르는 선 모양', 'r1.m-1-0-0-0.1-1-c.2'],
    ['중복 선', 'r1.n-1-0-0-0.1-1-0_1-1-1.2'],
  ])('%s 은(는) null', (_, text) => {
    expect(decodeCircuit(text)).toBeNull()
  })

  it('문자열이 아니어도 예외가 없다', () => {
    for (const junk of [null, undefined, 3, {}, []]) expect(decodeCircuit(junk as never)).toBeNull()
  })

  it('한 글자를 바꾸거나 잘라도 예외가 없고, 받아들인 것은 다시 쓸 수 있다', () => {
    const text = encodeCircuit(everything())
    const broken = [...text].flatMap((_, i) => [
      text.slice(0, i),
      ...['0', 'z', '-', '_', '.', '한'].map((ch) => text.slice(0, i) + ch + text.slice(i + 1)),
    ])
    for (const t of broken) {
      const c = decodeCircuit(t)
      if (!c) continue
      expect(decodeCircuit(encodeCircuit(c))).toEqual(c)
      expect(() => expand(c)).not.toThrow()
    }
  })
})

describe('받아들인 회로는 편집한 뒤에도 다시 열린다', () => {
  const kinds: NodeKind[] = ['neuron', 'input', 'output', 'tonic', 'delay', 'memory']
  const reopens = (c: Circuit) => expect(decodeCircuit(encodeCircuit(c))).toEqual(c)

  /** 정해진 순서로 온갖 편집을 하며 매번 확인한다 */
  function edit(start: Circuit) {
    let c = start
    let state = 7
    const pick = (n: number) => {
      state = (state * 48271) % 2147483647
      return state % n
    }
    const some = <T>(list: readonly T[]): T => list[pick(list.length)]
    for (let i = 0; i < 400; i++) {
      const spec = { kind: some(kinds), gx: pick(24), gy: pick(14), seed: pick(12), length: pick(20), label: '눈🙂'.repeat(pick(30)) }
      if (c.nodes.length === 0 || pick(3) === 0) c = addNode(c, spec, 24, 14)?.circuit ?? c
      if (c.nodes.length === 0) continue
      const [a, b] = [some(c.nodes), some(c.nodes)]
      const [from, to] = [outPorts(a.kind), inPorts(b.kind)]
      switch (pick(8)) {
        case 0: c = removeNodes(c, [a.id]); break
        case 1: c = moveNodes(c, [a.id, b.id], pick(5) - 2, pick(5) - 2, 24, 14) ?? c; break
        case 2: c = setSeed(setLength(c, b.id, pick(20)), a.id, pick(12)); break
        case 3: c = pasteNodes(c, copyNodes(c, [a.id, b.id]), pick(24), pick(14), 24, 14)?.circuit ?? c; break
        case 4: if (c.wires.length > 0) c = toggleWire(c, pick(c.wires.length)); break
        case 5: if (c.wires.length > 0) c = removeWire(c, pick(c.wires.length)); break
        default: if (from.length > 0 && to.length > 0) c = connect(c, a.id, some(from), b.id, some(to)) ?? c
      }
      reopens(c)
    }
    expect(c.nodes.length).toBeGreaterThan(3)
  }

  it.each([
    ['가장 큰 nextId', 'r1.n-1-0-0-0_n-2-2-0-0.1-2-1.zzzzzzzzz'],
    ['가장 큰 id', 'r1.n-zzzzzzzzy-0-0-0_m-zzzzzzzzx-2-0-0.zzzzzzzzx-zzzzzzzzy-4.zzzzzzzzz'],
    ['빈 회로에 큰 nextId', 'r1...zzzzzzzzz'],
    ['평범한 회로', encodeCircuit(everything())],
    ['고정 장치가 있는 회로', encodeCircuit(findLevel('5-5')!.reference)],
  ])('%s', (_, text) => {
    const c = decodeCircuit(text)!
    reopens(c)
    edit(c)
  })

  it('번호를 새로 매겨도 모양과 선은 그대로다', () => {
    const big = decodeCircuit('r1.n-zzzzzzzzy-0-0-3_m-zzzzzzzzx-2-0-0.zzzzzzzzx-zzzzzzzzy-5.zzzzzzzzz')!
    expect(encodeCircuit(big)).toBe('r1.n-1-0-0-3_m-2-2-0-0.2-1-5.3')
  })

  it('평범한 번호는 빈 번호가 있어도 건드리지 않는다', () => {
    const text = 'r1.n-5-0-0-0_n-zz-2-0-0.5-zz-0.1000'
    expect(encodeCircuit(decodeCircuit(text)!)).toBe(text)
  })
})

describe('loadFree', () => {
  const { cols, rows } = FREE_BOARD
  const only = (kind: NodeKind, gx: number, gy: number): Circuit => ({
    nodes: [{ id: 1, kind, gx, gy, seed: 0, label: '', locked: false }], wires: [], nextId: 2,
  })

  it('판 안의 회로는 그대로 돌려준다', () => {
    for (const c of [emptyCircuit(), everything(), only('neuron', cols - 1, rows - 1), only('memory', cols - 2, rows - 2)]) {
      expect(loadFree(c)).toBe(c)
    }
  })

  it('부품이 하나라도 판 밖으로 나가면 null', () => {
    for (const c of [only('neuron', cols, 0), only('neuron', 0, rows), only('memory', cols - 1, 0), only('memory', 0, rows - 1)]) {
      expect(loadFree(c)).toBeNull()
    }
  })
})

describe('cropFree', () => {
  it('판 안의 부품과 그 사이의 선만 남긴다. 걸친 기억은 버린다', () => {
    // 자기 고리, 판 안끼리, 판 밖으로, 판 밖에서, 판 밖끼리
    const c = decodeCircuit('r1.n-1-0-0-0_n-2-n-d-0_n-3-o-0-0_m-4-n-2-0.1-1-1_1-2-0_1-3-0_4-1-4_4-3-4.9')!
    expect(encodeCircuit(cropFree(c))).toBe('r1.n-1-0-0-0_n-2-n-d-0.1-1-1_1-2-0.9')
    expect(loadFree(cropFree(c))).not.toBeNull()
  })

  it('모두 판 밖이면 빈 회로고, 모두 안이면 그대로다', () => {
    expect(cropFree(decodeCircuit('r1.n-1-o-0-0.1-1-0.2')!)).toEqual({ ...emptyCircuit(), nextId: 2 })
    const c = everything()
    expect(cropFree(c)).toBe(c)
  })
})

describe('loadOnto', () => {
  const level = findLevel('3-2')!
  const add = (c: Circuit, spec: Partial<Parameters<typeof addNode>[1]>) =>
    addNode(c, { kind: 'neuron', gx: 1, gy: 0, ...spec }, 50, 50)!.circuit

  it.each(LEVELS)('$id 참조 해답은 저장했다 얹어도 통과한다', (lv) => {
    const loaded = loadOnto(lv, decodeCircuit(encodeCircuit(lv.reference))!)!
    expect(loaded).toEqual(lv.reference)
    expect(grade(lv, loaded).ok).toBe(true)
  })

  it('장치 자리는 레벨을 따르고, 저장본의 장치 순서와 id 는 상관없다', () => {
    const { nodes, wires } = level.reference
    const saved: Circuit = {
      nodes: [...nodes].reverse().map((n) => ({ ...n, id: n.id + 100, gx: n.locked ? n.gx + 30 : n.gx })),
      wires: wires.map((x) => ({ ...x, src: x.src + 100, dst: x.dst + 100 })),
      nextId: 200,
    }
    const loaded = loadOnto(level, saved)!
    expect(loaded.nodes.slice(0, 2)).toEqual(newBoard(level).nodes)
    expect(grade(level, loaded).ok).toBe(true)
  })

  it('빈 저장본에도 장치를 놓는다', () => {
    expect(loadOnto(level, emptyCircuit())).toEqual(newBoard(level))
  })

  it('레벨에 맞지 않는 회로는 null', () => {
    const board = newBoard(level)
    expect(loadOnto(level, add(board, { kind: 'delay' }))).not.toBeNull()
    expect(loadOnto(findLevel('1-1')!, add(emptyCircuit(), { kind: 'delay' }))).toBeNull()
    for (const kind of ['memory', 'tonic', 'input', 'output'] as const) {
      expect(loadOnto(level, add(board, { kind }))).toBeNull()
    }
    expect(loadOnto(level, add(board, { gx: level.cols }))).toBeNull()
    expect(loadOnto(level, add(emptyCircuit(), { gx: 0, gy: 1 }))).toBeNull()
    expect(loadOnto(level, add(board, { kind: 'input', label: 'eye', locked: true }))).toBeNull()
    expect(loadOnto(level, add(board, { kind: 'input', label: 'touch', locked: true }))).toBeNull()
    expect(loadOnto(level, add(board, { kind: 'neuron', label: 'touch', locked: true }))).toBeNull()
  })

  it('끝점이나 단자가 없는 선은 null', () => {
    const wire = { src: 1, srcPort: 'out', dst: 3, dstPort: 'in', w: 1 } as const
    const base = add(newBoard(level), {})
    const withWires = (...wires: Circuit['wires']) => loadOnto(level, { ...base, wires })
    expect(withWires(wire)).not.toBeNull()
    expect(withWires({ ...wire, dst: 99 })).toBeNull()
    expect(withWires({ ...wire, dstPort: 'take' })).toBeNull()
    expect(withWires({ ...wire, dst: 1 })).toBeNull()
    expect(withWires(wire, wire)).toBeNull()
  })

  it('씨앗 도구가 없는 레벨에는 씨앗을 얹지 못한다', () => {
    const plain = { ...level, palette: ['neuron' as const] }
    const board = add(newBoard(level), {})
    expect(loadOnto(plain, board)).not.toBeNull()
    expect(loadOnto(plain, setSeed(board, 3, 1))).toBeNull()
  })

  it('선의 부호를 지킨다', () => {
    const flipped = toggleWire(level.reference, 0)
    expect(loadOnto(level, flipped)!.wires).toEqual(flipped.wires)
  })
})

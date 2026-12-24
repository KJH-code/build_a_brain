import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyCircuit, newBoard } from '../core/circuit.ts'
import { encodeCircuit } from '../core/codec.ts'
import { LEVELS } from '../levels/index.ts'
import {
  BROKEN_KEY, SAVE_KEY, SaveStore, applyChanges, parseSave, sameCircuit, serializeSave, type StorageLike,
} from './storage.ts'

const [first, second] = LEVELS
const solved = first.reference
const code = encodeCircuit(solved)
const blank = newBoard(first)
const score = { neurons: 1, synapses: 2 }

class FakeStorage implements StorageLike {
  items = new Map<string, string>()
  writes = 0
  getItem(key: string) { return this.items.get(key) ?? null }
  setItem(key: string, value: string) {
    if (key === SAVE_KEY) this.writes++
    this.items.set(key, value)
  }
  removeItem(key: string) { this.items.delete(key) }
}
const saved = (storage: FakeStorage) => parseSave(storage.getItem(SAVE_KEY))

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('저장본 읽기', () => {
  it('없으면 빈 기록이다', () => {
    const { data, damaged } = parseSave(null)
    expect([data.levels.size, data.sandbox, damaged]).toEqual([0, null, false])
  })

  it('쓴 것을 그대로 읽는다', () => {
    const data = {
      levels: new Map([['1-1', { circuit: code, best: score, cleared: true }]]),
      sandbox: code,
    }
    expect(parseSave(serializeSave(data))).toEqual({ data, damaged: false })
  })

  it.each(['', '{', 'null', '[]', '3', '{}', '{"v":2,"levels":{}}', '{"v":1}', '{"v":1,"levels":[]}'])(
    '깨졌거나 다른 버전이면 빈 기록으로 연다: %s', (text) => {
      const { data, damaged } = parseSave(text)
      expect([data.levels.size, damaged]).toEqual([0, true])
    })

  it('한 레벨이 깨져도 나머지는 살린다', () => {
    const good = { circuit: code, best: score, cleared: true }
    const { data, damaged } = parseSave(JSON.stringify({
      v: 1,
      levels: {
        '1-1': { ...good, circuit: 'r1.garbage' },
        '1-2': good,
        '1-3': 'x',
        '2-1': { circuit: null, best: { neurons: -1, synapses: 0 }, cleared: 'yes' },
      },
      sandbox: 7,
    }))
    expect(damaged).toBe(true)
    expect(data.levels.get('1-1')).toEqual({ ...good, circuit: null })
    expect(data.levels.get('1-2')).toEqual(good)
    expect(data.levels.has('1-3')).toBe(false)
    expect(data.levels.get('2-1')).toEqual({ circuit: null, best: null, cleared: false })
    expect(data.sandbox).toBeNull()
  })

  it('모르는 레벨 id 는 버리지 않는다', () => {
    const text = '{"v":1,"levels":{"9-9":{"circuit":null,"best":null,"cleared":true},"__proto__":{"circuit":null,"best":null,"cleared":true}},"sandbox":null}'
    const { data, damaged } = parseSave(text)
    expect(damaged).toBe(false)
    expect([...parseSave(serializeSave(data)).data.levels.keys()]).toEqual(['9-9', '__proto__'])
  })
})

describe('합치기', () => {
  it('적힌 레벨만 바꾸고, 더 나쁜 점수로 바꾸지 않는다', () => {
    const { data } = parseSave(JSON.stringify({
      v: 1,
      levels: {
        '1-1': { circuit: code, best: score, cleared: true },
        '1-2': { circuit: code, best: null, cleared: false },
      },
      sandbox: code,
    }))
    const next = applyChanges(data, {
      levels: new Map([['1-1', { best: { neurons: 2, synapses: 0 }, cleared: true }]]),
    })
    expect(next).toEqual(data)
  })
})

it('번호만 다른 회로는 같고, 부품이나 선이 다르면 다르다', () => {
  const shifted = {
    nodes: solved.nodes.map((n) => ({ ...n, id: n.id + 10 })),
    wires: solved.wires.map((x) => ({ ...x, src: x.src + 10, dst: x.dst + 10 })),
    nextId: 99,
  }
  expect(sameCircuit(solved, shifted)).toBe(true)
  expect(sameCircuit(solved, { ...solved, wires: solved.wires.slice(1) })).toBe(false)
  expect(sameCircuit(solved, blank)).toBe(false)
  expect(sameCircuit(emptyCircuit(), { ...emptyCircuit(), nextId: 9 })).toBe(true)
})

describe('SaveStore', () => {
  it('모았다가 한 번만 쓴다', () => {
    const storage = new FakeStorage()
    const store = new SaveStore(storage)
    store.saveCircuit(first.id, blank)
    vi.advanceTimersByTime(100)
    store.saveCircuit(first.id, solved)
    expect(storage.writes).toBe(0)
    expect(store.record(first.id).circuit).toBe(code)
    vi.advanceTimersByTime(300)
    expect(storage.writes).toBe(1)
    expect(saved(storage).data.levels.get(first.id)?.circuit).toBe(code)
  })

  it('화면을 떠나면 바로 쓰고, 쓸 것이 없으면 쓰지 않는다', () => {
    const storage = new FakeStorage()
    const store = new SaveStore(storage)
    store.flush()
    store.saveSandbox(emptyCircuit())
    store.flush()
    vi.runAllTimers()
    expect(storage.writes).toBe(1)
    expect(saved(storage).data.sandbox).toBe(encodeCircuit(emptyCircuit()))
    store.saveSandbox(emptyCircuit())
    vi.runAllTimers()
    expect(storage.writes).toBe(1)
  })

  it('깬 기록은 바로 쓰고 가장 좋은 점수를 남긴다', () => {
    const storage = new FakeStorage()
    const store = new SaveStore(storage)
    store.saveClear(first.id, score, solved)
    store.saveClear(first.id, { neurons: 5, synapses: 6 }, blank)
    expect(saved(storage).data.levels.get(first.id)).toEqual({
      circuit: encodeCircuit(blank), best: score, cleared: true,
    })
  })

  it('두 탭이 서로의 다른 레벨 기록을 지우지 않는다', () => {
    const storage = new FakeStorage()
    const a = new SaveStore(storage)
    const b = new SaveStore(storage)
    a.saveClear(first.id, score, solved)
    b.saveClear(second.id, score, second.reference)
    expect([...saved(storage).data.levels.keys()]).toEqual([first.id, second.id])

    a.saveCircuit('9-9', solved)
    a.reload()
    expect(a.getState().data.levels.get(second.id)?.cleared).toBe(true)
    expect(a.record('9-9').circuit).toBe(code)
  })

  it('같은 레벨을 두 탭에서 깨면 좋은 점수가 남는다', () => {
    const storage = new FakeStorage()
    const a = new SaveStore(storage)
    const b = new SaveStore(storage)
    a.saveClear(first.id, score, solved)
    b.saveClear(first.id, { neurons: 9, synapses: 9 }, solved)
    expect(saved(storage).data.levels.get(first.id)?.best).toEqual(score)
  })

  it('깨진 저장본은 덮어쓰기 전에 옮겨 둔다', () => {
    const storage = new FakeStorage()
    storage.setItem(SAVE_KEY, '{broken')
    const store = new SaveStore(storage)
    expect(store.getState().damaged).toBe(true)
    expect(storage.getItem(SAVE_KEY)).toBe('{broken')
    store.saveClear(first.id, score, solved)
    expect(storage.getItem(BROKEN_KEY)).toBe('{broken')
    expect(saved(storage).damaged).toBe(false)
    expect(store.getState().damaged).toBe(false)
  })

  it('옮겨 둘 수 없으면 덮어쓰지 않는다', () => {
    const storage = new FakeStorage()
    storage.setItem(SAVE_KEY, '{broken')
    const store = new SaveStore(storage)
    storage.setItem = (key) => { if (key === BROKEN_KEY) throw new Error('QuotaExceededError') }
    store.saveClear(first.id, score, solved)
    expect(storage.getItem(SAVE_KEY)).toBe('{broken')
    expect(store.getState().canSave).toBe(false)
  })

  /** 저장이 text 로 깨진 뒤 다음 저장이 그것을 옮겨 두게 한다 */
  const breakWith = (storage: FakeStorage, text: string) => {
    storage.items.set(SAVE_KEY, text)
    new SaveStore(storage).saveClear(first.id, score, solved)
  }
  const kept = (storage: FakeStorage) => (
    [...storage.items].filter(([key]) => key.startsWith(BROKEN_KEY)).map(([, text]) => text).sort()
  )

  it('서로 다른 깨진 저장본을 최근 3개까지 남긴다', () => {
    const storage = new FakeStorage()
    // 하나만 남기던 때의 백업
    storage.setItem(BROKEN_KEY, '{a')
    breakWith(storage, '{b')
    expect(kept(storage)).toEqual(['{a', '{b'])
    breakWith(storage, '{c')
    expect(kept(storage)).toEqual(['{a', '{b', '{c'])
    breakWith(storage, '{d')
    expect(kept(storage)).toEqual(['{b', '{c', '{d'])
    expect(storage.getItem(BROKEN_KEY)).toBe('{d')
  })

  it('같은 깨진 저장본은 두 번 넣지 않고 가장 최근 것으로 친다', () => {
    const storage = new FakeStorage()
    for (const text of ['{a', '{a', '{b', '{c', '{a']) breakWith(storage, text)
    expect(kept(storage)).toEqual(['{a', '{b', '{c'])
    breakWith(storage, '{d')
    expect(kept(storage)).toEqual(['{a', '{c', '{d'])
  })

  it('자리가 모자라면 있던 백업도 원본도 그대로 두고, 자리가 나면 이어 간다', () => {
    const storage = new FakeStorage()
    for (const text of ['{a', '{b', '{c']) breakWith(storage, text)
    const before = new Map(storage.items).set(SAVE_KEY, '{long broken save')
    storage.items = new Map(before)
    const room = [...before].reduce((sum, [key, text]) => sum + key.length + text.length, 0)
    const write = storage.setItem
    storage.setItem = (key, value) => {
      const next = new Map(storage.items).set(key, value)
      if ([...next].reduce((sum, [k, text]) => sum + k.length + text.length, 0) > room) throw new Error('QuotaExceededError')
      storage.items = next
    }
    const store = new SaveStore(storage)
    store.saveClear(first.id, score, solved)
    expect(store.getState().canSave).toBe(false)
    expect(storage.items).toEqual(before)
    storage.setItem = write
    store.saveCircuit(second.id, second.reference)
    vi.runAllTimers()
    expect(store.getState().canSave).toBe(true)
    expect(kept(storage)).toEqual(['{b', '{c', '{long broken save'])
  })

  it('지우면 백업을 모두 지운다', () => {
    const storage = new FakeStorage()
    for (const text of ['{a', '{b', '{c']) breakWith(storage, text)
    expect(kept(storage)).toHaveLength(3)
    new SaveStore(storage).clear()
    expect(storage.items.size).toBe(0)
  })

  it('판에 맞지 않는 회로도 깨진 것으로 본다', () => {
    const storage = new FakeStorage()
    storage.setItem(SAVE_KEY, JSON.stringify({
      v: 1, levels: { '1-1': { circuit: code, best: null, cleared: true } }, sandbox: null,
    }))
    const store = new SaveStore(storage, () => false)
    expect(store.getState().damaged).toBe(true)
    expect(store.record('1-1')).toEqual({ circuit: null, best: null, cleared: true })
  })

  const broken = () => { throw new Error('SecurityError') }
  it.each([
    ['저장소가 없다', null],
    ['모든 접근이 예외다', { getItem: broken, setItem: broken, removeItem: broken }],
    ['읽기만 된다', { getItem: () => null, setItem: broken, removeItem: broken }],
  ])('저장할 수 없어도 창이 열린 동안은 이어진다: %s', (_name, storage) => {
    const store = new SaveStore(storage)
    expect(store.getState().canSave).toBe(false)
    store.saveClear(first.id, score, solved)
    store.saveClear(second.id, score, second.reference)
    expect(store.getState().data.levels.size).toBe(2)
    expect(store.record(first.id).best).toEqual(score)
    store.clear()
    expect(store.getState().data.levels.size).toBe(0)
  })

  it('다시 쓸 수 있게 되면 밀린 것까지 쓴다', () => {
    const storage = new FakeStorage()
    const store = new SaveStore(storage)
    const write = storage.setItem
    storage.setItem = broken
    store.saveClear(first.id, score, solved)
    expect(store.getState().canSave).toBe(false)
    storage.setItem = write
    store.saveCircuit(second.id, second.reference)
    vi.runAllTimers()
    expect(store.getState().canSave).toBe(true)
    expect(saved(storage).data.levels.size).toBe(2)
  })

  it('지우면 밀린 변경도 옮겨 둔 저장본도 남지 않는다', () => {
    const storage = new FakeStorage()
    storage.setItem(BROKEN_KEY, 'x')
    const store = new SaveStore(storage)
    store.saveCircuit(first.id, solved)
    store.clear()
    vi.runAllTimers()
    expect(storage.items.size).toBe(0)
    expect(store.record(first.id).circuit).toBeNull()
  })

  it('바뀌면 알린다', () => {
    const store = new SaveStore(new FakeStorage())
    const seen = vi.fn()
    const stop = store.subscribe(seen)
    store.saveClear(first.id, score, solved)
    expect(seen).toHaveBeenCalledTimes(1)
    stop()
    store.clear()
    expect(seen).toHaveBeenCalledTimes(1)
  })
})

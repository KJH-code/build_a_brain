import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { encodeCircuit } from '../core/codec.ts'
import type { Circuit } from '../core/types.ts'
import { LEVELS } from '../levels/index.ts'
import { CloudSync, mergeRecords, type CloudDocs } from './cloud.ts'
import { SaveStore, type LevelRecord } from './storage.ts'

const A = LEVELS[0].reference
const B = LEVELS[1].reference
const C = LEVELS[2].reference
const code = (c: Circuit) => encodeCircuit(c)
const rec = (circuit: string | null, neurons?: number, cleared = false): LevelRecord => (
  { circuit, best: neurons === undefined ? null : { neurons, synapses: 1 }, cleared }
)

class Memory {
  map = new Map<string, string>()
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => { this.map.set(k, v) }
  removeItem = (k: string) => { this.map.delete(k) }
}

/** 여러 기기가 함께 쓰는 저장 공간 */
class Cloud implements CloudDocs {
  rows = new Map<string, Record<string, unknown>>()
  fail: string | null = null
  sets = 0
  /** 쓰기가 끝나기 전에 끼어들 일 */
  during: (() => void) | null = null
  private listeners: (() => void)[] = []
  private error: ((e: unknown) => void) | undefined
  onSnapshot(next: Parameters<CloudDocs['onSnapshot']>[0], error?: (e: unknown) => void) {
    const send = () => next({
      docs: [...this.rows].map(([id, row]) => ({ id, data: () => row })),
      metadata: { fromCache: false, hasPendingWrites: false },
    })
    this.listeners.push(send)
    this.error = error
    void Promise.resolve().then(() => { if (this.fail === 'revoked') error?.({ code: 'revoked' }); else send() })
    return () => {}
  }
  emit() { for (const send of this.listeners) send() }
  kill() { this.error?.({ code: 'revoked' }) }
  doc(id: string) {
    return {
      set: async (data: Record<string, unknown>) => {
        if (this.fail) throw { code: this.fail }
        this.sets++
        this.during?.()
        this.rows.set(id, JSON.parse(JSON.stringify(data)))
      },
      delete: async () => {
        if (this.fail) throw { code: this.fail }
        this.rows.delete(id)
      },
    }
  }
}

function device(cloud: Cloud, memory: Memory | null = new Memory(), user = 'u_1') {
  const store = new SaveStore(memory)
  const sync = new CloudSync(store, cloud, user, memory, (_id, x) => x.startsWith('r1.'))
  return { store, sync, memory }
}
const settle = () => vi.advanceTimersByTimeAsync(5000)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('합치기', () => {
  it('이 기기에 없으면 저장 공간의 것을 받는다', () => {
    expect(mergeRecords(undefined, rec('x', 3, true), undefined)).toEqual(rec('x', 3, true))
  })
  it('이 기기에서 바꾸지 않았으면 다른 기기의 회로를 받는다', () => {
    expect(mergeRecords(rec('old'), rec('new'), rec('old')).circuit).toBe('new')
  })
  it('이 기기에서 바꿨으면 이 기기의 회로를 남긴다', () => {
    expect(mergeRecords(rec('mine'), rec('new'), rec('old')).circuit).toBe('mine')
    expect(mergeRecords(rec('mine'), rec(null), rec('mine')).circuit).toBe('mine')
  })
  it('깬 기록과 더 나은 점수는 어느 쪽 것이든 남는다', () => {
    expect(mergeRecords(rec('a', 2), rec('a', 5, true), undefined)).toEqual(rec('a', 2, true))
  })
})

describe('기기 사이', () => {
  it('한 기기의 진행이 다른 기기에서 이어진다', async () => {
    const cloud = new Cloud()
    const pc = device(cloud)
    await pc.sync.start()
    pc.store.saveClear('1-1', { neurons: 1, synapses: 2 }, A)
    pc.store.saveSandbox(B)
    await settle()
    const phone = device(cloud)
    await phone.sync.start()
    expect(phone.store.record('1-1')).toEqual({ circuit: code(A), best: { neurons: 1, synapses: 2 }, cleared: true })
    expect(phone.store.sandbox()).toBe(code(B))
    phone.store.saveCircuit('1-1', C)
    await settle()
    cloud.emit()
    expect(pc.store.record('1-1').circuit).toBe(code(C))
  })

  it('바뀐 것이 없으면 다시 올리지 않는다', async () => {
    const cloud = new Cloud()
    const { store, sync, memory } = device(cloud)
    await sync.start()
    store.saveCircuit('1-1', A)
    await settle()
    expect(cloud.sets).toBe(1)
    cloud.emit()
    await settle()
    await device(cloud, memory).sync.start()
    await settle()
    expect(cloud.sets).toBe(1)
  })

  it('연결되기 전에 하던 진행은 합쳐서 올린다', async () => {
    const cloud = new Cloud()
    cloud.rows.set('level-1-1', { ...rec(code(A), 9, true) })
    const { store, sync } = device(cloud)
    store.saveCircuit('1-1', B)
    await sync.start()
    await settle()
    expect(store.record('1-1')).toEqual(rec(code(B), 9, true))
    expect(cloud.rows.get('level-1-1')).toEqual(rec(code(B), 9, true))
  })

  it('이상한 문서는 버리고 이 기기의 것을 지킨다', async () => {
    const cloud = new Cloud()
    cloud.rows.set('level-1-1', { circuit: '<b>', best: { neurons: -1, synapses: 'x' }, cleared: 'yes' })
    cloud.rows.set('other', { circuit: code(C) })
    const { store, sync } = device(cloud)
    store.saveCircuit('1-1', A)
    await sync.start()
    await settle()
    expect(store.record('1-1')).toEqual(rec(code(A)))
    expect([...store.getState().data.levels.keys()]).toEqual(['1-1'])
  })

  it('다른 계정으로 바뀌어도 앞사람과 같았던 기록을 근거로 삼지 않는다', async () => {
    const memory = new Memory()
    const one = device(new Cloud(), memory, 'u_1')
    await one.sync.start()
    one.store.saveCircuit('1-1', A)
    await settle()
    const cloud = new Cloud()
    cloud.rows.set('level-1-1', { ...rec(code(B)) })
    const two = device(cloud, memory, 'u_2')
    await two.sync.start()
    expect(two.store.record('1-1').circuit).toBe(code(A))
  })
})

describe('진행 지우기', () => {
  it('저장 공간에서도 지우고 다시 살아나지 않는다', async () => {
    const cloud = new Cloud()
    const { store, sync } = device(cloud)
    await sync.start()
    store.saveCircuit('1-1', A)
    await settle()
    store.clear()
    sync.forget()
    cloud.emit()
    await settle()
    expect(cloud.rows.size).toBe(0)
    cloud.emit()
    expect(store.getState().data.levels.size).toBe(0)
  })

  it('올리는 도중에 지워도 남지 않는다', async () => {
    const cloud = new Cloud()
    const { store, sync } = device(cloud)
    await sync.start()
    cloud.during = () => {
      cloud.during = null
      store.clear()
      sync.forget()
    }
    store.saveCircuit('1-1', A)
    await settle()
    expect(cloud.rows.size).toBe(0)
  })

  it('지우지 못한 채 닫았으면 다음에 열 때 지운다', async () => {
    const cloud = new Cloud()
    const first = device(cloud)
    await first.sync.start()
    first.store.saveCircuit('1-1', A)
    await settle()
    cloud.fail = 'unavailable'
    first.store.clear()
    first.sync.forget()
    await vi.advanceTimersByTimeAsync(100)
    cloud.fail = null
    const next = device(cloud, first.memory)
    await next.sync.start()
    expect(next.store.getState().data.levels.size).toBe(0)
    await settle()
    expect(cloud.rows.size).toBe(0)
  })
})

describe('저장 공간이 말을 듣지 않을 때', () => {
  it('잠깐 안 되면 다시 올린다', async () => {
    const cloud = new Cloud()
    const { store, sync } = device(cloud)
    await sync.start()
    cloud.fail = 'unavailable'
    store.saveCircuit('1-1', A)
    await settle()
    cloud.fail = null
    await vi.advanceTimersByTimeAsync(10000)
    expect(cloud.rows.get('level-1-1')).toEqual(rec(code(A)))
  })

  it('쓸 수 없는 사람이면 그만두고 브라우저 저장은 이어진다', async () => {
    const cloud = new Cloud()
    const { store, sync } = device(cloud)
    await sync.start()
    cloud.fail = 'invalid_argument'
    store.saveCircuit('1-1', A)
    await settle()
    cloud.fail = null
    store.saveCircuit('1-1', B)
    await settle()
    expect(cloud.sets).toBe(0)
    expect(store.record('1-1').circuit).toBe(code(B))
  })

  it('처음부터 끊겨 있어도 시작한다', async () => {
    const cloud = new Cloud()
    cloud.fail = 'revoked'
    await device(cloud).sync.start()
  })

  it('브라우저에 저장할 수 없어도 저장 공간에는 올린다', async () => {
    const cloud = new Cloud()
    const { store, sync } = device(cloud, null)
    await sync.start()
    store.saveCircuit('1-1', A)
    await settle()
    expect(cloud.rows.get('level-1-1')).toEqual(rec(code(A)))
    expect(cloud.sets).toBe(1)
  })
})

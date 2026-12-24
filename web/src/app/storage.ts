import { decodeCircuit, encodeCircuit, renumber } from '../core/codec.ts'
import type { Circuit, Score } from '../core/types.ts'
import { betterScore } from './progress.ts'

export const SAVE_KEY = 'reflex/v1'
/** 읽지 못한 저장본을 덮어쓰기 전에 옮겨 두는 곳 */
export const BROKEN_KEY = 'reflex/v1/broken'
/** 옮겨 둔 저장본의 자리. 앞이 최근 것이다 */
const BROKEN_KEYS = [BROKEN_KEY, `${BROKEN_KEY}/2`, `${BROKEN_KEY}/3`]
const PROBE_KEY = 'reflex/v1/probe'
const VERSION = 1
const SAVE_DELAY = 300

// ---------- 저장본의 모양 (순수) ----------

export interface LevelRecord {
  /** encodeCircuit 이 만든 코드 */
  circuit: string | null
  best: Score | null
  cleared: boolean
}

export interface SaveData {
  /** 지금 없는 레벨의 기록도 그대로 들고 있는다 */
  levels: ReadonlyMap<string, LevelRecord>
  sandbox: string | null
}

/** 저장본에 합칠 변경. 적힌 것만 바뀐다 */
export interface Changes {
  levels: ReadonlyMap<string, Partial<LevelRecord>>
  sandbox?: string
}

/** 이 레벨(자유 편집이면 null)에서 열 수 있는 회로 코드인가 */
export type CircuitCheck = (levelId: string | null, code: string) => boolean

const decodes: CircuitCheck = (_id, code) => decodeCircuit(code) !== null

const EMPTY_RECORD: LevelRecord = { circuit: null, best: null, cleared: false }
export const EMPTY_SAVE: SaveData = { levels: new Map(), sandbox: null }

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0

/** 읽을 수 있는 것은 모두 살린다. 하나라도 버렸으면 damaged */
export function parseSave(text: string | null, check: CircuitCheck = decodes): { data: SaveData; damaged: boolean } {
  if (text === null) return { data: EMPTY_SAVE, damaged: false }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { data: EMPTY_SAVE, damaged: true }
  }
  if (!isObject(raw) || raw.v !== VERSION) return { data: EMPTY_SAVE, damaged: true }

  let damaged = false
  const lose = () => {
    damaged = true
    return null
  }
  const readCircuit = (id: string | null, x: unknown): string | null => {
    if (x === null || x === undefined) return null
    return typeof x === 'string' && check(id, x) ? x : lose()
  }
  const readScore = (x: unknown): Score | null => {
    if (x === null || x === undefined) return null
    return isObject(x) && isCount(x.neurons) && isCount(x.synapses)
      ? { neurons: x.neurons, synapses: x.synapses }
      : lose()
  }

  const levels = new Map<string, LevelRecord>()
  if (!isObject(raw.levels)) lose()
  else {
    for (const [id, x] of Object.entries(raw.levels)) {
      if (!isObject(x)) {
        lose()
        continue
      }
      if (typeof x.cleared !== 'boolean') lose()
      levels.set(id, {
        circuit: readCircuit(id, x.circuit),
        best: readScore(x.best),
        cleared: x.cleared === true,
      })
    }
  }
  return { data: { levels, sandbox: readCircuit(null, raw.sandbox) }, damaged }
}

export function serializeSave(data: SaveData): string {
  return JSON.stringify({ v: VERSION, levels: Object.fromEntries(data.levels), sandbox: data.sandbox })
}

function mergeRecord(old: Partial<LevelRecord>, change: Partial<LevelRecord>): Partial<LevelRecord> {
  return {
    ...old,
    ...change,
    best: betterScore(old.best ?? null, change.best ?? null),
    cleared: Boolean(old.cleared || change.cleared),
  }
}

export function applyChanges(data: SaveData, changes: Changes): SaveData {
  const levels = new Map(data.levels)
  for (const [id, change] of changes.levels) {
    levels.set(id, { ...EMPTY_RECORD, ...mergeRecord(levels.get(id) ?? EMPTY_RECORD, change) })
  }
  return { levels, sandbox: changes.sandbox ?? data.sandbox }
}

/** 노드 번호만 다르면 같은 회로다. 저장본을 판에 얹을 때 번호를 새로 매기기 때문이다 */
export function sameCircuit(a: Circuit, b: Circuit): boolean {
  return a === b || encodeCircuit(renumber(a)) === encodeCircuit(renumber(b))
}

// ---------- 입출력 ----------

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface SaveState {
  data: SaveData
  /** 마지막으로 시도한 저장이 되었는가 */
  canSave: boolean
  /** 저장소에 읽지 못한 부분이 있다 */
  damaged: boolean
}

function canWrite(storage: StorageLike | null): boolean {
  try {
    storage!.setItem(PROBE_KEY, '1')
    storage!.removeItem(PROBE_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * 읽지 못한 저장본을 맨 앞자리에 두고 나머지를 한 자리씩 민다. 이미 있는 것이면 앞으로 옮기기만 한다.
 * 끝에서부터 써서, 도중에 자리가 모자라면 되짚어 돌려놓고 예외를 던진다. 되짚는 상태는 모두 한 번 들어갔던 것이라 들어간다.
 */
function keepBroken(storage: StorageLike, text: string) {
  const old = BROKEN_KEYS.map((key) => storage.getItem(key))
  const next = [text, ...old.filter((x) => x !== null && x !== text)]
  const put = (i: number, value: string | null | undefined) => {
    if (typeof value === 'string') storage.setItem(BROKEN_KEYS[i], value)
    else storage.removeItem(BROKEN_KEYS[i])
  }
  let i = BROKEN_KEYS.length
  try {
    while (--i >= 0) if ((next[i] ?? null) !== old[i]) put(i, next[i])
  } catch (error) {
    while (++i < BROKEN_KEYS.length) put(i, old[i])
    throw error
  }
}

/**
 * 쓸 때마다 저장소를 다시 읽어 바뀐 부분만 합친다. 그래서 다른 탭의 기록을 지우지 않는다.
 * 쓰지 못한 변경은 pending 에 남아, 저장할 수 없는 환경에서도 창이 열려 있는 동안은 이어진다.
 */
export class SaveStore {
  private readonly storage: StorageLike | null
  private readonly check: CircuitCheck
  private pending: { levels: Map<string, Partial<LevelRecord>>; sandbox?: string } = { levels: new Map() }
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly listeners = new Set<() => void>()
  private state: SaveState

  constructor(storage: StorageLike | null, check: CircuitCheck = decodes) {
    this.storage = storage
    this.check = check
    this.state = { data: EMPTY_SAVE, canSave: canWrite(storage), damaged: false }
    this.reload()
  }

  readonly getState = (): SaveState => this.state

  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }

  /** 쓰기 전의 변경까지 합친 기록 */
  record(id: string): LevelRecord {
    return { ...EMPTY_RECORD, ...mergeRecord(this.state.data.levels.get(id) ?? EMPTY_RECORD, this.pending.levels.get(id) ?? {}) }
  }

  sandbox(): string | null {
    return this.pending.sandbox ?? this.state.data.sandbox
  }

  /** 잠시 모았다가 쓴다 */
  saveCircuit(id: string, circuit: Circuit) {
    const code = encodeCircuit(circuit)
    if (code === this.record(id).circuit) return
    this.change(id, { circuit: code })
    this.schedule()
  }

  saveSandbox(circuit: Circuit) {
    const code = encodeCircuit(circuit)
    if (code === this.sandbox()) return
    this.pending.sandbox = code
    this.schedule()
  }

  /** 깬 기록은 바로 쓴다 */
  saveClear(id: string, best: Score, circuit: Circuit) {
    this.change(id, { best, cleared: true, circuit: encodeCircuit(circuit) })
    this.flush()
  }

  readonly flush = () => {
    clearTimeout(this.timer)
    if (this.pending.levels.size === 0 && this.pending.sandbox === undefined) return
    try {
      const text = this.storage!.getItem(SAVE_KEY)
      const { data, damaged } = parseSave(text, this.check)
      const merged = applyChanges(data, this.pending)
      if (damaged) keepBroken(this.storage!, text!)
      this.storage!.setItem(SAVE_KEY, serializeSave(merged))
      this.pending = { levels: new Map() }
      this.publish({ data: merged, canSave: true, damaged: false })
    } catch {
      this.publish({ ...this.state, data: applyChanges(this.state.data, this.pending), canSave: false })
    }
  }

  /** 다른 탭이 쓴 것을 받아들인다 */
  readonly reload = () => {
    try {
      const { data, damaged } = parseSave(this.storage!.getItem(SAVE_KEY), this.check)
      this.publish({ ...this.state, data: applyChanges(data, this.pending), damaged })
    } catch {
      this.publish({ ...this.state, canSave: false })
    }
  }

  /** 옮겨 둔 저장본까지 모두 지운다 */
  clear() {
    clearTimeout(this.timer)
    this.pending = { levels: new Map() }
    try {
      this.storage!.removeItem(SAVE_KEY)
      for (const key of BROKEN_KEYS) this.storage!.removeItem(key)
      this.publish({ ...this.state, data: EMPTY_SAVE, damaged: false })
    } catch {
      this.publish({ data: EMPTY_SAVE, canSave: false, damaged: false })
    }
  }

  private change(id: string, change: Partial<LevelRecord>) {
    this.pending.levels.set(id, mergeRecord(this.pending.levels.get(id) ?? {}, change))
  }

  private schedule() {
    clearTimeout(this.timer)
    this.timer = setTimeout(this.flush, SAVE_DELAY)
  }

  private publish(state: SaveState) {
    this.state = state
    for (const cb of this.listeners) cb()
  }
}

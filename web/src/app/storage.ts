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

/** 이 레벨(자유 편집이면 null)에서 열 수 있는 회로 코드. 일부만 살렸으면 살린 것의 코드이고, 열 수 없으면 null */
export type CircuitReader = (levelId: string | null, code: string) => string | null

const decodes: CircuitReader = (_id, code) => (decodeCircuit(code) ? code : null)

const EMPTY_RECORD: LevelRecord = { circuit: null, best: null, cleared: false }
export const EMPTY_SAVE: SaveData = { levels: new Map(), sandbox: null }

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0

/** 읽을 수 있는 것은 모두 살린다. 하나라도 버렸으면 damaged */
export function parseSave(text: string | null, read: CircuitReader = decodes): { data: SaveData; damaged: boolean } {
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
    const code = typeof x === 'string' ? read(id, x) : null
    if (code !== x) lose()
    return code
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
  /** 저장본 자체가 없다. 아직 저장한 적이 없거나 진행을 모두 지웠다 */
  erased: boolean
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

type Slots = readonly (string | null)[]

function putBroken(storage: StorageLike, i: number, text: string | null) {
  if (text === null) storage.removeItem(BROKEN_KEYS[i])
  else storage.setItem(BROKEN_KEYS[i], text)
}

/**
 * 저장본을 쓴다. broken 은 지금 저장소에 있는 읽지 못한 원본이고, 덮어쓰기 전에 맨 앞자리로 옮긴다.
 * 자리가 모자라면 오래된 백업부터 버리며 다시 쓴다. 가장 최근 백업은 버리지 않는다.
 * 그래도 모자라면 있던 것을 모두 그대로 두고 예외를 던진다.
 */
function writeSave(storage: StorageLike, text: string, broken: string | null) {
  const old: Slots = BROKEN_KEYS.map((key) => storage.getItem(key))
  const rest = old.filter((x) => x !== null && x !== broken)
  const backups = (broken === null ? rest : [broken, ...rest]).slice(0, BROKEN_KEYS.length)

  const attempt = (keep: number) => {
    const next: Slots = BROKEN_KEYS.map((_, i) => (i < keep ? backups[i] : null))
    // 뒷자리부터 쓴다. 되돌릴 때는 거꾸로 간다: 모두 방금 지나온 상태라 자리가 모자라지 않는다
    let i = BROKEN_KEYS.length
    try {
      while (--i >= 0) if (next[i] !== old[i]) putBroken(storage, i, next[i])
      storage.setItem(SAVE_KEY, text)
    } catch (error) {
      while (++i < BROKEN_KEYS.length) if (next[i] !== old[i]) putBroken(storage, i, old[i])
      throw error
    }
  }

  for (let keep = backups.length; ; keep--) {
    try {
      return attempt(keep)
    } catch (error) {
      if (keep <= 1) throw error
      // 있던 것을 그대로 다시 쓰지도 못하면 자리 탓이 아니다. 백업을 버려도 소용없다
      const i = old.findIndex((x) => x !== null)
      putBroken(storage, i, old[i])
    }
  }
}

/**
 * 쓸 때마다 저장소를 다시 읽어 바뀐 부분만 합친다. 그래서 다른 탭의 기록을 지우지 않는다.
 * 쓰지 못한 변경은 pending 에 남아, 저장할 수 없는 환경에서도 창이 열려 있는 동안은 이어진다.
 */
export class SaveStore {
  private readonly storage: StorageLike | null
  private readonly read: CircuitReader
  private pending: { levels: Map<string, Partial<LevelRecord>>; sandbox?: string } = { levels: new Map() }
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly listeners = new Set<() => void>()
  private state: SaveState

  constructor(storage: StorageLike | null, read: CircuitReader = decodes) {
    this.storage = storage
    this.read = read
    this.state = { data: EMPTY_SAVE, canSave: canWrite(storage), damaged: false, erased: false }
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

  /** 다른 기기에서 온 기록을 합친다 */
  adopt({ levels, sandbox }: Changes) {
    for (const [id, change] of levels) this.change(id, change)
    if (sandbox !== undefined) this.pending.sandbox = sandbox
    this.flush()
  }

  readonly flush = () => {
    clearTimeout(this.timer)
    if (this.pending.levels.size === 0 && this.pending.sandbox === undefined) return
    try {
      const text = this.storage!.getItem(SAVE_KEY)
      const { data, damaged } = parseSave(text, this.read)
      const merged = applyChanges(data, this.pending)
      writeSave(this.storage!, serializeSave(merged), damaged ? text : null)
      this.pending = { levels: new Map() }
      this.publish({ data: merged, canSave: true, damaged: false, erased: false })
    } catch {
      this.publish({ ...this.state, data: applyChanges(this.state.data, this.pending), canSave: false })
    }
  }

  /** 다른 탭이 쓴 것을 받아들인다 */
  readonly reload = () => {
    try {
      const text = this.storage!.getItem(SAVE_KEY)
      const { data, damaged } = parseSave(text, this.read)
      this.publish({ ...this.state, data: applyChanges(data, this.pending), damaged, erased: text === null })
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
      this.publish({ ...this.state, data: EMPTY_SAVE, damaged: false, erased: true })
    } catch {
      this.publish({ data: EMPTY_SAVE, canSave: false, damaged: false, erased: true })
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

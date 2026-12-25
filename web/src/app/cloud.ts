import { betterScore } from './progress.ts'
import type { LevelRecord, SaveStore, StorageLike } from './storage.ts'

/*
 * 아티팩트에서만 쓴다. 이 브라우저의 저장본을 보는 사람의 개인 저장 공간과 맞춘다.
 * 브라우저의 저장본이 늘 원본이고, 여기서는 다른 기기의 기록을 합치고 바뀐 기록을 올리기만 한다.
 * 연결할 수 없으면 아무 일도 하지 않고, 게임은 브라우저 저장만으로 돌아간다.
 */

export const CLOUD_KEY = 'reflex/v1/cloud'
/** 자유 편집 회로의 문서 이름. 레벨은 level-<번호> 다 */
const SANDBOX = 'sandbox'
const PREFIX = 'level-'
const PUSH_DELAY = 1200
const RETRY_DELAY = 8000

interface Doc { id: string; data(): Record<string, unknown> | undefined }
interface Snapshot { docs: readonly Doc[]; metadata: { fromCache: boolean; hasPendingWrites: boolean } }
/** 보는 사람만 읽고 쓰는 문서 묶음 */
export interface CloudDocs {
  onSnapshot(next: (snap: Snapshot) => void, error?: (e: unknown) => void): () => void
  doc(id: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
}

interface Book {
  user: string
  /** 진행을 지웠는데 아직 저장 공간에서는 지우지 못했다 */
  wipe: boolean
  /** 마지막으로 양쪽이 같았던 기록 */
  docs: Record<string, LevelRecord>
}

const same = (a: LevelRecord | undefined, b: LevelRecord | undefined) => JSON.stringify(a) === JSON.stringify(b)

/** 어느 쪽이 그사이 바뀌었는지를 보고 합친다. 양쪽 모두 바뀌었으면 지금 이 기기의 회로를 남긴다 */
export function mergeRecords(
  local: LevelRecord | undefined, remote: LevelRecord, base: LevelRecord | undefined,
): LevelRecord {
  if (!local) return remote
  const keepLocal = local.circuit !== null && (remote.circuit === null || local.circuit !== (base?.circuit ?? null))
  return {
    circuit: keepLocal ? local.circuit : remote.circuit,
    best: betterScore(local.best, remote.best),
    cleared: local.cleared || remote.cleared,
  }
}

const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0

/** 저장 공간의 문서도 믿을 수 없는 입력으로 다룬다 */
function readDoc(data: Record<string, unknown> | undefined, opens: (code: string) => boolean): LevelRecord {
  const { circuit, best, cleared } = data ?? {}
  const score = best as { neurons?: unknown; synapses?: unknown } | null | undefined
  return {
    circuit: typeof circuit === 'string' && opens(circuit) ? circuit : null,
    best: isCount(score?.neurons) && isCount(score.synapses) ? { neurons: score.neurons, synapses: score.synapses } : null,
    cleared: cleared === true,
  }
}

export class CloudSync {
  private readonly store: SaveStore
  private readonly docs: CloudDocs
  private readonly user: string
  private readonly storage: StorageLike | null
  /** 이 레벨(자유 편집이면 null)에서 열 수 있는 회로인가. 없는 레벨이면 false */
  private readonly opens: (levelId: string | null, code: string) => boolean
  /** 저장소를 쓸 수 없을 때 대신 기억하는 자리 */
  private memory: Book | null = null
  /** 저장 공간의 답을 한 번이라도 받았는가. 받기 전에는 아무것도 올리지 않는다 */
  private heard = false
  private busy = false
  private dead = false
  private remoteIds: string[] = []
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    store: SaveStore, docs: CloudDocs, user: string, storage: StorageLike | null,
    opens: (levelId: string | null, code: string) => boolean,
  ) {
    this.store = store
    this.docs = docs
    this.user = user
    this.storage = storage
    this.opens = opens
  }

  /** 처음 답을 받아 합치고 나면(또는 받을 수 없으면) 끝난다 */
  start(): Promise<void> {
    return new Promise((ready) => {
      this.docs.onSnapshot((snap) => {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
        this.receive(snap.docs)
        ready()
      }, () => {
        this.dead = true
        ready()
      })
      this.store.subscribe(() => this.later(PUSH_DELAY))
    })
  }

  /** 진행을 지웠다. 저장 공간의 기록도 지운다 */
  forget() {
    this.write({ user: this.user, wipe: true, docs: {} })
    this.later(0)
  }

  // ---------- 받기 ----------

  private receive(docs: readonly Doc[]) {
    this.heard = true
    this.remoteIds = docs.map((d) => d.id)
    const book = this.read()
    if (!book.wipe) {
      const levels = new Map<string, LevelRecord>()
      let sandbox: string | undefined
      for (const doc of docs) {
        const level = doc.id === SANDBOX ? null : doc.id.slice(PREFIX.length)
        if (level !== null && !doc.id.startsWith(PREFIX)) continue
        const remote = readDoc(doc.data(), (code) => this.opens(level, code))
        const local = this.local(doc.id)
        const merged = mergeRecords(local, remote, book.docs[doc.id])
        book.docs[doc.id] = remote
        if (same(local, merged)) continue
        if (level !== null) levels.set(level, merged)
        else if (merged.circuit !== null) sandbox = merged.circuit
      }
      this.write(book)
      if (levels.size > 0 || sandbox !== undefined) this.store.adopt({ levels, sandbox })
    }
    this.later(0)
  }

  /** 아직 쓰지 않은 편집까지 본 이 기기의 기록 */
  private local(id: string): LevelRecord | undefined {
    if (id === SANDBOX) {
      const circuit = this.store.sandbox()
      return circuit === null ? undefined : { circuit, best: null, cleared: false }
    }
    const { circuit, best, cleared } = this.store.record(id.slice(PREFIX.length))
    return circuit === null && !best && !cleared ? undefined : { circuit, best, cleared }
  }

  // ---------- 올리기 ----------

  private later(ms: number) {
    if (this.dead || !this.heard) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.push(), ms)
  }

  /** 바뀐 기록을 하나씩 차례로 올린다 */
  private async push() {
    if (this.busy) return
    this.busy = true
    let retry: number | null = null
    try {
      if (this.read().wipe) await this.wipe()
      const { levels } = this.store.getState().data
      for (const id of [...[...levels.keys()].map((x) => PREFIX + x), SANDBOX]) {
        const record = this.local(id)
        // 이 기기가 잃어버린 회로로 저장 공간의 회로를 지우지 않는다
        if (!record || same(record, this.read().docs[id])) continue
        if (record.circuit === null && this.read().docs[id]?.circuit) continue
        // 쓰는 도중이나 바로 뒤에 진행을 지워도 이 문서까지 지우게 먼저 적는다
        this.remoteIds.push(id)
        await this.docs.doc(id).set({ ...record })
        const book = this.read()
        // 올리는 동안 진행을 지웠으면 다음 차례에 이것도 지운다
        if (book.wipe) {
          retry = 0
          break
        }
        book.docs[id] = record
        this.write(book)
      }
    } catch (error) {
      const code = (error as { code?: string } | null)?.code
      if (code === 'unavailable' || code === 'resource_exhausted') retry = RETRY_DELAY
      // 쓸 수 없는 사람이거나 연결이 끊겼다. 이번에는 브라우저 저장만 쓴다
      else this.dead = true
    }
    this.busy = false
    if (retry !== null) this.later(retry)
    else if (this.pending()) this.later(PUSH_DELAY)
  }

  /** 올리는 동안 또 바뀐 기록이 있는가 */
  private pending(): boolean {
    const { docs, wipe } = this.read()
    return wipe || [...this.store.getState().data.levels.keys()].map((x) => PREFIX + x).concat(SANDBOX).some((id) => {
      const record = this.local(id)
      return record !== undefined && !same(record, docs[id]) && !(record.circuit === null && docs[id]?.circuit)
    })
  }

  private async wipe() {
    for (const id of new Set(this.remoteIds)) await this.docs.doc(id).delete()
    this.remoteIds = []
    this.write({ user: this.user, wipe: false, docs: {} })
  }

  // ---------- 마지막으로 같았던 기록 ----------

  private read(): Book {
    const empty: Book = { user: this.user, wipe: false, docs: {} }
    let book = this.memory
    try {
      const text = this.storage!.getItem(CLOUD_KEY)
      if (text !== null) book = JSON.parse(text) as Book
      else if (!this.memory) book = null
    } catch { /* 저장소를 쓸 수 없으면 기억한 것을 쓴다 */ }
    // 다른 계정의 것이면 처음부터 맞춘다
    return book && book.user === this.user && typeof book.docs === 'object' && book.docs !== null
      ? { user: book.user, wipe: book.wipe === true, docs: { ...book.docs } }
      : empty
  }

  private write(book: Book) {
    this.memory = book
    try {
      this.storage!.setItem(CLOUD_KEY, JSON.stringify(book))
    } catch {
      // 옛 내용이 남아 있으면 기억한 것과 어긋난다
      try { this.storage!.removeItem(CLOUD_KEY) } catch { /* 저장소를 전혀 쓸 수 없다 */ }
    }
  }
}

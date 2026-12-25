import { findLevel } from '../levels/index.ts'
import { CloudSync, type CloudDocs } from './cloud.ts'
import { openCircuit, openStorage, store } from './store.ts'

interface Claude {
  use(name: 'db'): Promise<{ collection(path: string): CloudDocs } | null>
  use(name: 'user'): Promise<{ id(): Promise<string | null> } | null>
}

/** 이만큼 기다려도 답이 없으면 브라우저에 있는 것으로 시작한다. 답은 나중에 와도 합쳐진다 */
const PATIENCE = 4000

let sync: CloudSync | null = null
/** 연결되기 전에 진행을 지웠다 */
let forgotten = false

async function connect(): Promise<void> {
  const claude = (window as unknown as { claude?: Claude }).claude
  if (!claude?.use) return
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')])
  const id = await user?.id()
  if (!db || !id) return
  sync = new CloudSync(store, db.collection(`data/users/${id}`), id, openStorage(), (level, code) => (
    (level === null || findLevel(level) !== undefined) && openCircuit(level, code) !== null
  ))
  if (forgotten) sync.forget()
  await sync.start()
}

/** 다른 기기의 진행을 받아 온다. 이 브라우저에 진행이 있으면 기다리지 않는다 */
export async function loadProgress(): Promise<void> {
  const connected = connect().catch(() => {})
  const { levels, sandbox } = store.getState().data
  if (levels.size > 0 || sandbox !== null) return
  await Promise.race([connected, new Promise((done) => setTimeout(done, PATIENCE))])
}

export function forgetProgress() {
  forgotten = true
  sync?.forget()
}

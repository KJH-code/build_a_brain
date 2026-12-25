import { type SoundName, type Voice, connectMaster, startVoice } from './synth.ts'

export type { SoundName } from './synth.ts'

const KEY = 'reflex/v1/sound'
/** 한꺼번에 울리는 소리의 수. 넘으면 가장 오래된 것을 줄인다 */
const MAX_VOICES = 8
/** 소리 장치가 이보다 늦게 깨어나면 지난 소리는 내지 않는다 (ms) */
const LATE = 250

/** 같은 소리가 다시 날 수 있을 때까지의 간격 (초). 빠른 재생에서 겹쳐 웅웅거리지 않게 한다 */
const GAPS: Partial<Record<SoundName, number>> = {
  fire: 0.045, beat: 0.12, blink: 0.08, slap: 0.08, turn: 0.12, strain: 0.11, tongue: 0.1, hide: 0.15, kick: 0.09,
  grip: 0.11, release: 0.12, throw: 0.09, drop: 0.12, seed: 0.06, empty: 0.09,
}
/** 한 틱에 함께 낸 소리는 이만큼 안에 모인다. 화음은 줄이지 않는다 */
const TOGETHER = 0.004
/** 씨앗이 이 안에 이어지면 한 음 위로 간다 (초) */
const RUN = 0.7
/** 씨앗이 올라가는 음의 수. 다 오르면 처음으로 돌아간다 */
const RUN_STEPS = 6

const listeners = new Set<() => void>()
/** 아직 읽지 않았으면 null. 저장소를 쓸 수 없어도 이 값은 창이 닫힐 때까지 남는다 */
let on: boolean | null = null
let touched = false
/** 소리를 낼 수 없는 환경인가 */
let broken = false
let audio: { context: AudioContext; master: AudioNode } | null = null
let voices: Voice[] = []
/** 소리마다 마지막으로 난 때 */
const lastAt = new Map<SoundName, number>()
let run = 0

export function soundOn(): boolean {
  if (on === null) {
    try {
      on = window.localStorage.getItem(KEY) !== 'off'
    } catch {
      on = true
    }
  }
  return on
}

export function subscribeSound(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function setSoundOn(next: boolean): void {
  on = next
  try {
    window.localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    // 저장하지 못해도 이 창에서는 고른 대로 듣는다
  }
  if (next) wake()
  else rest()
  listeners.forEach((f) => f())
}

/** 누르거나 키를 친 적이 있는가. 그 전에는 브라우저가 소리를 막는다 */
const invited = () => navigator.userActivation?.hasBeenActive ?? touched

/** 소리 장치를 깨운다. 꺼져 있거나 낼 수 없으면 null */
function wake(): typeof audio {
  if (broken || !soundOn() || document.hidden || !invited()) return null
  try {
    if (!audio) {
      const context = new AudioContext()
      audio = { context, master: connectMaster(context, context.destination) }
    }
    if (audio.context.state !== 'running') audio.context.resume().catch(() => {})
    return audio
  } catch {
    broken = true
    return null
  }
}

function rest(): void {
  voices.forEach((v) => v.stop())
  voices = []
  audio?.context.suspend().catch(() => {})
}

/** 소리를 내는 화면이 떠 있는 동안 첫 조작을 기다리고, 탭이 가려지면 쉰다. 돌려주는 함수로 끝낸다 */
export function armSound(): () => void {
  const onTouch = () => {
    touched = true
    wake()
  }
  const onHide = () => {
    if (document.hidden) rest()
    else wake()
  }
  const kinds = ['pointerdown', 'pointerup', 'keydown'] as const
  kinds.forEach((kind) => window.addEventListener(kind, onTouch, true))
  document.addEventListener('visibilitychange', onHide)
  wake()
  return () => {
    kinds.forEach((kind) => window.removeEventListener(kind, onTouch, true))
    document.removeEventListener('visibilitychange', onHide)
    rest()
  }
}

function start({ context, master }: NonNullable<typeof audio>, name: SoundName, step: number): void {
  const now = context.currentTime
  const since = now - (lastAt.get(name) ?? -Infinity)
  if (since > TOGETHER) {
    if (since < (GAPS[name] ?? 0)) return
    lastAt.set(name, now)
  }
  if (name === 'seed') {
    run = since < RUN ? (run + 1) % RUN_STEPS : 0
    step = run
  }
  voices = voices.filter((v) => v.end > now)
  while (voices.length >= MAX_VOICES) voices.shift()!.stop()
  voices.push(startVoice(context, master, name, step, now))
}

/** 소리를 낸다. 꺼져 있거나 낼 수 없는 환경이면 아무 일도 하지 않는다. step 은 낮은 음부터 0, 1, 2… */
export function playSound(name: SoundName, step = 0): void {
  const ready = wake()
  if (!ready) return
  const { context } = ready
  if (context.state === 'running') return start(ready, name, step)
  const asked = performance.now()
  context.resume().then(() => {
    if (performance.now() - asked < LATE && soundOn() && !document.hidden) start(ready, name, step)
  }).catch(() => {})
}

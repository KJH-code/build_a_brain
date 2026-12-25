/** 소리의 이름. step 이 있는 소리는 음높이를 고를 수 있다 */
export type SoundName =
  | 'place' | 'link' | 'erase'
  | 'fire'
  | 'blink' | 'slap' | 'beat'
  // 2~5장의 몸: 고개 돌리기, 근육, 혀, 숨기, 뒷발, 쥐기, 놓기, 공 던지기, 떨어지는 공, 씨앗 하나, 빈 볼
  | 'turn' | 'strain' | 'tongue' | 'hide' | 'kick' | 'grip' | 'release' | 'throw' | 'drop' | 'seed' | 'empty'
  | 'miss' | 'clear'

/** 울리고 있는 소리 하나. stop 은 딱 소리 없이 빨리 줄인다 */
export interface Voice { end: number; stop(): void }

/** 도, 레, 미, 솔, 라 */
const SCALE = [0, 2, 4, 7, 9]
const C4 = 261.63

export function pitchOf(step: number): number {
  const n = Math.max(0, Math.round(step))
  return C4 * 2 ** (Math.floor(n / SCALE.length) + SCALE[n % SCALE.length] / 12)
}

/** 언제나 같은 잡음. 소리마다 난수를 쓰지 않는다 */
const NOISE = (() => {
  let h = 0x2f6e2b1
  return Float32Array.from({ length: 4096 }, () => {
    h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x6d2b79f5) >>> 0
    return h / 0x80000000 - 1
  })
})()

/** 겹쳐도 찢어지지 않게 누르고 작게 내보낸다 */
export function connectMaster(context: BaseAudioContext, to: AudioNode): AudioNode {
  const squeeze = new DynamicsCompressorNode(context, { threshold: -16, knee: 8, ratio: 12, attack: 0.002, release: 0.12 })
  const volume = new GainNode(context, { gain: 0.6 })
  squeeze.connect(volume).connect(to)
  return squeeze
}

interface Tone {
  /** 시작 높이와 끝 높이 (Hz) */
  from: number
  to?: number
  /** 높이가 바뀌는 데 걸리는 시간 */
  glide?: number
  gain: number
  /** 소리가 커지는 시간과 사라지는 시간 (초) */
  attack?: number
  fade: number
  at: number
}

function tone(context: BaseAudioContext, out: AudioNode, { from, to = from, glide = 0.05, gain, attack = 0.002, fade, at }: Tone): void {
  const osc = new OscillatorNode(context, { frequency: from })
  osc.frequency.setValueAtTime(from, at)
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + glide)
  const env = new GainNode(context, { gain: 0 })
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(gain, at + attack)
  env.gain.exponentialRampToValueAtTime(0.0008, at + attack + fade)
  env.gain.linearRampToValueAtTime(0, at + attack + fade + 0.01)
  osc.connect(env).connect(out)
  osc.start(at)
  osc.stop(at + attack + fade + 0.02)
}

/** 나무를 스치는 듯한 짧은 잡음 */
function tap(context: BaseAudioContext, out: AudioNode, { hz, q = 1, gain, fade, at }: { hz: number; q?: number; gain: number; fade: number; at: number }): void {
  const buffer = new AudioBuffer({ length: NOISE.length, sampleRate: context.sampleRate })
  buffer.copyToChannel(NOISE, 0)
  const source = new AudioBufferSourceNode(context, { buffer })
  const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: hz, Q: q })
  const env = new GainNode(context, { gain: 0 })
  env.gain.setValueAtTime(0, at)
  env.gain.linearRampToValueAtTime(gain, at + 0.001)
  env.gain.exponentialRampToValueAtTime(0.0008, at + fade)
  source.connect(filter).connect(env).connect(out)
  source.start(at)
  source.stop(at + fade)
}

/** 나무 건반: 밑음에 네 배 높은 배음과 두드리는 소리가 잠깐 얹힌다. 높을수록 작고 짧다 */
function bar(context: BaseAudioContext, out: AudioNode, hz: number, gain: number, at: number, long = 1): void {
  const high = Math.min(1, C4 / hz + 0.35)
  tone(context, out, { from: hz, gain: gain * (0.65 + 0.35 * high), fade: (0.2 + 0.18 * high) * long, at })
  tone(context, out, { from: hz * 3.98, gain: gain * 0.2 * high, fade: 0.06, at })
  tap(context, out, { hz: 2200, gain: gain * 0.35, fade: 0.012, at })
}

const strings = new Map<number, Float32Array<ArrayBuffer>>()

/** 퉁긴 줄 하나. 짧은 잡음을 줄 길이만큼 되돌리며 무디게 한다 */
function stringOf(rate: number): Float32Array<ArrayBuffer> {
  const made = strings.get(rate)
  if (made) return made
  const period = Math.round(rate / 293.66)
  const wave = new Float32Array(Math.round(rate * 0.32))
  // 손톱이 아니라 손끝으로 퉁기듯 밑음이 가장 크게 울린다
  for (let i = 0; i < period; i++) {
    const x = i / period
    wave[i] = Math.sin(2 * Math.PI * x) + 0.45 * Math.sin(4 * Math.PI * x) + 0.25 * Math.sin(6 * Math.PI * x) + 0.12 * NOISE[i]
  }
  for (let i = period; i < wave.length; i++) {
    wave[i] = 0.492 * (wave[i - period] + wave[Math.max(0, i - period - 1)])
  }
  const peak = wave.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
  wave.forEach((v, i) => { wave[i] = (v / peak) * Math.min(1, i / 60) * (1 - i / wave.length) })
  strings.set(rate, wave)
  return wave
}

function pluck(context: BaseAudioContext, out: AudioNode, gain: number, at: number): void {
  const wave = stringOf(context.sampleRate)
  const buffer = new AudioBuffer({ length: wave.length, sampleRate: context.sampleRate })
  buffer.copyToChannel(wave, 0)
  const env = new GainNode(context, { gain })
  const source = new AudioBufferSourceNode(context, { buffer })
  source.connect(env).connect(out)
  source.start(at)
}

/** 소리마다의 음색. 울리는 길이(초)를 돌려준다 */
const RECIPES: Record<SoundName, (c: BaseAudioContext, out: AudioNode, at: number, step: number) => number> = {
  place(c, out, at) {
    tone(c, out, { from: 620, to: 430, glide: 0.03, gain: 0.6, fade: 0.1, at })
    tap(c, out, { hz: 1700, gain: 0.6, fade: 0.018, at })
    return 0.13
  },
  link(c, out, at) {
    pluck(c, out, 0.26, at)
    return 0.32
  },
  erase(c, out, at) {
    tone(c, out, { from: 250, to: 150, glide: 0.07, gain: 0.55, fade: 0.1, at })
    tap(c, out, { hz: 600, gain: 0.2, fade: 0.03, at })
    return 0.13
  },
  fire(c, out, at, step) {
    bar(c, out, pitchOf(step), 0.3, at)
    return 0.42
  },
  blink(c, out, at) {
    tone(c, out, { from: 360, to: 190, glide: 0.09, gain: 0.42, attack: 0.012, fade: 0.14, at })
    tap(c, out, { hz: 500, q: 0.7, gain: 0.25, fade: 0.05, at })
    return 0.18
  },
  slap(c, out, at) {
    tap(c, out, { hz: 1500, q: 0.6, gain: 2, fade: 0.05, at })
    tone(c, out, { from: 780, to: 260, glide: 0.03, gain: 0.6, fade: 0.07, at })
    return 0.1
  },
  beat(c, out, at) {
    // 작은 스피커에서도 들리게 한 옥타브 위를 얹는다
    const thump = (when: number, gain: number) => {
      tone(c, out, { from: 130, to: 62, glide: 0.07, gain, attack: 0.004, fade: 0.17, at: when })
      tone(c, out, { from: 230, to: 130, glide: 0.05, gain: gain * 0.45, attack: 0.004, fade: 0.08, at: when })
    }
    thump(at, 0.6)
    thump(at + 0.14, 0.32)
    return 0.34
  },
  // 아직 제 음색이 없는 소리
  turn: (c, out, at) => RECIPES.blink(c, out, at, 0),
  strain: (c, out, at) => RECIPES.blink(c, out, at, 0),
  tongue: (c, out, at) => RECIPES.blink(c, out, at, 0),
  hide: (c, out, at) => RECIPES.blink(c, out, at, 0),
  kick: (c, out, at) => RECIPES.slap(c, out, at, 0),
  grip: (c, out, at) => RECIPES.slap(c, out, at, 0),
  release: (c, out, at) => RECIPES.blink(c, out, at, 0),
  throw: (c, out, at) => RECIPES.blink(c, out, at, 0),
  drop: (c, out, at) => RECIPES.slap(c, out, at, 0),
  seed: (c, out, at) => RECIPES.blink(c, out, at, 0),
  empty: (c, out, at) => RECIPES.blink(c, out, at, 0),
  miss(c, out, at) {
    tone(c, out, { from: 220, to: 175, glide: 0.24, gain: 0.34, attack: 0.02, fade: 0.32, at })
    tone(c, out, { from: 440, to: 350, glide: 0.24, gain: 0.07, attack: 0.02, fade: 0.2, at })
    return 0.36
  },
  clear(c, out, at) {
    ;[5, 7, 8, 10].forEach((step, i) => bar(c, out, pitchOf(step), 0.3, at + i * 0.085, i === 3 ? 1.9 : 1))
    return 0.255 + 0.65
  },
}

/** 소리 하나를 at 초에 시작한다 */
export function startVoice(context: BaseAudioContext, to: AudioNode, name: SoundName, step: number, at: number): Voice {
  const out = new GainNode(context)
  out.connect(to)
  const end = at + RECIPES[name](context, out, at, step)
  return {
    end,
    stop() {
      out.gain.setTargetAtTime(0, context.currentTime, 0.008)
    },
  }
}

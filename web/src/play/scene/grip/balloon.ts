import { type Acts, type Ending, counted, total } from '../acts.ts'
import { clamp, lerp, over, smooth } from '../motion.ts'
import type { Face } from './babyRig.ts'
import { clench, firstGap, force } from './hold.ts'

export interface BalloonPose extends Face {
  /** 줄 끝이 손에서 떨어진 정도. 0 이면 손에 있고 1 이면 닿지 않는 곳에 있다 */
  away: number
  grip: number
  /** 줄을 잡으려고 든 팔 */
  arm: number
  /** 풍선에 끌려 올라간 정도 */
  lift: number
  /** 공중에서 버둥거리는 다리 */
  legs: number
  /** 세기 시작하면 부는 바람 */
  wind: number
  sway: number
  /** 터진 뒤 지난 틱. 안 터졌으면 -1 */
  pop: number
  /** 깃털이 보이는 정도와 떨어진 정도. 손을 스칠 때 0 이다 */
  feather: number
  fallen: number
  tickle: number
  breath: number
}

/** 줄이 손을 떠난 틱과 다시 손에 닿은 틱 */
interface Flight { from: number; back: number }

const flown = new WeakMap<Acts, Flight[]>()

function flights(acts: Acts): Flight[] {
  const known = flown.get(acts)
  if (known) return known
  const { inputs: { on, off }, settle, end, want } = acts
  const passes = total(counted(acts, 'out')) === want.out
  const list: Flight[] = [{ from: -Infinity, back: Infinity }]
  let here = false
  for (let t = -1; t <= end; t++) {
    if (on.includes(t)) {
      if (!here) list.at(-1)!.back = t
      here = true
      continue
    }
    if (!here || force(acts, t) > 0) continue
    // 세는 동안 잠깐 느슨해도 합이 맞으면 놓친 것이 아니다
    const firm = passes && want.out > 0 && t >= settle
    const opened = force(acts, t - 1) > 0
    const brushed = off.some((x) => x === t - 1)
    if (!firm && (opened || brushed || t >= settle)) {
      list.push({ from: t, back: Infinity })
      here = false
    }
  }
  flown.set(acts, list)
  return list
}

/** 그 틱에 줄이 손에 있는가 */
function holding(acts: Acts, tick: number): boolean {
  const last = flights(acts).findLast(({ from }) => from <= tick)!
  return tick >= last.back
}

type Fate = 'fine' | 'lost' | 'burst' | 'lifted' | 'fist'

function fateOf(acts: Acts): Fate {
  const hits = counted(acts, 'out')
  const sum = total(hits)
  const want = acts.want.out
  if (sum === want) return 'fine'
  if (want > 0) return sum > want ? 'burst' : 'lost'
  return holding(acts, hits[0].t) ? 'lifted' : 'fist'
}

function awayAt(acts: Acts, time: number): number {
  const { from, back } = flights(acts).findLast((f) => f.from <= time)!
  if (time >= back) return 0
  const u = time - from
  const free = Number.isFinite(from) ? 1.05 * smooth(u / 1.5) + 0.22 * Math.max(0, u - 0.8) : 1.1
  return lerp(Math.min(2.4, free), 0, Number.isFinite(back) ? smooth((time - back + 2.4) / 2.4) : 0)
}

export function pose(acts: Acts, time: number): BalloonPose {
  const finish = ending(acts)
  const fate = fateOf(acts)
  const u = time - (finish.fall ?? finish.tick)
  const after = (from: number, long: number) => smooth((u - from) / long)
  const lifted = fate === 'lifted' ? over(clamp((u - 0.15) / 1.7)) : 0
  const burst = fate === 'burst'
  const lost = fate === 'lost' ? after(0.3, 0.8) : 0
  const puzzled = fate === 'fist' ? after(0.3, 0.6) : 0
  const away = fate === 'lifted' && u > 0 ? 0 : awayAt(acts, time)
  const grip = clench(acts, time)
  const off = acts.inputs.off.findLast((t) => time >= t - 3) ?? null
  const v = off === null ? -3 : time - off
  const near = 1 - clamp(away)
  const joy = near * clamp(grip) * (1 - clamp(lifted * 2)) * (1 - (burst ? after(0.1, 0.2) : 0))
  const scared = Math.max(burst ? after(0.2, 0.3) : 0, clamp(lifted * 1.3))
  const tickle = clamp(1 - Math.abs(v - 0.5) / 0.9)
  const blink = 1 - clamp(1 - Math.abs(((time + 2) % 7) - 3.1) / 0.2)
  // 떠나는 풍선을 눈으로 좇는다
  const waved = finish.ok && flights(acts).length > 1 ? smooth((away - 0.1) / 0.4) : 0
  return {
    away,
    grip,
    arm: Math.max(near, clamp(grip) * 0.5, lost * 0.9, tickle * 0.85),
    lift: lifted,
    legs: lifted * Math.sin(time * 5),
    wind: smooth((time - acts.settle) / 0.8),
    sway: Math.sin(time * 1.5) + 0.4 * Math.sin(time * 2.7) + tickle * Math.sin(v * 6),
    pop: burst && u > 0.2 ? u - 0.2 : -1,
    feather: off === null ? 0 : smooth((v + 3) / 0.6) * (1 - smooth((v - 3) / 1.5)),
    fallen: v,
    tickle,
    breath: Math.sin(time * 1.2),
    eyes: blink * (1 - tickle * 0.9),
    lookX: 2.6,
    lookY: -2.4 + 2 * puzzled,
    glad: tickle,
    worry: Math.max(lost, puzzled * 0.7, scared),
    smile: 0.25 + joy * 0.65 + waved * 0.4 - 1.3 * lost - puzzled * 0.6 - scared,
    gape: joy * 0.3 + waved * 0.3 + lost * 0.4 + scared * 0.6,
    tear: Math.max(lost, 0) * after(1, 1),
  }
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'out')
  const { settle, end } = acts
  const all = acts.outputs.out
  switch (fateOf(acts)) {
    case 'fine': {
      const { on } = acts.inputs
      if (acts.want.out > 0) {
        if (firstGap(acts) <= end) return { ok: true, tick: end, text: `느슨해진 때가 있지만 모두 ${acts.want.out}번 쥐어 풍선을 붙잡았어요` }
        return { ok: true, tick: end, text: on.length > 1 ? '다시 쥔 풍선을 놓치지 않았어요' : '줄을 꼭 쥐어 풍선이 날아가지 않았어요' }
      }
      if (on.length === 0) return { ok: true, tick: end, text: all.length > 0 ? '빈손을 잠깐 쥐었다가 다시 폈어요' : '쥔 것이 없어 손을 펴고 있었어요' }
      return { ok: true, tick: end, text: all.length > 0 ? '손을 놓아 풍선이 떠올랐어요' : '줄을 쥐지 않아 풍선이 그대로 떠올랐어요' }
    }
    case 'burst': {
      // 넘쳤다면 한 틱에 여러 번 받은 틱이 반드시 있다
      const fall = hits.find(({ n }) => n > 1)!.t
      return { ok: false, tick: Math.min(end, fall + 1), fall, text: '신호가 겹쳐 줄을 너무 세게 당겨 풍선이 터졌어요' }
    }
    case 'lost': {
      const fall = firstGap(acts)
      const before = all.some(({ t }) => t < fall)
      return {
        ok: false, tick: Math.min(end, fall + 2), fall,
        text: before ? '계속 쥐지 못해 풍선이 날아갔어요' : '줄이 손에 닿았는데 쥐지 않아 풍선이 날아갔어요',
      }
    }
    case 'lifted':
      return {
        ok: false, tick: Math.min(end, hits[0].t + 2), fall: hits[0].t,
        text: hits[0].t === settle ? '줄을 놓지 않아 풍선에 끌려 올라갔어요' : '놓아야 할 줄을 다시 쥐어 풍선에 끌려 올라갔어요',
      }
    case 'fist':
      return { ok: false, tick: Math.min(end, hits[0].t + 1), fall: hits[0].t, text: '손에 줄이 없는데 빈 주먹을 쥐었어요' }
  }
}

export function say(acts: Acts, tick: number): string {
  const finish = ending(acts)
  if (!finish.ok && tick >= (finish.fall ?? finish.tick)) return finish.text
  const { on, off } = acts.inputs
  if (on.includes(tick)) return '풍선 줄이 아기 손에 닿았어요'
  if (off.includes(tick)) return '깃털이 아기 손을 간질였어요'
  const closed = force(acts, tick) > 0
  if (holding(acts, tick)) {
    if (!closed) return '풍선 줄이 아기 손에 걸쳐 있어요'
    return tick >= acts.settle ? '바람이 불어도 아기가 줄을 놓지 않아요' : '아기가 풍선 줄을 쥐고 있어요'
  }
  if (closed) return '아기가 빈 주먹을 쥐고 있어요'
  if (flights(acts).some(({ from }) => from <= tick && tick - from < 3)) return '풍선이 떠올라요'
  return on.some((t) => t > tick && t - tick <= 2) ? '풍선 줄이 아기 손으로 다가와요' : '아기가 풍선을 바라보고 있어요'
}

import { type Acts, type Ending, counted, total } from '../acts.ts'
import { clamp, quiver, smooth } from '../motion.ts'
import type { Face } from './babyRig.ts'
import { clench, firstGap, force } from './hold.ts'

export interface FingerPose extends Face {
  /** 손가락이 다가온 정도. 1 이면 손바닥에 닿았다 */
  near: number
  /** 손바닥에 닿는 순간의 떨림 */
  poke: number
  /** 손을 오므린 정도 */
  grip: number
  /** 다른 손가락보다 늦게 덮는 엄지 */
  thumb: number
  /** 어른이 손가락을 당기는 정도 */
  tug: number
  /** 빠져나간 정도 */
  slip: number
  /** 너무 세게 쥐어 아픈 정도 */
  hurt: number
  breath: number
}

const tapTick = (acts: Acts): number | null => acts.inputs.tap[0] ?? null

export function pose(acts: Acts, time: number): FingerPose {
  const tap = tapTick(acts)
  const finish = ending(acts)
  const fall = finish.fall ?? finish.tick
  const u = time - fall
  const lost = !finish.ok && tap !== null && total(counted(acts, 'out')) < acts.want.out
  const hard = !finish.ok && tap !== null && !lost
  const empty = !finish.ok && tap === null
  const grip = clench(acts, time)
  const since = tap === null ? -1 : time - tap
  const held = tap !== null && time > tap ? clamp(grip) * smooth(since / 0.3) : 0
  const slip = lost ? clamp((u - 0.1) / 1.6) ** 1.4 : 0
  const pull = tap === null ? 0 : smooth((time - acts.settle) / 0.4) * (0.65 - 0.35 * Math.cos(((time - acts.settle) * 2 * Math.PI) / 3))
  const sad = lost ? smooth((u - 0.4) / 0.8) : 0
  const hurt = hard ? smooth(u / 0.35) : 0
  const puzzled = empty ? smooth((u - 0.3) / 0.6) : 0
  const joy = held * (1 - sad) * (1 - hurt)
  // 닿으면 잠에서 깨고, 가끔 눈을 깜빡인다
  const awake = Math.max(smooth((since + 0.1) / 0.5), puzzled)
  const blink = 1 - clamp(1 - Math.abs(((time + 2) % 7) - 3.1) / 0.2)
  return {
    near: tap === null ? 0 : smooth((time - tap + 2) / 2),
    poke: quiver(since, 1.4) * smooth(since / 0.12),
    grip,
    thumb: clench(acts, time - 0.12),
    tug: pull * (1 - slip),
    slip,
    hurt,
    breath: Math.sin(time * 1.2),
    eyes: awake * blink * (1 - joy * smooth((since - 3) / 1)) * (1 - hurt),
    lookX: 2.4 * awake * (1 - puzzled * 0.4),
    lookY: 1.4 * awake,
    glad: Math.max(joy, 0) * awake,
    worry: Math.max(sad, puzzled * 0.8) - hurt,
    smile: joy * 0.9 - sad + 0.1 * (1 - puzzled) - hurt * 0.6,
    gape: sad * 0.55 + puzzled * 0.3 + joy * 0.25,
    tear: lost ? smooth((u - 1) / 1.2) : 0,
  }
}

export function ending(acts: Acts): Ending {
  const hits = counted(acts, 'out')
  const sum = total(hits)
  const { want: { out: want }, settle, end } = acts
  const all = acts.outputs.out
  if (want === 0) {
    if (sum === 0) return { ok: true, tick: end, text: all.length > 0 ? '손을 잠깐 쥐었다가 다시 펴고 있었어요' : '닿은 것이 없어 손을 편하게 펴고 있었어요' }
    const fall = hits[0].t
    return { ok: false, tick: Math.min(end, fall + 1), fall, text: '닿은 것이 없는데 빈 주먹을 쥐었어요' }
  }
  const gap = firstGap(acts)
  if (sum === want) {
    return { ok: true, tick: end, text: gap > end ? '아기가 손가락을 꼭 쥐고 놓지 않았어요' : `느슨해진 때가 있지만 모두 ${want}번 쥐어 손가락을 붙잡았어요` }
  }
  if (sum > want) {
    // 넘쳤다면 한 틱에 여러 번 받은 틱이 반드시 있다
    const fall = hits.find(({ n }) => n > 1)!.t
    return { ok: false, tick: Math.min(end, fall + 1), fall, text: '신호가 겹쳐 손가락이 아플 만큼 세게 쥐었어요' }
  }
  const before = all.some(({ t }) => t < gap)
  return {
    ok: false, tick: Math.min(end, gap + 2), fall: gap,
    text: before ? '쥐었던 손이 풀려 손가락이 빠져나갔어요' : gap === settle ? '손을 쥐지 않아 손가락이 그냥 빠져나갔어요' : '손가락이 빠져나갔어요',
  }
}

export function say(acts: Acts, tick: number): string {
  const tap = tapTick(acts)
  const finish = ending(acts)
  if (!finish.ok && tick >= (finish.fall ?? finish.tick)) return finish.text
  const closed = force(acts, tick) > 0
  if (tap === null || tick < tap) {
    if (closed) return '아기가 빈 주먹을 쥐고 있어요'
    return tap === null ? '아기가 손을 펴고 자고 있어요' : '손가락이 아기 손으로 다가와요'
  }
  if (tick >= acts.settle) return closed ? '손가락을 당겨도 아기가 놓지 않아요' : '아기 손이 느슨해졌어요'
  if (closed) return '아기가 손가락을 꼭 쥐고 있어요'
  return tick === tap ? '손가락이 아기 손바닥에 닿았어요' : '손가락이 아기 손바닥에 놓여 있어요'
}

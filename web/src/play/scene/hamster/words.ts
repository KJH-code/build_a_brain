import type { Acts, Ending } from '../acts.ts'
import { type Ask, type Kind, type Plan, until } from './plan.ts'

/** 더 나오지 않을 때 기다려 보는 틱 */
const WAIT = 14
/** 이만큼 넘치면 햄스터가 파묻힌다 */
export const BURIED = 24
/** 넘치는 것을 여기까지만 보여준다 */
const ENOUGH = 34

const ORDER = ['첫', '두', '세', '네', '다섯']
const nth = (i: number) => `${ORDER[i] ?? i + 1} 번째`

/** 씨앗을 세는 말 */
const unit = (kind: Kind) => (kind.play === 'halves' ? '쪽' : '개')

/** 넘친 씨앗이 이어지는 동안 보여준다. 띄엄띄엄 오면 첫 씨앗에서 멈춘다 */
function spillEnd(acts: Acts, plan: Plan, from: number): { tick: number; count: number } {
  const near = plan.spills.findIndex(({ t }) => t >= from)
  const first = near >= 0 && plan.spills[near].t <= from + 3 ? near : -1
  let i = Math.max(0, first)
  while (i + 1 < plan.spills.length && i - first < ENOUGH && plan.spills[i + 1].t - plan.spills[i].t <= 3) i += 1
  const tick = Math.min(acts.end, (first < 0 ? from : plan.spills[i].t) + 2)
  return { tick, count: first < 0 ? 0 : until(plan.spills, tick) - first }
}

const flood = (count: number): string | null => (
  count >= BURIED ? '쏟아지는 씨앗에 햄스터가 파묻혔어요' : count >= 8 ? '씨앗이 멈추지 않고 쏟아졌어요' : null
)

const wrong = ({ full, answers }: Ask): boolean => answers.length !== 1 || answers[0].seed !== full

/** 4-6: 처음 어긋난 대답 */
function askEnding(acts: Acts, plan: Plan): Ending {
  const got = (name: string) => acts.outputs[name].reduce((n, m) => n + (m.t >= acts.settle ? m.n : 0), 0)
  const early = [...plan.spits.map(({ t }) => ({ t, seed: true })), ...plan.empties.map(({ t }) => ({ t, seed: false }))]
    .filter(({ t }) => t >= acts.settle && t < (plan.gos[0] ?? Infinity))
    .sort((p, q) => p.t - q.t)
  const odd = plan.asks.find(wrong)
  if (got('taken') === acts.want.taken && got('empty') === acts.want.empty) {
    const last = Math.max(0, ...plan.gos, ...acts.inputs.tap, plan.spits.at(-1)?.t ?? 0, plan.empties.at(-1)?.t ?? 0)
    const text = odd || early.length > 0 ? '대답한 때는 어긋났지만, 뺐다와 비었다의 수는 모두 맞아요'
      : plan.gos.length === 0 ? '달라는 손이 없어 씨앗을 볼에 물고 있어요'
        : acts.want.empty === 0 ? '달라고 할 때마다 씨앗을 하나씩 내주었어요'
          : acts.want.taken === 0 ? '볼이 비었다고 그때마다 알려 주었어요'
            : '씨앗이 있으면 내주고, 없으면 비었다고 알렸어요'
    return { ok: true, tick: Math.min(acts.end, last + 1), text }
  }
  const spill = (fall: number, text: string): Ending => {
    const { tick, count } = spillEnd(acts, plan, fall)
    return { ok: false, fall, tick, text: flood(count) ?? text }
  }
  if (early.length > 0) {
    const [{ t, seed }] = early
    return spill(t, seed ? '아무도 달라고 하지 않았는데 씨앗을 뱉었어요' : '아무도 달라고 하지 않았는데 비었다고 했어요')
  }
  const { t, next, full, answers } = odd!
  if (answers.length === 0) {
    const tick = Math.min(acts.end, next, t + WAIT)
    return { ok: false, fall: Math.max(t, tick - 4), tick, text: '달라고 손을 내밀었는데 아무 대답이 없었어요' }
  }
  if (answers[0].seed !== full) {
    return spill(answers[0].t, full ? '볼에 씨앗이 있는데 비었다고 했어요' : '볼이 비었는데 없는 씨앗을 뱉어 냈어요')
  }
  return spill(answers[1].t, answers[1].seed === full
    ? '한 번 달라고 했는데 두 번 대답했어요' : '한 번 달라고 했는데 뺐다와 비었다를 모두 알렸어요')
}

/** 줄마다 다음 시작이 오기 전에 놓인 수 */
const rowCounts = (plan: Plan): number[] => plan.gos.map((_, i) => (
  until(plan.spits, (plan.gos[i + 1] ?? Infinity) - 0.5) - (i === 0 ? 0 : until(plan.spits, plan.gos[i] - 0.5))
))

function goodText(kind: Kind, plan: Plan): string {
  const { a, b, want, gos, spits } = plan
  if (gos.length === 0) return '시작이 오지 않아 씨앗을 볼에 물고 딴청을 피워요'
  if (want === 0) {
    if (kind.play === 'times' && b === 0) return '채울 접시가 없어 씨앗을 볼에 물고 있어요'
    if (a === 0) return '볼이 비어 있어 접시에 놓을 것이 없어요'
    return b > a ? '아기 새가 더 많아 접시에 남은 씨앗이 없어요' : '아기 새가 하나씩 다 먹어 남은 씨앗이 없어요'
  }
  if (spits[0].t < gos[0]) return `시작보다 먼저 나온 것이 있지만 모두 ${want}${kind.play === 'halves' ? '쪽이에요' : '개예요'}`
  switch (kind.play) {
    case 'halves': return `씨앗 ${a}개를 쪼개 ${want}쪽을 놓았어요`
    case 'again':
      if (rowCounts(plan).some((n) => n !== a)) return `때는 어긋났지만 모두 ${want}개를 놓았어요`
      return gos.length === 1 ? `접시 하나에 ${a}개를 놓았어요` : `접시 ${gos.length}개에 ${a}개씩, 모두 ${want}개를 놓았어요`
    case 'minus': return b === 0 ? `먹으러 온 새가 없어 ${a}개가 모두 남았어요` : `아기 새가 ${b}개를 먹고 ${want}개가 남았어요`
    case 'times': return `${a}개씩 ${b}줄, 모두 ${want}개를 놓았어요`
    default: return `볼에 담은 ${a}개를 모두 꺼내 접시를 채웠어요`
  }
}

function shortText(kind: Kind, plan: Plan, row: number): string {
  const { a, b, sum, want } = plan
  if (sum === 0) return '시작이 왔는데 씨앗을 볼에 문 채 내놓지 않았어요'
  if (kind.play === 'halves' && sum === a) return `씨앗 하나에 한 쪽씩만 놓아 ${want - sum}쪽이 모자라요`
  if (kind.play === 'again' && plan.gos.length > 1) {
    // 멈춘 접시의 이야기만 한다. 뒤의 접시는 아직 오지 않았다
    const n = rowCounts(plan)[row]
    if (n === 0) return row === 0 ? '첫 번째 접시에 아무것도 놓지 않았어요' : `${nth(row)} 접시를 받고는 몇 개였는지 잊었어요`
    return `${nth(row)} 접시를 다 채우지 못했어요`
  }
  if (kind.play === 'times' && b > 1 && sum === a) return `한 줄만 채우고 멈춰 ${want - sum}개가 모자라요`
  return `접시를 다 채우지 못하고 멈춰 ${want - sum}${unit(kind)}${unit(kind) === '쪽' ? '이' : '가'} 모자라요`
}

function overText(kind: Kind, plan: Plan): string {
  const { a, b, want, sum, gos, spits } = plan
  if (gos.length === 0) return '시작이 오지 않았는데 씨앗을 뱉었어요'
  if (spits[want].t < gos[0]) return want === 0 ? '시작이 오기도 전에 씨앗을 뱉었어요' : '시작이 오기도 전에 씨앗을 뱉어 접시가 넘쳤어요'
  if (a === 0) return '볼이 비었는데 없는 씨앗을 뱉어 냈어요'
  if (kind.play === 'times' && b === 0) return '채울 접시가 없는데 씨앗을 뱉었어요'
  if (kind.play === 'minus' && b > 0 && sum === a) return '아기 새의 몫을 빼지 않고 모두 내놓았어요'
  return want === 0 ? '남을 씨앗이 없는데 접시에 내놓았어요' : '접시가 다 찼는데 씨앗을 또 뱉었어요'
}

export function endingOf(kind: Kind, acts: Acts, plan: Plan): Ending {
  if (kind.play === 'ask') return askEnding(acts, plan)
  const { spits, sum, want, gos, a } = plan
  const lastIn = Math.max(0, ...Object.values(acts.inputs).flat())
  const last = Math.max(lastIn, spits.at(-1)?.t ?? 0)
  if (sum === want) return { ok: true, tick: Math.min(acts.end, last + 1), text: goodText(kind, plan) }
  if (sum > want) {
    const fall = spits[want].t
    const { tick, count } = spillEnd(acts, plan, fall)
    return { ok: false, fall, tick, text: flood(count) ?? overText(kind, plan) }
  }
  // 여러 번 꺼낼 때는 처음 모자란 접시에서 멈춘다. 모두 합쳐 모자라니 그런 접시가 꼭 있다
  let row = 0
  let tick = last + WAIT
  if (kind.play === 'again') {
    row = gos.findIndex((_, i) => until(spits, (gos[i + 1] ?? Infinity) - 0.5) < (i + 1) * a)
    const next = gos[row + 1] ?? Infinity
    const seen = until(spits, next - 0.5)
    tick = Math.min(next, Math.max(gos[row], seen > 0 ? spits[seen - 1].t : 0) + WAIT)
  }
  tick = Math.min(acts.end, tick)
  return { ok: false, tick, fall: Math.max(0, tick - 4), text: shortText(kind, plan, row) }
}

export function sayOf(kind: Kind, acts: Acts, plan: Plan, finish: Ending, tick: number): string {
  if (!finish.ok && tick >= finish.tick) return finish.text
  const { spits, gos, slots, trays } = plan
  const at = (list: readonly number[]) => list.includes(tick)
  const seeds = until(spits, tick)
  /** 접시에 놓인 것만 */
  const landed = seeds - until(plan.spills, tick)
  const ask = kind.play === 'ask'
  const spat = seeds > 0 && spits[seeds - 1].t === tick
  if (ask && plan.empties[until(plan.empties, tick) - 1]?.t === tick) {
    return spat ? '씨앗을 뱉으면서 비었다고도 했어요' : '볼이 비었다고 보여줘요'
  }
  if (spat) {
    if (ask) return gos.some((t) => t <= tick) ? '씨앗 하나를 손에 뱉었어요' : '달라는 손이 없는데 씨앗을 뱉었어요'
    if (spits[seeds - 1].slot < 0) return '씨앗이 접시 밖으로 떨어졌어요'
    if (!(gos[0] <= tick)) return '시작이 오기 전인데 씨앗을 뱉었어요'
    return `접시에 ${landed}${unit(kind)}째 놓았어요`
  }
  if (finish.ok && tick >= finish.tick) return finish.text
  if (at(gos) && trays.length === 0) return '시작이 왔지만 채울 접시가 없어요'
  if (at(gos)) return ask ? '하나 달라고 손을 내밀어요' : kind.play === 'again' && gos[0] !== tick ? '시작이 또 와서 새 접시가 놓였어요' : '시작이 와서 접시가 놓였어요'
  if (at(acts.inputs[ask ? 'tap' : 'a'])) return '볼에 씨앗을 하나 담아요'
  if (acts.inputs.b && at(acts.inputs.b)) return kind.play === 'minus' ? '배고픈 아기 새가 한 마리 날아와요' : '접시가 하나 더 쌓여요'
  if (gos.some((t) => t < tick)) {
    if (!ask && slots.length === 0) {
      return seeds > 0 ? '접시 밖에 씨앗이 떨어져 있어요' : trays.length === 0 ? '채울 접시가 없어요' : '접시에 놓을 씨앗이 없어요'
    }
    if (kind.play === 'again' && landed > 0 && landed >= gos.filter((t) => t <= tick).length * plan.a) {
      return landed >= slots.length ? '접시가 다 찼어요' : '접시가 찼어요. 다음 시작을 기다려요'
    }
    if (!ask) return landed === 0 ? '접시가 기다리고 있어요' : landed >= slots.length ? '접시가 다 찼어요' : '다음 씨앗을 꺼내려고 해요'
    const now = plan.asks.findLast(({ t }) => t <= tick)!
    return now.answers.some(({ t }) => t <= tick) ? '햄스터가 다음 손을 기다려요' : '손이 대답을 기다려요'
  }
  const held = plan.stock.findLast(({ t }) => t <= tick + 0.5)?.to ?? 0
  return held > 0 ? `볼에 씨앗 ${held}개를 물고 있어요` : '햄스터가 상 앞에 앉아 있어요'
}

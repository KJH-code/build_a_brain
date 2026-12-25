import type { LevelCase, LevelDef, PaletteItem } from '../core/types.ts'
import { defineLevel, pulses, type Build } from './build.ts'

const palette: PaletteItem[] = ['neuron', 'seed', 'delay']

/** 뉴런 4개를 둥글게 이은 고리. 닿음은 x0 으로 들어온다. 4-3 부터 같은 자리에 놓는다 */
function ring(b: Build): void {
  b.neuron('x0', 2, 2)
  b.neuron('x1', 2, 0)
  b.neuron('x2', 4, 0)
  b.neuron('x3', 4, 2)
  b.excite('x0', 'x1')
  b.excite('x1', 'x2')
  b.excite('x2', 'x3')
  b.excite('x3', 'x0')
}

/** 요청을 켜 두었다가 고리의 신호 하나를 지우고 요청을 끈다. 고리 옆에 놓는다 */
function removeOne(b: Build, request: string): void {
  b.neuron('req', 3, 4)
  b.neuron('kill', 3, 1)
  b.bias('hold', 6, 1)
  b.excite(request, 'req')
  b.excite('req', 'req')
  b.excite('req', 'kill')
  b.excite('x2', 'kill')
  b.inhibit('hold', 'kill')
  b.inhibit('kill', 'kill')
  b.inhibit('kill', 'x0')
  b.inhibit('kill', 'req')
}

const forgetAt = (n: number, at: number): LevelCase => ({
  inputs: { tap: pulses(2, n), forget: [at] },
  note: `공 ${n}개를 돌리는데 ${at}틱에 갈매기가 와요. ${n > 1 ? `${n - 1}개가 남아요` : '하나도 남지 않아요'}`,
})

/** 4장: 기억 */
export const chapter4: LevelDef[] = [
  defineLevel({
    id: '4-1',
    chapter: 4,
    name: '켜두기',
    desc: '손가락이 아기 손바닥에 한 번 닿으면 손을 계속 쥐게 하세요. 16틱부터 손가락을 당기니, 그때부터 매 틱 한 번씩 신호를 보내야 해요.',
    hints: [
      '닿음 신호는 한 번뿐이에요. 그 신호가 사라지지 않게 붙잡아 두세요.',
      '심장을 뛰게 한 회로를 떠올려 보세요. 이번에는 씨앗 대신 닿음 신호가 회로를 켜요.',
      '빈 뉴런 하나를 놓고 자기 자신으로 선을 이으세요. 닿음에서 그 뉴런으로, 그 뉴런에서 손으로 이으면 돼요.',
    ],
    learned: '되돌아오는 선이 지나간 신호를 붙잡아 둬요. 신호가 돌고 있는 동안 회로는 그 일을 기억해요.',
    cols: 6,
    rows: 3,
    inputs: [{ name: 'tap', title: '닿음', gx: 0, gy: 1 }],
    outputs: [{ name: 'out', title: '손', gx: 5, gy: 1 }],
    settle: 16,
    end: 28,
    earliest: {},
    cases: [
      { inputs: { tap: [3] }, note: '3틱에 손가락이 한 번 닿으면 계속 쥐어요' },
      { inputs: { tap: [9] }, note: '손가락이 늦게 닿아도 계속 쥐어요' },
      { inputs: { tap: [] }, note: '손가락이 닿지 않으면 쥐지 않아요' },
    ],
    palette,
  }, (b) => {
    b.neuron('m', 3, 1)
    b.excite('tap', 'm')
    b.excite('m', 'm')
    b.excite('m', 'out')
  }),

  defineLevel({
    id: '4-2',
    chapter: 4,
    name: '지우기',
    desc: '풍선 줄이 손에 닿으면 쥐기 신호가, 깃털이 손을 간질이면 놓기 신호가 와요. 쥐기가 오면 매 틱 한 번씩 신호를 보내 줄을 계속 쥐고, 놓기가 오면 멈추세요. 바람이 부는 22틱부터 세어요.',
    hints: [
      '켜두기 회로를 그대로 쓰세요. 놓기 신호는 돌고 있는 신호를 없애야 해요.',
      '손으로 가는 신호만 막으면 회로는 계속 켜져 있어요. 자기 자신으로 돌아오는 신호를 지우세요.',
      '켜두는 뉴런에 쥐기는 흥분선으로, 놓기는 억제선으로 이으세요.',
    ],
    learned: '흥분으로 켜고 억제로 꺼요. 이제 뉴런 하나가 켜짐과 꺼짐 가운데 하나를 기억해요.',
    cols: 6,
    rows: 5,
    inputs: [
      { name: 'on', title: '쥐기', gx: 0, gy: 1 },
      { name: 'off', title: '놓기', gx: 0, gy: 3 },
    ],
    outputs: [{ name: 'out', title: '손', gx: 5, gy: 2 }],
    settle: 22,
    end: 34,
    earliest: {},
    cases: [
      { inputs: { on: [3], off: [] }, note: '쥐기만 오면 풍선 줄을 계속 쥐어요' },
      { inputs: { on: [3], off: [12] }, note: '줄을 쥔 다음 깃털이 간질이면 놓아요' },
      { inputs: { on: [12], off: [3] }, note: '깃털이 먼저 와도 나중에 닿은 줄은 쥐어요' },
      { inputs: { on: [], off: [5] }, note: '놓기만 오면 빈손으로 조용히 있어요' },
      { inputs: { on: [3, 15], off: [9] }, note: '줄을 쥐고 놓은 다음 다시 쥐어요' },
    ],
    palette,
  }, (b) => {
    b.neuron('m', 3, 2)
    b.excite('on', 'm')
    b.inhibit('off', 'm')
    b.excite('m', 'out')
    b.excite('m', 'm')
  }),

  defineLevel({
    id: '4-3',
    chapter: 4,
    name: '숫자를 담는 고리',
    desc: '새 공이 손에 닿을 때마다 닿음 신호가 한 번 와요. 던진 공은 4틱 뒤에 돌아오니, n번 닿았으면 손이 4틱마다 n번씩 계속 던지게 하세요. 16틱부터 12틱 동안 세어요.',
    hints: [
      '뉴런 하나에 켜두면 매 틱 발화해서 몇 번 닿았는지 알 수 없어요. 신호가 되돌아오는 길을 늘리세요.',
      '뉴런 4개를 둥글게 이으면 신호 하나가 4틱에 한 바퀴를 돌아요. 신호가 둘이면 4틱에 두 번 지나가요.',
      '뉴런 4개를 고리로 이으세요. 닿음을 고리의 한 뉴런에 잇고, 고리의 한 뉴런에서 손으로 이으면 돼요.',
    ],
    learned: '고리를 도는 신호의 개수가 곧 저장한 수예요. 한 바퀴가 4틱이라 4틱 동안 지나간 신호를 세면 그 수를 읽을 수 있어요.',
    cols: 7,
    rows: 4,
    inputs: [{ name: 'tap', title: '닿음', gx: 0, gy: 2 }],
    outputs: [{ name: 'out', title: '손', gx: 6, gy: 2 }],
    settle: 16,
    end: 27,
    earliest: {},
    cases: [
      { inputs: { tap: pulses(2, 0) }, note: '공이 오지 않으면 던지지 않아요' },
      { inputs: { tap: pulses(2, 1) }, note: '공 1개가 닿으면 4틱마다 1번 던져요' },
      { inputs: { tap: pulses(2, 2) }, note: '공 2개가 닿으면 4틱마다 2번 던져요' },
      { inputs: { tap: pulses(2, 3) }, note: '공 3개가 닿으면 4틱마다 3번 던져요' },
      { inputs: { tap: pulses(2, 4) }, note: '공 4개가 닿으면 고리가 가득 차서 매 틱 던져요' },
    ],
    palette,
  }, (b) => {
    ring(b)
    b.excite('tap', 'x0')
    b.excite('x3', 'out')
  }),

  defineLevel({
    id: '4-4',
    chapter: 4,
    name: '정해진 때에 하나 빼기',
    desc: '갈매기가 16틱에 공 하나를 채러 와요. 이때 잊기 신호가 오면 고리에서 하나를 빼고, 남은 공의 수만큼 손이 4틱마다 던지게 하세요. 32틱부터 12틱 동안 세 바퀴를 세어서, 1개가 남으면 3번이에요.',
    hints: [
      '고리를 도는 신호 하나를 억제로 지우면 수가 하나 줄어요. 앞 레벨의 고리는 고르기 도구로 빈 곳에서 끌면 한꺼번에 골라져요. 그대로 복사해 여기에 붙이세요. 장치에 이은 선은 따라오지 않으니 닿음에서 고리로, 고리에서 손으로 선을 다시 이으세요.',
      '억제는 신호가 그 칸에 들어오는 바로 그 틱에 닿아야 해요. 빈 칸을 억제하면 아무 일도 없어요. 한 틱씩 돌려 보며 첫 신호의 자리를 확인하세요.',
      '닿음이 들어오는 칸은 첫 신호 때문에 3, 7, 11, 15, 19틱에 발화해요. 잊기에서 길이 2 지연선을 거쳐 그 칸으로 억제선을 이으면 19틱에 닿아요.',
    ],
    learned: '도는 신호를 제때 억제하면 저장한 수가 정확히 1 줄어들어요. 언제 억제하느냐가 무엇을 지우는지를 정해요.',
    cols: 7,
    rows: 6,
    inputs: [
      { name: 'tap', title: '닿음', gx: 0, gy: 2 },
      { name: 'forget', title: '잊기', gx: 0, gy: 4 },
    ],
    outputs: [{ name: 'out', title: '손', gx: 6, gy: 2 }],
    settle: 32,
    end: 43,
    earliest: {},
    cases: [
      forgetAt(1, 16),
      forgetAt(2, 16),
      forgetAt(3, 16),
      forgetAt(4, 16),
      { inputs: { tap: pulses(2, 2) }, note: '갈매기가 오지 않으면 공 2개를 그대로 돌려요' },
    ],
    palette,
  }, (b) => {
    ring(b)
    b.excite('tap', 'x0')
    b.excite('x3', 'out')
    b.delay('late', 2, 4, 2)
    b.excite('forget', 'late')
    b.inhibit('late', 'x0')
  }),

  defineLevel({
    id: '4-5',
    chapter: 4,
    name: '아무 때나 하나 빼기',
    desc: '이번에는 갈매기가 언제 올지 몰라요. 잊기 신호가 언제 오든 고리에서 하나만 빼고, 남은 공의 수만큼 손이 4틱마다 던지게 하세요. 32틱부터 12틱 동안 세 바퀴를 세어서, 1개가 남으면 3번이에요.',
    hints: [
      '잊기가 온 순간 억제하려는 칸이 비어 있을 수 있어요. 잊기를 뉴런 하나에 켜두고 고리의 신호가 지나갈 때까지 기다리세요. 이 뉴런이 "요청"이에요.',
      '요청이 켜져 있고 고리의 신호도 왔을 때만 발화하는 "지우기" 뉴런을 두세요. 빛과 소리가 같이 올 때만 반응하던 회로와 같아요.',
      '지우기가 발화하면 세 가지를 억제해요. 고리의 신호를 지우고, 요청을 끄고, 자기 자신도 한 틱 쉬게 해요. 쉬지 않으면 바로 뒤의 신호까지 지워요.',
      '닿음이 들어오는 칸을 1번으로 해서 고리에 차례로 번호를 붙이세요. 요청과 3번 칸에서 지우기로 흥분선을, 쉬지 않는 뉴런에서 지우기로 억제선을 이으세요. 지우기에서는 1번 칸, 요청, 자기 자신으로 억제선을 이으면 돼요.',
    ],
    learned: '요청을 기억해 두면 때를 맞추지 않아도 돼요. 회로가 스스로 알맞은 때를 기다렸다가 하나를 빼고 요청을 꺼요.',
    cols: 9,
    rows: 6,
    inputs: [
      { name: 'tap', title: '닿음', gx: 0, gy: 2 },
      { name: 'forget', title: '잊기', gx: 0, gy: 4 },
    ],
    outputs: [{ name: 'out', title: '손', gx: 8, gy: 2 }],
    settle: 32,
    end: 43,
    earliest: {},
    // 1번 닿고 네 시점에 모두 빼게 해야 고리에 바로 잇는 억제선이 전부 걸러진다
    cases: [
      forgetAt(1, 12),
      forgetAt(1, 13),
      forgetAt(1, 14),
      forgetAt(1, 15),
      forgetAt(2, 12),
      forgetAt(2, 14),
      forgetAt(3, 13),
      forgetAt(3, 15),
      { inputs: { tap: pulses(2, 2) }, note: '갈매기가 오지 않으면 공 2개를 그대로 돌려요' },
    ],
    palette,
  }, (b) => {
    ring(b)
    b.excite('tap', 'x0')
    b.excite('x3', 'out')
    removeOne(b, 'forget')
  }),

  defineLevel({
    id: '4-6',
    chapter: 4,
    name: '비었는지 알기',
    desc: '햄스터의 볼이 고리예요. 넣기가 올 때마다 씨앗이 하나 들어가요. 빼기가 올 때마다 고리에서 하나를 빼고 "뺐다"에 한 번 알리세요. 고리가 비어 있었으면 "비었다"에 한 번 알리세요.',
    hints: [
      '하나를 빼는 회로는 앞 레벨과 같아요. 요청이 어떻게 되었는지를 보면 결과를 알 수 있어요.',
      '고리의 신호는 4틱 안에 반드시 지나가요. 넉넉히 기다린 뒤에도 요청이 켜져 있으면 비어 있던 거고, 꺼져 있으면 하나를 뺀 거예요.',
      '앞 레벨에서 만든 부분을 복사해 붙일 수 있어요. 장치에 이은 선은 따라오지 않으니 다시 이으세요. 여기에 빼기에서 출발하는 길이 7 지연선을 더해 기다리는 시간을 만드세요. 다 기다렸으면 남은 요청도 꺼야 해요.',
      '차례로 놓으세요. (1) 고리 4칸, 요청, 지우기, 쉬지 않는 뉴런을 앞 레벨대로 잇고, 넣기를 고리의 1번 칸에 이으세요. (2) 빼기를 요청과 길이 7 지연선에 잇고, (3) "비었다" 앞 뉴런에 지연선과 요청을 흥분선으로, 쉬지 않는 뉴런을 억제선으로 이으세요. (4) "뺐다" 앞 뉴런에 지연선은 흥분선, 요청은 억제선으로 잇고, (5) 지연선에서 요청으로 억제선을 이으세요. (6) 두 앞 뉴런을 각각 "비었다"와 "뺐다"에 이으면 돼요.',
    ],
    learned: '하나를 빼고, 비어 있었으면 알려 주는 회로를 완성했어요. 볼에 씨앗이 몇 개 있는지를 고리가 기억해요. 다음 장부터 이 회로 전체를 "기억" 블록 하나로 써요.',
    cols: 9,
    rows: 7,
    inputs: [
      { name: 'tap', title: '넣기', gx: 0, gy: 2 },
      { name: 'take', title: '빼기', gx: 0, gy: 5 },
    ],
    outputs: [
      { name: 'empty', title: '비었다', gx: 8, gy: 4 },
      { name: 'taken', title: '뺐다', gx: 8, gy: 6 },
    ],
    settle: 8,
    end: 95,
    earliest: {},
    cases: [
      { inputs: { tap: pulses(2, 1), take: [14] }, note: '씨앗 1개를 담고 한 번 빼요' },
      { inputs: { tap: pulses(2, 1), take: [15] }, note: '씨앗 1개를 담고 한 틱 늦게 빼요' },
      { inputs: { tap: pulses(2, 1), take: [16, 33] }, note: '씨앗 1개를 담고 두 번 빼요. 두 번째에는 볼이 비어 있어요' },
      { inputs: { tap: pulses(2, 2), take: [17] }, note: '씨앗 2개를 담고 한 번 빼요. 하나는 볼에 남아요' },
      { inputs: { tap: pulses(2, 3), take: [14, 31, 48, 65] }, note: '씨앗 3개를 담고 네 번 빼요. 마지막에는 볼이 비어 있어요' },
      { inputs: { tap: [], take: [14, 31] }, note: '처음부터 빈 볼이에요. 뺄 때마다 비었다고 알려요' },
      { inputs: { tap: [30, 31], take: [10, 40] }, note: '빈 볼에서 뺀 다음, 씨앗 2개를 담고 다시 빼요' },
      { inputs: { tap: [30], take: [10, 41] }, note: '빈 볼에서 뺀 요청이 나중에 담은 씨앗을 지우면 안 돼요' },
      { inputs: { tap: pulses(2, 2), take: [] }, note: '빼기가 없으면 씨앗을 물고만 있어요' },
    ],
    palette,
  }, (b) => {
    ring(b)
    b.excite('tap', 'x0')
    removeOne(b, 'take')
    b.delay('wait', 3, 6, 7)
    b.neuron('zero', 6, 4)
    b.neuron('some', 6, 6)
    b.excite('take', 'wait')
    b.inhibit('wait', 'req')
    b.excite('wait', 'zero')
    b.excite('req', 'zero')
    b.inhibit('hold', 'zero')
    b.excite('wait', 'some')
    b.inhibit('req', 'some')
    b.excite('zero', 'empty')
    b.excite('some', 'taken')
  }),
]

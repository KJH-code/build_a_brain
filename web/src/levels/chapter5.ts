import type { LevelDef, PaletteItem } from '../core/types.ts'
import { defineLevel, pulses } from './build.ts'

const palette: PaletteItem[] = ['neuron', 'seed', 'delay', 'memory']

/** 5장: 계산 */
export const chapter5: LevelDef[] = [
  defineLevel({
    id: '5-1',
    chapter: 5,
    name: '꺼내기',
    desc: '수 A는 연달아 온 신호의 개수예요. 기억 블록에 담아 두었다가, 시작 신호가 오면 그 수만큼 결과로 보내세요. 점수에는 블록 안의 뉴런과 시냅스까지 들어가요.',
    hints: [
      '기억 블록의 단자는 넷이에요. "넣기"에 신호가 오면 수가 1 늘고, "빼기"에 오면 1 줄어요. 뺐으면 "뺐다"에서, 비어 있었으면 "비었다"에서 신호가 한 번 나와요.',
      '"뺐다"가 나올 때마다 결과로 하나를 보내고 다시 빼세요. 빌 때까지 저절로 되풀이돼요.',
      '수 A를 "넣기"에, 시작을 "빼기"에 이으세요. "뺐다"에서 결과로 하나, 같은 블록의 "빼기"로 하나 더 이으면 돼요.',
    ],
    learned: '끝났다는 신호를 다시 시작 신호로 쓰면 회로가 같은 일을 되풀이해요. 이것이 반복이고, 기억이 비면 저절로 멈춰요.',
    cols: 8,
    rows: 4,
    inputs: [
      { name: 'a', title: '수 A', gx: 0, gy: 1 },
      { name: 'go', title: '시작', gx: 0, gy: 2 },
    ],
    outputs: [{ name: 'out', title: '결과', gx: 7, gy: 1 }],
    settle: 0,
    end: 180,
    earliest: {},
    cases: [
      { inputs: { a: pulses(2, 3), go: [20] }, note: 'A = 3. 결과는 3이에요' },
      { inputs: { a: pulses(2, 1), go: [31] }, note: 'A = 1. 시작이 늦게 와요' },
      { inputs: { a: pulses(4, 5), go: [46] }, note: 'A = 5. 시작이 더 늦게 와요' },
      { inputs: { a: [], go: [20] }, note: 'A = 0. 아무것도 보내지 않아요' },
      { inputs: { a: pulses(2, 3), go: [] }, note: '시작이 없으면 보내지 않아요' },
    ],
    palette,
  }, (b) => {
    b.memory('x', 3, 1)
    b.excite('a', 'x.in')
    b.excite('go', 'x.take')
    b.excite('x.some', 'out')
    b.excite('x.some', 'x.take')
  }),

  defineLevel({
    id: '5-2',
    chapter: 5,
    name: '두 배',
    desc: '시작 신호가 오면 수 A의 두 배를 결과로 보내세요.',
    hints: [
      '꺼내기 회로를 그대로 쓰세요. 하나를 뺄 때마다 결과에는 두 번 보내면 돼요.',
      '같은 두 단자 사이에는 선을 하나만 이을 수 있어요. 두 번째 신호는 다른 길로 보내세요.',
      '"뺐다"에서 결과로 바로 하나를 잇고, 뉴런 하나를 거쳐 결과로 하나 더 이으세요. "뺐다"에서 "빼기"로 되돌리는 선도 이어야 해요.',
    ],
    learned: '한 번 뺄 때 몇 번 보내느냐가 곱하는 수를 정해요. 길을 셋으로 나누면 세 배가 돼요.',
    cols: 9,
    rows: 5,
    inputs: [
      { name: 'a', title: '수 A', gx: 0, gy: 1 },
      { name: 'go', title: '시작', gx: 0, gy: 2 },
    ],
    outputs: [{ name: 'out', title: '결과', gx: 8, gy: 1 }],
    settle: 0,
    end: 180,
    earliest: {},
    cases: [
      { inputs: { a: pulses(2, 1), go: [20] }, note: 'A = 1. 결과는 2예요' },
      { inputs: { a: pulses(2, 3), go: [31] }, note: 'A = 3. 결과는 6이에요' },
      { inputs: { a: pulses(4, 5), go: [46] }, note: 'A = 5. 결과는 10이에요' },
      { inputs: { a: [], go: [20] }, note: 'A = 0. 두 배도 0이에요' },
      { inputs: { a: pulses(2, 3), go: [] }, note: '시작이 없으면 보내지 않아요' },
    ],
    palette,
  }, (b) => {
    b.memory('x', 3, 1)
    b.neuron('twice', 6, 3)
    b.excite('a', 'x.in')
    b.excite('go', 'x.take')
    b.excite('x.some', 'x.take')
    b.excite('x.some', 'out')
    b.excite('x.some', 'twice')
    b.excite('twice', 'out')
  }),

  defineLevel({
    id: '5-3',
    chapter: 5,
    name: '여러 번 꺼내기',
    desc: '시작 신호가 올 때마다 수 A만큼 결과로 보내세요. 한 번 꺼낸 뒤에도 수를 잊으면 안 돼요.',
    hints: [
      '꺼내면 기억이 비어 버려요. 빼낸 만큼 다른 곳에 적어 두면 되찾을 수 있어요.',
      '기억 블록을 하나 더 놓으세요. 첫째에서 하나를 뺄 때마다 결과로 보내면서 둘째에도 하나를 넣으면 돼요.',
      '첫째가 비면 "비었다"가 나와요. 이 신호로 둘째에서 첫째로 되돌려 담기를 시작하세요.',
      '수 A와 시작은 꺼내기 회로처럼 첫째에 이으세요. 첫째의 "뺐다"를 결과, 둘째의 "넣기", 첫째의 "빼기"에 잇고, 첫째의 "비었다"를 둘째의 "빼기"에 이으세요. 둘째의 "뺐다"를 첫째의 "넣기"와 둘째의 "빼기"에 이으면 돼요.',
    ],
    learned: '한 일의 끝을 다음 일의 시작에 이으면 순서가 생겨요. 옮겨 담고 되돌리면 수를 읽고도 잃지 않아요.',
    cols: 10,
    rows: 6,
    inputs: [
      { name: 'a', title: '수 A', gx: 0, gy: 2 },
      { name: 'go', title: '시작', gx: 0, gy: 3 },
    ],
    outputs: [{ name: 'out', title: '결과', gx: 9, gy: 1 }],
    settle: 0,
    end: 400,
    earliest: {},
    cases: [
      { inputs: { a: pulses(2, 3), go: [20] }, note: 'A = 3. 한 번 꺼내요' },
      { inputs: { a: pulses(2, 3), go: [20, 141, 262] }, note: 'A = 3. 세 번 꺼내면 모두 9예요' },
      { inputs: { a: pulses(2, 1), go: [33, 150] }, note: 'A = 1. 두 번 꺼내면 모두 2예요' },
      { inputs: { a: pulses(4, 5), go: [26] }, note: 'A = 5. 큰 수도 빠짐없이 꺼내요' },
      { inputs: { a: [], go: [20, 141] }, note: 'A = 0. 몇 번을 꺼내도 0이에요' },
      { inputs: { a: pulses(2, 3), go: [] }, note: '시작이 없으면 보내지 않아요' },
    ],
    palette,
  }, (b) => {
    b.memory('x', 2, 2)
    b.memory('copy', 6, 3)
    b.excite('a', 'x.in')
    b.excite('go', 'x.take')
    b.excite('x.some', 'out')
    b.excite('x.some', 'copy.in')
    b.excite('x.some', 'x.take')
    b.excite('x.none', 'copy.take')
    b.excite('copy.some', 'x.in')
    b.excite('copy.some', 'copy.take')
  }),

  defineLevel({
    id: '5-4',
    chapter: 5,
    name: '뺄셈',
    desc: '시작 신호가 오면 A에서 B를 뺀 수를 결과로 보내세요. B가 A보다 크거나 같으면 아무것도 보내지 마세요.',
    hints: [
      'A와 B를 기억 블록 두 개에 따로 담으세요. 두 블록에서 번갈아 하나씩 빼면 어느 쪽이 먼저 비는지 알 수 있어요.',
      'A에서 하나를 뺐으면 B에서도 하나를 빼세요. B에서도 뺐으면 둘이 짝을 이룬 것이니 결과로 보내지 않아요.',
      'A에서 하나를 뺐는데 B가 비어 있었으면 그 하나는 남는 수예요. 결과로 보내고 다시 A에서 빼세요.',
      '시작을 A의 "빼기"에, A의 "뺐다"를 B의 "빼기"에 이으세요. B의 "뺐다"를 A의 "빼기"에 잇고, B의 "비었다"를 결과와 A의 "빼기"에 이으면 돼요.',
    ],
    learned: '"뺐다"와 "비었다"는 갈림길이에요. 어느 쪽 신호가 나오느냐에 따라 다음에 할 일이 달라져요.',
    cols: 10,
    rows: 6,
    inputs: [
      { name: 'a', title: '수 A', gx: 0, gy: 1 },
      { name: 'go', title: '시작', gx: 0, gy: 2 },
      { name: 'b', title: '수 B', gx: 0, gy: 4 },
    ],
    outputs: [{ name: 'out', title: '결과', gx: 9, gy: 4 }],
    settle: 0,
    end: 260,
    earliest: {},
    // A 와 B 가 도착하는 간격을 바꿔야 B 의 억제선으로 A 를 바로 지우는 회로가 걸러진다
    cases: [
      { inputs: { a: pulses(2, 3), b: pulses(9, 1), go: [20] }, note: '3 - 1 = 2' },
      { inputs: { a: pulses(2, 5), b: pulses(12, 2), go: [33] }, note: '5 - 2 = 3. B가 늦게 와요' },
      { inputs: { a: pulses(9, 4), b: pulses(2, 3), go: [26] }, note: '4 - 3 = 1. B가 먼저 와요' },
      { inputs: { a: pulses(2, 2), b: pulses(2, 2), go: [20] }, note: '2 - 2 = 0. A와 B가 같이 와요' },
      { inputs: { a: pulses(2, 1), b: pulses(8, 3), go: [20] }, note: 'B가 더 크면 0이에요' },
      { inputs: { a: pulses(2, 4), b: [], go: [20] }, note: 'B = 0. A가 그대로 나와요' },
      { inputs: { a: [], b: pulses(2, 2), go: [20] }, note: 'A = 0. 보낼 것이 없어요' },
      { inputs: { a: pulses(2, 3), b: pulses(9, 1), go: [] }, note: '시작이 없으면 보내지 않아요' },
    ],
    palette,
  }, (b) => {
    b.memory('x', 2, 1)
    b.memory('y', 6, 3)
    b.excite('a', 'x.in')
    b.excite('b', 'y.in')
    b.excite('go', 'x.take')
    b.excite('x.some', 'y.take')
    b.excite('y.some', 'x.take')
    b.excite('y.none', 'x.take')
    b.excite('y.none', 'out')
  }),

  defineLevel({
    id: '5-5',
    chapter: 5,
    name: '곱셈',
    desc: '시작 신호가 오면 A 곱하기 B를 결과로 보내세요.',
    hints: [
      '곱셈은 A를 B번 되풀이해 보내는 일이에요. 여러 번 꺼내기 회로가 A를 한 번 꺼내고 되돌려 담아요.',
      'B를 셋째 기억 블록에 담으세요. B에서 하나를 뺄 때마다 A 꺼내기를 한 번 시작하면 돼요.',
      '되돌려 담기가 끝나면 둘째의 "비었다"가 나와요. 이 신호로 B에서 다시 하나를 빼세요. B가 비면 저절로 멈춰요.',
      '여러 번 꺼내기 회로를 복사해 붙이고, B를 담을 셋째 기억 블록을 놓으세요. 장치에 이은 선은 따라오지 않아요. (1) 수 A를 첫째의 "넣기"에, 수 B를 B의 "넣기"에 이으세요. (2) 첫째의 "뺐다"를 결과에 다시 이으세요. (3) 시작을 B의 "빼기"에, B의 "뺐다"를 첫째의 "빼기"에, 둘째의 "비었다"를 B의 "빼기"에 이으면 돼요.',
    ],
    learned: '되풀이 안에 되풀이를 넣어 곱셈을 만들었어요. 신호를 넘기고 막는 뉴런만으로 계산하는 회로가 완성됐어요.',
    cols: 12,
    rows: 7,
    inputs: [
      { name: 'a', title: '수 A', gx: 0, gy: 1 },
      { name: 'b', title: '수 B', gx: 0, gy: 4 },
      { name: 'go', title: '시작', gx: 0, gy: 5 },
    ],
    outputs: [{ name: 'out', title: '결과', gx: 11, gy: 1 }],
    settle: 0,
    end: 600,
    earliest: {},
    cases: [
      { inputs: { a: pulses(2, 2), b: pulses(2, 3), go: [20] }, note: '2 x 3 = 6' },
      { inputs: { a: pulses(2, 3), b: pulses(9, 2), go: [33] }, note: '3 x 2 = 6. B와 시작이 늦게 와요' },
      { inputs: { a: pulses(2, 1), b: pulses(3, 4), go: [20] }, note: '1 x 4 = 4' },
      { inputs: { a: pulses(8, 4), b: pulses(2, 3), go: [26] }, note: '4 x 3 = 12. B가 먼저 와요' },
      { inputs: { a: [], b: pulses(2, 3), go: [20] }, note: 'A = 0. 몇 번을 더해도 0이에요' },
      { inputs: { a: pulses(2, 3), b: [], go: [20] }, note: 'B = 0. 한 번도 보내지 않아요' },
      { inputs: { a: pulses(2, 2), b: pulses(2, 3), go: [] }, note: '시작이 없으면 보내지 않아요' },
    ],
    palette,
  }, (b) => {
    b.memory('x', 5, 1)
    b.memory('copy', 8, 3)
    b.memory('y', 2, 4)
    b.excite('a', 'x.in')
    b.excite('b', 'y.in')
    b.excite('go', 'y.take')
    b.excite('y.some', 'x.take')
    b.excite('x.some', 'out')
    b.excite('x.some', 'copy.in')
    b.excite('x.some', 'x.take')
    b.excite('x.none', 'copy.take')
    b.excite('copy.some', 'x.in')
    b.excite('copy.some', 'copy.take')
    b.excite('copy.none', 'y.take')
  }),
]

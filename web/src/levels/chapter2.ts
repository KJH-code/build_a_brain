import type { LevelDef } from '../core/types.ts'
import { defineLevel } from './build.ts'

/** 2장: 억제 */
export const chapter2: LevelDef[] = [
  defineLevel({
    id: '2-1',
    chapter: 2,
    name: '어느 쪽이든',
    desc: '나비가 눈에 보이거나 방울이 귀에 들리면, 고양이가 그쪽으로 고개를 한 번 돌리게 하세요.',
    hints: [
      '한곳에 들어올 수 있는 선은 하나가 아니에요.',
      '눈과 귀를 각각 고개에 바로 이으세요. 뉴런은 없어도 돼요.',
    ],
    learned: '여러 선이 한곳에 모이면 어느 쪽 신호든 통해요. 이것이 "또는"이에요.',
    cols: 6,
    rows: 5,
    inputs: [
      { name: 'eye', title: '눈', gx: 0, gy: 1 },
      { name: 'ear', title: '귀', gx: 0, gy: 3 },
    ],
    outputs: [{ name: 'turn', title: '고개', gx: 5, gy: 2 }],
    settle: 0,
    end: 16,
    earliest: {},
    cases: [
      { inputs: { eye: [2] }, note: '나비가 날아와 눈에만 신호가 와요' },
      { inputs: { ear: [2] }, note: '방울이 딸랑거려 귀에만 신호가 와요' },
      { inputs: {}, note: '아무 일도 없어 고양이가 졸고 있어요' },
    ],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.excite('eye', 'turn')
    b.excite('ear', 'turn')
  }),

  defineLevel({
    id: '2-2',
    chapter: 2,
    name: '상반 억제',
    desc: '강아지가 핥으려고 달려들어요. 펴는 근육에 매 틱 신호를 보내 팔로 막으세요. 굽힘 신호가 한 번 오면 한 틱 쉬어야 해요. 강아지가 닿는 8틱부터 세어요.',
    hints: [
      '먼저 쉬지 않는 신호를 만드세요. 심장을 뛰게 한 방법 그대로예요.',
      '선을 누르면 흥분과 억제가 바뀌어요. 억제선의 신호는 같은 틱에 온 흥분 하나를 지워요.',
      '씨앗 뉴런을 자기 자신과 펴는 근육에 이으세요. 굽힘 신호에서 펴는 근육으로는 억제선을 이으면 돼요.',
    ],
    learned: '억제는 같은 틱에 온 흥분을 지워요. 한 근육이 굽힐 때 반대쪽 근육을 쉬게 하는 이 배선이 상반 억제예요.',
    cols: 6,
    rows: 5,
    inputs: [{ name: 'flex', title: '굽힘 신호', gx: 0, gy: 2 }],
    outputs: [{ name: 'extend', title: '펴는 근육', gx: 5, gy: 2 }],
    settle: 8,
    end: 30,
    earliest: {},
    cases: [
      { inputs: { flex: [] }, note: '굽힘 신호가 오지 않아 팔을 계속 펴고 있어야 해요' },
      { inputs: { flex: [14] }, note: '강아지가 낑낑거려 굽힘 신호가 한 번 와요' },
    ],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.bias('hold', 2, 2)
    b.excite('hold', 'extend')
    b.inhibit('flex', 'extend')
  }),

  defineLevel({
    id: '2-3',
    chapter: 2,
    name: '동시에만',
    desc: '파리는 보이면서 윙 소리도 나요. 눈과 귀의 신호가 같은 틱에 올 때만 개구리가 혀를 한 번 뻗게 하세요.',
    hints: [
      '두 신호를 뉴런 하나에 모으세요. 이대로는 하나만 와도 발화해요.',
      '매 틱 억제를 하나씩 받는 뉴런은 흥분이 둘 와야 발화해요.',
      '씨앗 뉴런을 자기 자신에게 이어 쉬지 않게 하세요. 그 뉴런에서 신호를 모으는 뉴런으로 억제선을 이으면 돼요.',
    ],
    learned: '늘 걸려 있는 억제는 발화에 필요한 신호 수, 곧 역치를 하나 올려요. 이것이 "그리고"예요.',
    cols: 7,
    rows: 5,
    inputs: [
      { name: 'eye', title: '눈', gx: 0, gy: 1 },
      { name: 'ear', title: '귀', gx: 0, gy: 3 },
    ],
    outputs: [{ name: 'react', title: '혀', gx: 6, gy: 2 }],
    settle: 0,
    end: 21,
    earliest: {},
    cases: [
      { inputs: { eye: [3] }, note: '나뭇잎이 지나가요. 눈에만 신호가 와요' },
      { inputs: { ear: [3] }, note: '풀숲에서 윙 소리만 나요. 귀에만 신호가 와요' },
      { inputs: { eye: [3], ear: [3] }, note: '파리가 날아와요. 눈과 귀에 같은 틱에 신호가 와요' },
      { inputs: { eye: [3], ear: [7] }, note: '나뭇잎이 지나가고 4틱 뒤에 윙 소리가 나요' },
    ],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.neuron('both', 4, 2)
    b.bias('hold', 2, 4)
    b.excite('eye', 'both')
    b.excite('ear', 'both')
    b.inhibit('hold', 'both')
    b.excite('both', 'react')
  }),
]

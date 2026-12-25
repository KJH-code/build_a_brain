import type { LevelDef } from '../core/types.ts'
import { defineLevel } from './build.ts'

/** 3장: 정렬 */
export const chapter3: LevelDef[] = [
  defineLevel({
    id: '3-1',
    chapter: 3,
    name: '경로 맞추기',
    desc: '번개가 치면 빛은 3틱에 눈에, 천둥소리는 7틱에 귀에 닿아요. 이 간격으로 둘 다 왔을 때만 강아지가 담요 밑으로 한 번 숨게 하세요.',
    hints: [
      '동시에 온 신호를 알아보는 회로는 이미 만들었어요. 먼저 온 빛을 기다리게 하면 그 회로를 쓸 수 있어요.',
      '빛이 소리보다 4틱 빨라요. 빛이 지나는 길을 뉴런 4개만큼 늘리세요.',
      '눈에서 뉴런 4개를 거쳐 모으는 뉴런으로, 귀에서는 바로 모으는 뉴런으로 이으세요. 모으는 뉴런에는 쉬지 않는 억제를 걸어야 해요.',
    ],
    learned: '빠른 쪽의 길을 늘리면 다른 때에 온 신호가 한 틱에 만나요. 지연은 기다림을 만드는 도구예요.',
    cols: 9,
    rows: 5,
    inputs: [
      { name: 'eye', title: '눈', gx: 0, gy: 1 },
      { name: 'ear', title: '귀', gx: 0, gy: 3 },
    ],
    outputs: [{ name: 'react', title: '반응', gx: 8, gy: 2 }],
    settle: 0,
    end: 30,
    earliest: {},
    cases: [
      { inputs: { eye: [3], ear: [7] }, note: '번개가 치고 4틱 뒤에 천둥이 울려요' },
      { inputs: { eye: [3] }, note: '지나가는 차의 불빛만 비쳐요' },
      { inputs: { ear: [7] }, note: '냄비가 떨어지는 소리만 나요' },
      { inputs: { eye: [3], ear: [16] }, note: '차의 불빛이 지나가고 한참 뒤에 냄비가 떨어져요. 서로 다른 일이에요' },
    ],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.neuron('both', 6, 2)
    b.bias('hold', 6, 4)
    b.chain('eye', 'both', 4, 1, 1)
    b.excite('ear', 'both')
    b.inhibit('hold', 'both')
    b.excite('both', 'react')
  }),

  defineLevel({
    id: '3-2',
    chapter: 3,
    name: '한 번만',
    desc: '강아지 배를 긁으면 신호가 매 틱 와요. 뒷발은 한 틱 걸러 한 번만 차게 하세요. 다섯 틱 긁으면 세 번이에요. 지연선은 안의 뉴런과 시냅스까지 점수에 들어가요.',
    hints: [
      '발화한 바로 다음 틱에 들어온 신호를 지워야 해요.',
      '발화했다는 사실을 가장 먼저 아는 것은 그 뉴런 자신이에요.',
      '피부와 뒷발 사이에 뉴런을 하나 놓으세요. 그 뉴런에서 자기 자신으로 억제선을 이으면 돼요.',
    ],
    learned: '발화한 뉴런이 스스로를 억제하면 다음 틱을 쉬어요. 이 쉬는 시간을 불응기라고 해요.',
    cols: 6,
    rows: 4,
    inputs: [{ name: 'touch', title: '피부', gx: 0, gy: 1 }],
    outputs: [{ name: 'out', title: '뒷발', gx: 5, gy: 1 }],
    settle: 0,
    end: 20,
    earliest: {},
    cases: [
      { inputs: { touch: [2, 3, 4, 5, 6] }, note: '손이 배를 다섯 틱 이어서 긁어요' },
      { inputs: { touch: [2] }, note: '손이 배를 한 번만 긁어요' },
    ],
    palette: ['neuron', 'seed', 'delay'],
  }, (b) => {
    b.neuron('gate', 3, 1)
    b.excite('touch', 'gate')
    b.inhibit('gate', 'gate')
    b.excite('gate', 'out')
  }),
]

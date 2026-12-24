import type { LevelDef } from '../core/types.ts'
import { defineLevel } from './build.ts'

/** 3장: 정렬 */
export const chapter3: LevelDef[] = [
  defineLevel({
    id: '3-1',
    chapter: 3,
    name: '경로 맞추기',
    desc: '한 사건의 빛은 3틱, 소리는 7틱에 도착한다. 이 간격으로 둘 다 왔을 때만 반응하라.',
    hints: [
      '동시에 온 신호를 알아보는 회로는 이미 만들었다. 먼저 온 빛을 기다리게 하면 그 회로를 쓸 수 있다.',
      '빛이 소리보다 4틱 빠르다. 빛이 지나는 길을 뉴런 4개만큼 늘린다.',
      '눈에서 뉴런 4개를 거쳐 모으는 뉴런으로, 귀에서는 바로 모으는 뉴런으로 잇는다. 모으는 뉴런에는 쉬지 않는 억제를 건다.',
    ],
    learned: '빠른 쪽의 길을 늘리면 다른 때에 온 신호가 한 틱에 만난다. 지연은 기다림을 만드는 도구다.',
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
      { inputs: { eye: [3], ear: [7] }, note: '같은 사건의 빛과 소리다' },
      { inputs: { eye: [3] }, note: '빛만 온다' },
      { inputs: { ear: [7] }, note: '소리만 온다' },
      { inputs: { eye: [3], ear: [16] }, note: '소리가 너무 늦다. 다른 사건이다' },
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
    desc: '신호가 매 틱 이어져도 한 틱 걸러 한 번만 반응하라. 다섯 번 이어지면 세 번 반응한다.',
    hints: [
      '발화한 바로 다음 틱에 들어온 신호를 지워야 한다.',
      '발화했다는 사실을 가장 먼저 아는 것은 그 뉴런 자신이다.',
      '피부와 근육 사이에 뉴런을 하나 놓는다. 그 뉴런에서 자기 자신으로 억제선을 잇는다.',
    ],
    learned: '발화한 뉴런이 스스로를 억제하면 다음 틱을 쉰다. 이 쉬는 시간을 불응기라 한다.',
    cols: 6,
    rows: 4,
    inputs: [{ name: 'touch', title: '피부', gx: 0, gy: 1 }],
    outputs: [{ name: 'out', title: '근육', gx: 5, gy: 1 }],
    settle: 0,
    end: 20,
    earliest: {},
    cases: [
      { inputs: { touch: [2, 3, 4, 5, 6] }, note: '신호가 다섯 틱 이어진다' },
      { inputs: { touch: [2] }, note: '신호가 한 번만 온다' },
    ],
    palette: ['neuron', 'seed', 'delay'],
  }, (b) => {
    b.neuron('gate', 3, 1)
    b.excite('touch', 'gate')
    b.inhibit('gate', 'gate')
    b.excite('gate', 'out')
  }),
]

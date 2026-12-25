import type { LevelDef } from '../core/types.ts'
import { defineLevel } from './build.ts'

/** 1장: 전달과 지연 */
export const chapter1: LevelDef[] = [
  defineLevel({
    id: '1-1',
    chapter: 1,
    name: '첫 신호',
    desc: '먼지가 눈에 닿으면 눈꺼풀이 한 번 감기게 하세요.',
    hints: [
      '먼지가 닿으면 눈이 신호를 내요. 신호는 선을 따라서만 움직이니 눈에서 눈꺼풀까지 길이 이어져야 해요.',
      '빈 칸에 뉴런을 놓으세요. 눈에서 뉴런으로, 뉴런에서 눈꺼풀로 선을 이으면 돼요.',
    ],
    learned: '신호를 받은 뉴런은 발화해서 선을 따라 신호를 넘겨요. 부품을 잇는 이 선을 시냅스라고 하고, 감각에서 근육까지 이어진 길을 반사라고 해요.',
    cols: 5,
    rows: 3,
    inputs: [{ name: 'eye', title: '눈', gx: 0, gy: 1 }],
    outputs: [{ name: 'lid', title: '눈꺼풀', gx: 4, gy: 1 }],
    settle: 0,
    end: 16,
    earliest: {},
    cases: [
      { inputs: { eye: [2] }, note: '먼지가 날아와 속눈썹을 스쳐요' },
      { inputs: { eye: [] }, note: '아무것도 날아오지 않아요' },
    ],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.chain('eye', 'lid', 1, 2, 1)
  }),

  defineLevel({
    id: '1-2',
    chapter: 1,
    name: '전도 지연',
    desc: '모기가 2틱에 팔에 앉아요. 8틱이나 그 뒤에 손이 한 번 내려치게 하세요. 16틱까지만 지켜봐요.',
    hints: [
      '신호가 선 하나를 건너는 데 1틱이 걸려요. 길이 길수록 늦게 도착해요.',
      '2틱에 떠나 8틱에 닿으려면 선을 6개 건너야 해요.',
      '피부와 손 사이에 뉴런 5개를 한 줄로 놓고 차례로 이으세요.',
    ],
    learned: '길의 길이가 곧 시간이에요. 신호가 길을 지나느라 늦어지는 것을 전도 지연이라고 해요.',
    cols: 8,
    rows: 3,
    inputs: [{ name: 'skin', title: '피부', gx: 0, gy: 1 }],
    outputs: [{ name: 'hand', title: '손', gx: 7, gy: 1 }],
    settle: 0,
    end: 16,
    earliest: { hand: 8 },
    cases: [{ inputs: { skin: [2] }, note: '모기가 팔에 앉아 피를 빨려고 해요' }],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.chain('skin', 'hand', 5, 1, 1)
  }),

  defineLevel({
    id: '1-3',
    chapter: 1,
    name: '쉬지 않는 심박',
    desc: '바깥 신호 없이 심장을 뛰게 하세요. 8틱부터는 매 틱 한 번씩, 거르지 않고 보내야 해요.',
    hints: [
      '씨앗이 든 뉴런은 시작할 때 저절로 한 번 발화해요. 그 한 번을 살려 둘 방법을 찾아보세요.',
      '뉴런이 낸 신호가 다시 그 뉴런에게 돌아오면 다음 틱에도 발화해요.',
      '씨앗 뉴런에서 자기 자신으로 선을 잇고, 심장으로도 선을 이으세요.',
    ],
    learned: '스스로에게 되돌아오는 선 하나면 신호가 꺼지지 않아요.',
    cols: 4,
    rows: 3,
    inputs: [],
    outputs: [{ name: 'beat', title: '심장', gx: 3, gy: 1 }],
    settle: 8,
    end: 24,
    earliest: {},
    cases: [{ inputs: {}, note: '바깥에서는 아무 신호도 오지 않아요' }],
    palette: ['neuron', 'seed'],
  }, (b) => {
    b.bias('pace', 1, 1)
    b.excite('pace', 'beat')
  }),
]

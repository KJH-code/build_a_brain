/**
 * 공용 타입 계약. 엔진·레벨·화면이 전부 여기에 기댄다.
 *
 * 층이 둘이다:
 *   Circuit  플레이어가 편집하는 회로. 블록(delay, memory)이 들어갈 수 있다.
 *   Net      엔진이 도는 원시 회로. neuron/input/output/tonic 만 있다.
 * expand() 가 Circuit 을 Net 으로 펼친다. 엔진은 블록의 존재를 모른다.
 */

export type PrimKind = 'neuron' | 'input' | 'output' | 'tonic'
export type BlockKind = 'delay' | 'memory'
export type NodeKind = PrimKind | BlockKind

/** +1 = 흥분(EPSP), -1 = 억제(IPSP) */
export type Weight = 1 | -1

// ---------- 편집 회로 ----------

/**
 * 연결 단자.
 *   일반 노드와 delay: 들어오는 쪽 'in', 나가는 쪽 'out'
 *   memory: 들어오는 쪽 'in'(1 늘리기) / 'take'(1 빼기 시도),
 *           나가는 쪽 'some'(뺐다) / 'none'(비어 있었다)
 */
export type InPort = 'in' | 'take'
export type OutPort = 'out' | 'some' | 'none'

export interface CircuitNode {
  id: number
  /** 차지하는 칸의 왼쪽 위 */
  gx: number
  gy: number
  kind: NodeKind
  /** 초기 막전위. kind 가 'neuron' 일 때만 의미가 있다. 0..9 */
  seed: number
  /** 레벨 장치 이름 (채점에 쓰는 영문 키). 장치가 아니면 '' */
  label: string
  /** 레벨 고정 장치. 삭제·이동 불가, 점수에서 제외 */
  locked: boolean
  /** kind 가 'delay' 일 때의 길이 (지연 틱 수 = 내부 뉴런 수). 2..16 */
  length?: number
}

export interface Wire {
  src: number
  srcPort: OutPort
  dst: number
  dstPort: InPort
  w: Weight
}

export interface Circuit {
  nodes: CircuitNode[]
  wires: Wire[]
  nextId: number
}

// ---------- 원시 회로 ----------

export interface NetNeuron {
  id: number
  kind: PrimKind
  seed: number
  label: string
}

export interface Synapse {
  src: number
  dst: number
  w: Weight
}

export interface Net {
  neurons: NetNeuron[]
  synapses: Synapse[]
}

/** 편집 노드 하나가 원시 회로의 어느 뉴런들이 되었는가 (그리기용) */
export interface NodeMap {
  /** 들어오는 단자 -> 원시 뉴런 id */
  in: Partial<Record<InPort, number>>
  /** 나가는 단자 -> 원시 뉴런 id */
  out: Partial<Record<OutPort, number>>
  /** 내부 뉴런 전부. delay 는 순서대로, 일반 노드는 자기 하나 */
  all: number[]
  /** memory 의 고리 뉴런 (값 = 고리에서 발화 중인 수 + 남은 막전위) */
  ring: number[]
}

export interface Expanded {
  net: Net
  map: Map<number, NodeMap>
}

// ---------- 실행 기록 ----------

/** 한 틱이 끝난 직후의 상태. 배열 순서 = Net.neurons 순서(슬롯) */
export interface Frame {
  fired: boolean[]
  pot: number[]
  /** output 누적 카운트 */
  count: number[]
  /** 이번 틱에 output 이 받은 순량 */
  recv: number[]
}

export interface Trace {
  /** frames[t] = t 틱을 처리한 직후. 길이 = end + 1 */
  frames: Frame[]
  /** reset 직후(0틱 처리 전)의 상태. 씨앗은 여기서 이미 발화해 있다 */
  initial: Frame
  /** 원시 뉴런 id -> 슬롯 */
  slot: Map<number, number>
}

// ---------- 레벨 ----------

export interface Device {
  /** 채점용 영문 키 */
  name: string
  /** 화면에 보이는 한글 이름 */
  title: string
  gx: number
  gy: number
}

export interface Expect {
  count: number
  /** 첫 도착 틱. 도착하지 않으면 null */
  first: number | null
}

export interface LevelCase {
  /** 입력 장치 이름 -> 스파이크 주입 틱 */
  inputs: Record<string, number[]>
  /** 이 케이스가 무엇을 시험하는지 한 줄 (화면 표시용) */
  note: string
}

export interface Score {
  neurons: number
  synapses: number
}

/** 레벨에서 플레이어가 설치할 수 있는 것. 'seed' = 씨앗 1 이 든 뉴런 */
export type PaletteItem = 'neuron' | 'seed' | 'delay' | 'memory'

export interface LevelDef {
  id: string
  /** 1..5 */
  chapter: number
  name: string
  /** 과제 설명 1~2문장 */
  desc: string
  /** 막혔을 때 하나씩 여는 힌트. 앞이 약하고 뒤가 구체적이다 */
  hints: string[]
  /** 클리어하면 보여줄 한두 문장: 방금 발견한 것의 이름과 의미 */
  learned: string
  cols: number
  rows: number
  inputs: Device[]
  outputs: Device[]
  /** 이 틱부터 출력을 센다 */
  settle: number
  /** 마지막 관찰 틱 (포함) */
  end: number
  /** 출력 이름 -> 이보다 빨리 도착하면 실패 */
  earliest: Record<string, number>
  cases: LevelCase[]
  palette: PaletteItem[]
  /** 참조 해답. 기대 출력과 기준 기록은 이것을 실행해서 얻는다 */
  reference: Circuit
}

// ---------- 채점 ----------

export type OutputResult = Expect

export interface CaseResult {
  ok: boolean
  got: Record<string, OutputResult>
  want: Record<string, Expect>
  /** 너무 일찍 도착해서 실패한 출력 이름들 */
  early: string[]
}

export interface GradeResult {
  ok: boolean
  cases: CaseResult[]
  score: Score
}

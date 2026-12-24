# core 함수 계약

circuit.ts  순수 함수. 받은 Circuit 을 고치지 않고 새 것을 돌려준다. 할 수 없는 편집이면 null.
  emptyCircuit(): Circuit
  newBoard(level): Circuit                               고정 장치만 놓인 판 (inputs 먼저, outputs 다음 순서로 id 1..)
  footprint(kind): {w,h}
  nodeAt(c, gx, gy): CircuitNode | undefined             차지하는 칸 전체로 판정
  canPlace(c, kind, gx, gy, cols, rows, ignore?: ReadonlySet<number>): boolean
  addNode(c, {kind, gx, gy, seed?, length?, label?, locked?}, cols, rows): {circuit, id} | null
  removeNodes(c, ids: Iterable<number>): Circuit         locked 는 남긴다. 붙은 선도 지운다
  moveNodes(c, ids: Iterable<number>, dx, dy, cols, rows): Circuit | null
  inPorts(kind): InPort[]   outPorts(kind): OutPort[]    input 은 들어오는 단자가 없고 output 은 나가는 단자가 없다
  connect(c, src, srcPort, dst, dstPort, w = 1): Circuit | null   같은 네 값의 선이 있으면 null
  removeWire(c, index): Circuit    toggleWire(c, index): Circuit
  setSeed(c, id, seed): Circuit    0..9 로 자른다      setLength(c, id, n): Circuit   2..16 으로 자른다
  copyNodes(c, ids): Clip          pasteNodes(c, clip, gx, gy, cols, rows): {circuit, ids} | null   놓을 수 없는 노드가 하나라도 있으면 null
  FREE_BOARD: {cols, rows}                               자유 편집 판의 크기
  cropCircuit(c, cols, rows): Circuit                    통째로 판 안에 있는 부품과 그 사이의 선만. 버릴 것이 없으면 c 그대로
  score(c): Score                                        펼친 뒤 locked 장치를 뺀 뉴런 수, 전체 시냅스 수
expand.ts   expand(c): Expanded
sim.ts      class Sim { constructor(net); reset(); inject(id); step(); tick; frame(): Frame }
trace.ts    runTrace(net, inputs: Record<label, number[]>, end): Trace
            memoryValue(trace, map: NodeMap, t): number    t = -1 이면 initial
grade.ts    expected(level): Record<string, Expect>[]      참조 해답을 실행해서 얻는다. 레벨별로 한 번만 계산
            par(level): Score
            grade(level, circuit): GradeResult
codec.ts    encodeCircuit(c): string                       URL 에 안전한 짧은 문자열
            decodeCircuit(text): Circuit | null            잘못된 입력은 예외 없이 null
            loadOnto(level, saved): Circuit | null         저장·공유된 회로를 그 레벨 판에 얹는다. 고정 장치는 항상 레벨 정의를 따른다
            cropFree(saved): Circuit                       자유 편집 판에 들어가는 부분만
            loadFree(saved): Circuit | null                저장·공유된 회로를 자유 편집 판에 얹는다. 판 밖의 부품이 있으면 null

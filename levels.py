"""
레벨 정의 + 검증기

핵심 설계:
  각 레벨은 '참조 해답'(ref)을 코드로 갖는다.
  기대 출력은 참조 해답을 실제로 돌려서 자동 생성한다.
  -> 손계산 오류 없음
  -> 레벨이 풀린다는 게 자동 보장됨
  -> 참조 해답의 점수가 곧 '기준 기록'
"""

from lab import Sim


# =====================================================
class Level:
    def __init__(self, lid, name, desc, grid, inputs, outputs,
                 cases, ref, earliest=None, hint="", settle=0, end=None):
        self.id = lid
        self.name = name
        self.desc = desc
        self.grid = grid              # (열, 행) 사용 가능 영역
        self.inputs = inputs          # [(이름, gx, gy)]
        self.outputs = outputs        # [(이름, gx, gy)]
        self.cases = cases            # [{"in": {이름: [틱,...]}}]
        self.ref = ref                # 참조 해답 빌더
        self.earliest = earliest or {}   # {출력이름: 최소 도착 틱}
        self.hint = hint
        self.settle = settle          # 이 틱부터 출력을 센다 (초기 지연 무시)
        self.end = end or (max(
            max([t for ts in c["in"].values() for t in ts] + [0])
            for c in cases) + 14)
        self.want = None              # 검증 시 채워짐
        self.par = None               # 참조 해답 점수

    # ---------- 고정 장치 배치 ----------
    def setup(self, sim):
        sim.neurons.clear()
        sim.syns.clear()
        sim.nid = 0
        ids = {}
        for nm, gx, gy in self.inputs:
            ids[nm] = sim.add(gx, gy, "input")
            sim.neurons[ids[nm]].label = nm
            sim.neurons[ids[nm]].locked = True
        for nm, gx, gy in self.outputs:
            ids[nm] = sim.add(gx, gy, "output")
            sim.neurons[ids[nm]].label = nm
            sim.neurons[ids[nm]].locked = True
        sim.reset()
        return ids


# =====================================================
def run_case(sim, ids, case, end, settle=0):
    """한 케이스 실행.  출력별 (관찰창 내 스파이크 수, 첫 도착 틱) 반환"""
    sim.reset()
    first, cnt = {}, {}
    for t in range(end + 1):
        for nm, ticks in case["in"].items():
            if t in ticks and nm in ids:
                sim.pending.append(ids[nm])
        sim.step()
        for nm, nid in ids.items():
            n = sim.neurons.get(nid)
            if n and n.kind == "output" and n.recv > 0:
                if nm not in first:
                    first[nm] = t
                if t >= settle:
                    cnt[nm] = cnt.get(nm, 0) + n.recv
    out = {}
    for nm, nid in ids.items():
        n = sim.neurons.get(nid)
        if n and n.kind == "output":
            out[nm] = (cnt.get(nm, 0), first.get(nm))
    return out


def compute_want(lv):
    """참조 해답을 돌려서 기대 출력을 만든다"""
    sim = Sim()
    ids = lv.setup(sim)
    lv.ref(sim, ids)
    sim.reset()
    lv.want = [run_case(sim, ids, c, lv.end, lv.settle) for c in lv.cases]
    lv.par = score(sim, lv)
    return lv.want


def score(sim, lv):
    fixed = len(lv.inputs) + len(lv.outputs)
    return {"neurons": len(sim.neurons) - fixed,
            "synapses": len(sim.syns)}


def verify(sim, lv, ids):
    """플레이어 회로 검증. (통과여부, 케이스별 결과) 반환"""
    if lv.want is None:
        compute_want(lv)
    results = []
    ok_all = True
    for i, c in enumerate(lv.cases):
        got = run_case(sim, ids, c, lv.end, lv.settle)
        exp = lv.want[i]
        ok = True
        for nm, (cnt, ft) in exp.items():
            gc, gf = got.get(nm, (0, None))
            if gc != cnt:
                ok = False
            lo = lv.earliest.get(nm)
            if lo is not None and gf is not None and gf < lo:
                ok = False
        results.append((ok, got, exp))
        ok_all = ok_all and ok
    sim.reset()
    return ok_all, results


# =====================================================
#  참조 해답 빌더 헬퍼
# =====================================================
def chain(sim, a, b, k, gx, gy, w=1):
    """a -> (뉴런 k개) -> b"""
    prev = a
    for i in range(k):
        nid = sim.add(gx + i, gy, "neuron")
        sim.connect(prev, nid)
        prev = nid
    sim.connect(prev, b)
    if w < 0:
        sim.syns[-1].w = -1
    return prev


def tonic(sim, gx, gy):
    nid = sim.add(gx, gy, "neuron")
    sim.neurons[nid].seed = 1
    sim.selfloop(nid)
    return nid


# =====================================================
#  레벨들
# =====================================================
LEVELS = []


def L(*a, **k):
    lv = Level(*a, **k)
    LEVELS.append(lv)
    return lv


# ---------- 1장: 전달과 지연 ----------
L("1-1", "첫 신호",
  "눈에서 온 신호를 눈꺼풀로 보내라.",
  (5, 3),
  [("eye", 0, 1)], [("lid", 4, 1)],
  [{"in": {"eye": [2]}}, {"in": {"eye": []}}],
  ref=lambda s, i: chain(s, i["eye"], i["lid"], 1, 2, 1),
  hint="뉴런을 놓고 눈 -> 뉴런 -> 눈꺼풀 순서로 클릭")

L("1-2", "전도 지연",
  "신호는 시냅스 하나당 1틱 걸린다. 8틱 이후에 도착시켜라.",
  (8, 3),
  [("skin", 0, 1)], [("hand", 7, 1)],
  [{"in": {"skin": [2]}}],
  ref=lambda s, i: chain(s, i["skin"], i["hand"], 5, 1, 1),
  earliest={"hand": 8},
  hint="뉴런 하나가 1틱. 몇 개를 거쳐야 하나?")

L("1-3", "쉬지 않는 심박",
  "외부 입력 없이, 8틱 이후로는 매 틱 계속 출력하라.",
  (4, 3),
  [], [("beat", 3, 1)],
  [{"in": {}}],
  ref=lambda s, i: (lambda t: s.connect(t, i["beat"]))(tonic(s, 1, 1)),
  settle=8, end=24,
  hint="씨앗 뉴런을 설치하면 0틱에 딱 한 번 발화한다. 그 발화를 계속 살려두려면?")

# ---------- 2장: 억제 ----------
L("2-1", "어느 쪽이든",
  "눈이든 귀든, 하나라도 신호가 오면 반응하라.",
  (6, 5),
  [("eye", 0, 1), ("ear", 0, 3)], [("turn", 5, 2)],
  [{"in": {"eye": [2]}},
   {"in": {"ear": [2]}},
   {"in": {}}],
  ref=lambda s, i: (s.connect(i["eye"], i["turn"]),
                    s.connect(i["ear"], i["turn"])),
  hint="그냥 둘 다 연결하면 된다")

L("2-2", "상반 억제",
  "굽힘 신호가 오면 펴기 근육은 멈춰야 한다.",
  (6, 5),
  [("flex", 0, 2)], [("extend", 5, 2)],
  [{"in": {"flex": []}},
   {"in": {"flex": [14]}}],
  ref=lambda s, i: (lambda t: (s.connect(t, i["extend"]),
                               s.connect(i["flex"], i["extend"]),
                               setattr(s.syns[-1], "w", -1))
                    )(tonic(s, 2, 2)),
  settle=8, end=30,
  hint="평소엔 계속 내보내다가, 신호가 오면 상쇄시켜라 (선을 클릭하면 빨간 선)")

L("2-3", "동시에만",
  "빛과 소리가 같은 틱에 올 때만 반응하라.",
  (7, 5),
  [("eye", 0, 1), ("ear", 0, 3)], [("react", 6, 2)],
  [{"in": {"eye": [3]}},
   {"in": {"ear": [3]}},
   {"in": {"eye": [3], "ear": [3]}},
   {"in": {"eye": [3], "ear": [7]}}],
  ref=lambda s, i: (lambda g, t: (
      s.connect(i["eye"], g), s.connect(i["ear"], g),
      s.connect(t, g), setattr(s.syns[-1], "w", -1),
      s.connect(g, i["react"]))
  )(s.add(4, 2, "neuron"), tonic(s, 2, 4)),
  hint="입력 두 개를 모으고, 상시 억제로 역치를 하나 올려라")

# ---------- 3장: 정렬 ----------
L("3-1", "경로 맞추기",
  "빛은 3틱, 소리는 7틱에 도착한다. 둘이 같은 사건일 때만 반응하라.",
  (9, 5),
  [("eye", 0, 1), ("ear", 0, 3)], [("react", 8, 2)],
  [{"in": {"eye": [3], "ear": [7]}},
   {"in": {"eye": [3]}},
   {"in": {"ear": [7]}},
   {"in": {"eye": [3], "ear": [16]}}],
  ref=lambda s, i: (lambda g, t: (
      chain(s, i["eye"], g, 4, 1, 1),
      s.connect(i["ear"], g),
      s.connect(t, g), setattr(s.syns[-1], "w", -1),
      s.connect(g, i["react"]))
  )(s.add(6, 2, "neuron"), tonic(s, 6, 4)),
  hint="빛이 4틱 빨리 온다. 빛 쪽 경로를 늘려서 둘을 같은 틱에 만나게 하라")

L("3-2", "한 번만",
  "신호가 계속 와도 출력은 한 틱 걸러 한 번만.",
  (6, 4),
  [("touch", 0, 1)], [("out", 5, 1)],
  [{"in": {"touch": [2, 3, 4, 5, 6]}},
   {"in": {"touch": [2]}}],
  ref=lambda s, i: (lambda g: (
      s.connect(i["touch"], g),
      s.selfloop(g), setattr(s.syns[-1], "w", -1),
      s.connect(g, i["out"]))
  )(s.add(3, 1, "neuron")),
  hint="자기 자신을 억제하면 연속 발화를 막을 수 있다")


# =====================================================
if __name__ == "__main__":
    print(f"{'레벨':<6}{'이름':<14}{'기대출력':<28}{'참조 점수'}")
    print("-" * 76)
    for lv in LEVELS:
        compute_want(lv)
        w = "  ".join(
            f"[{','.join(f'{k}={v[0]}' for k, v in c.items())}]"
            for c in lv.want)
        print(f"{lv.id:<6}{lv.name:<14}{w:<28}"
              f"뉴런 {lv.par['neurons']}, 시냅스 {lv.par['synapses']}")

    # 참조 해답이 실제로 통과하는지 자체 검증
    print()
    ok = True
    for lv in LEVELS:
        sim = Sim()
        ids = lv.setup(sim)
        lv.ref(sim, ids)
        passed, _ = verify(sim, lv, ids)
        if not passed:
            ok = False
            print(f"  !! {lv.id} 참조 해답이 자기 검증 실패")
    print("자체 검증:", "전부 통과" if ok else "실패 있음")

"""
파이썬 구현을 '정답지'로 삼아 스펙과 골든 벡터를 JSON 으로 뽑는다.

    python3 tools/export_spec.py

산출물:
    unity/Assets/Reflex/Resources/levels.json   레벨 정의 + 기대 출력 (런타임용)
    unity/Tests/Fixtures/golden.json            엔진 골든 벡터 (테스트용)

왜 필요한가:
    이 프로젝트는 결정성이 최우선 기준이다 (CONTEXT.md 2장). 엔진을 C# 으로
    다시 쓰면 미묘한 1틱 차이가 조용히 들어오고, 그 순간 레벨의 정답이 달라진다.
    그래서 파이썬 엔진의 실행 궤적을 그대로 뽑아 C# 이 재현하는지 검증한다.
    새 레벨이나 부품을 추가하면 이 스크립트를 다시 돌려 벡터를 갱신할 것.
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from lab import Sim                                          # noqa: E402
import levels as LV                                          # noqa: E402
from parts import (Build, mk_tonic, mk_loop, mk_inc,          # noqa: E402
                   mk_decjz, wire)
import mechanisms as MECH                                    # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEVELS_OUT = os.path.join(ROOT, "unity", "Assets", "Reflex",
                          "Resources", "levels.json")
GOLDEN_OUT = os.path.join(ROOT, "unity", "Tests", "Fixtures", "golden.json")


# =====================================================
#  회로 직렬화
# =====================================================
def dump_circuit(sim):
    """뉴런은 삽입 순서(id 순)로 고정한다. 순서가 곧 슬롯 번호가 된다."""
    return {
        "neurons": [
            {"id": n.id, "gx": n.gx, "gy": n.gy, "kind": n.kind,
             "seed": n.seed, "label": n.label or "",
             "locked": bool(n.locked)}
            for n in sorted(sim.neurons.values(), key=lambda x: x.id)],
        "synapses": [{"src": y.src, "dst": y.dst, "w": y.w}
                     for y in sim.syns],
    }


def trace(sim, inject, ticks):
    """
    파이썬 엔진의 실행 궤적.
      fired: 틱별로 발화한 뉴런 id (정렬)
      final: 종료 시점의 막전위 / 출력 카운트
    발화 순서열 + 최종 막전위가 같으면 두 엔진은 같다고 본다.
    """
    sim.reset()
    fired = []
    for t in range(ticks):
        for nid in inject.get(t, []):
            sim.pending.append(nid)
        sim.step()
        fired.append(sorted(sim.fired))
    return {
        "ticks": ticks,
        "inject": {str(t): list(v) for t, v in sorted(inject.items())},
        "fired": fired,
        "final": {
            "pot": {str(n.id): n.pot
                    for n in sorted(sim.neurons.values(), key=lambda x: x.id)
                    if n.kind != "output"},
            "count": {str(n.id): n.count
                      for n in sorted(sim.neurons.values(),
                                      key=lambda x: x.id)
                      if n.kind == "output"},
        },
    }


def vector(name, sim, inject, ticks):
    v = {"name": name}
    v.update(dump_circuit(sim))
    v.update(trace(sim, inject, ticks))
    return v


# =====================================================
#  1. 레벨 (참조 해답 + 케이스별 궤적)
# =====================================================
def export_levels():
    out_levels = []
    vectors = []
    for lv in LV.LEVELS:
        LV.compute_want(lv)

        sim = Sim()
        ids = lv.setup(sim)
        lv.ref(sim, ids)

        # 런타임용 레벨 정의
        out_levels.append({
            "id": lv.id,
            "name": lv.name,
            "desc": lv.desc,
            "hint": lv.hint,
            "grid": {"cols": lv.grid[0], "rows": lv.grid[1]},
            "settle": lv.settle,
            "end": lv.end,
            "inputs": [{"name": nm, "gx": gx, "gy": gy}
                       for nm, gx, gy in lv.inputs],
            "outputs": [{"name": nm, "gx": gx, "gy": gy}
                        for nm, gx, gy in lv.outputs],
            "earliest": {k: v for k, v in sorted(lv.earliest.items())},
            "cases": [
                {"inputs": {nm: list(ts)
                            for nm, ts in sorted(c["in"].items())},
                 "want": {nm: {"count": cnt, "first": first}
                          for nm, (cnt, first) in sorted(w.items())}}
                for c, w in zip(lv.cases, lv.want)],
            "par": {"neurons": lv.par["neurons"],
                    "synapses": lv.par["synapses"]},
            "ref": dump_circuit(sim),
        })

        # 골든 벡터: 참조 해답을 케이스별로 실행
        for i, case in enumerate(lv.cases):
            inject = {}
            for nm, ticks in case["in"].items():
                if nm in ids:
                    for t in ticks:
                        inject.setdefault(t, []).append(ids[nm])
            vectors.append(vector(f"level/{lv.id}/case{i}", sim,
                                  inject, lv.end + 1))
    return out_levels, vectors


# =====================================================
#  2. 부품 / 프로그램 (mechanisms.py 의 회로들)
# =====================================================
def export_parts():
    vectors = []
    L = MECH.L

    # tonic, 래치, AND 팬인 3
    b = Build()
    mk_tonic(b, "bias")
    b.add("g")
    b.epsp("bias", "g")
    vectors.append(vector("part/tonic", b.sim, {}, 12))

    b = Build()
    for i in range(2):
        mk_tonic(b, f"bias{i}")
    for i in range(3):
        b.add(f"x{i}")
    b.add("g")
    for i in range(3):
        b.epsp(f"x{i}", "g")
    for i in range(2):
        b.ipsp(f"bias{i}", "g")
    inject = {3: [b.id[f"x{i}"] for i in range(3)],
              10: [b.id["x0"], b.id["x1"]]}
    vectors.append(vector("part/and3", b.sim, inject, 20))

    # 루프 포화 (총량 보존)
    b = Build()
    ring = mk_loop(b, "x", L)
    vectors.append(vector("part/loop_saturated", b.sim,
                          {t: [b.id["x0"]] for t in range(10)}, 30))

    # DECJZ 값 x 위상 전부
    for V in range(4):
        for ph in range(L):
            b = Build()
            bias = mk_tonic(b)
            ring = mk_loop(b, "x", L)
            go, nz, zero = mk_decjz(b, "dz", ring, bias)
            inject = {t: [b.id["x0"]] for t in range(V)}
            tgo = 8 + ph
            inject.setdefault(tgo, []).append(b.id[go])
            vectors.append(vector(f"part/decjz_v{V}_ph{ph}", b.sim,
                                  inject, tgo + MECH.WAIT + 8))

    # 프로그램: 덧셈 / 복사 / 곱셈
    for X, Y in ((2, 3), (0, 4)):
        b, rx, ry, halt, start = MECH.prog_add()
        inject = {}
        for i in range(X):
            inject[i] = [b.id["x0"]]
        for i in range(Y):
            inject.setdefault(20 + i, []).append(b.id["y0"])
        inject.setdefault(40, []).append(b.id[start])
        vectors.append(vector(f"prog/add_{X}_{Y}", b.sim, inject, 140))

    for X in (3,):
        b, rx, ry, rt, halt, start = MECH.prog_copy()
        inject = {i: [b.id["x0"]] for i in range(X)}
        inject[20] = [b.id[start]]
        vectors.append(vector(f"prog/copy_{X}", b.sim, inject, 140))

    for X, Y in ((2, 3),):
        b, rx, ry, rz, halt, start = MECH.prog_mul()
        inject = {}
        for i in range(X):
            inject[i] = [b.id["x0"]]
        for i in range(Y):
            inject.setdefault(20 + i, []).append(b.id["y0"])
        inject.setdefault(40, []).append(b.id[start])
        vectors.append(vector(f"prog/mul_{X}_{Y}", b.sim, inject, 320))

    return vectors


# =====================================================
if __name__ == "__main__":
    lv_defs, lv_vectors = export_levels()
    part_vectors = export_parts()
    vectors = lv_vectors + part_vectors

    levels_doc = {
        "note": "python3 tools/export_spec.py 가 생성한다. 직접 고치지 말 것.",
        "levels": lv_defs,
    }
    golden_doc = {
        "note": "파이썬 엔진(lab.Sim)의 실행 궤적. C# 포팅이 재현해야 한다.",
        "rules": [
            "delta = 들어온 EPSP 수 - 들어온 IPSP 수",
            "막전위 += delta;  막전위 < 0 이면 0;  막전위 >= 1 이면 발화 후 -1",
            "모든 시냅스 지연 = 1틱, 갱신은 더블 버퍼링",
            "input 은 막전위가 없다 (delta > 0 이면 1발)",
            "output 은 누적기 (같은 틱에 여러 발을 받는다)",
            "seed >= 1 인 neuron 은 reset 시점에 미리 발화한다",
        ],
        "vectors": vectors,
    }

    for path, doc in ((LEVELS_OUT, levels_doc), (GOLDEN_OUT, golden_doc)):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fp:
            json.dump(doc, fp, ensure_ascii=False, indent=1, sort_keys=False)
            fp.write("\n")
        kb = os.path.getsize(path) / 1024
        print(f"{os.path.relpath(path, ROOT):<48} {kb:7.1f} KB")

    steps = sum(v["ticks"] for v in vectors)
    print(f"\n레벨 {len(lv_defs)}개, 골든 벡터 {len(vectors)}개, "
          f"검증 대상 틱 {steps}개")

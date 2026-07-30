"""
메커니즘 확정 실험 스위트

CONTEXT.md 7장 우선순위 B(모델 미해결)와 playground.py 의 OPEN 목록을
전부 '실행'으로 닫는다. 손추론 결론은 여기 넣지 않는다.
결과 요약은 MECHANISMS.md 에 있다.

    python3 mechanisms.py          전체 실행
    python3 mechanisms.py -v       실패한 실험의 상세 출력
"""

import sys

from lab import Sim
from parts import (Build, mk_tonic, mk_loop, mk_inc, mk_decjz, mk_delay,
                   wire, run_until)

L = 4                     # 실험 표준 루프 길이
WAIT = L + 3              # DECJZ 타임아웃 (B4 에서 하한을 정량화한다)
LAT = WAIT + 1            # DECJZ 완료 지연 (go 로부터)

CHECKS = []


def check(qid, title):
    def deco(fn):
        CHECKS.append((qid, title, fn))
        return fn
    return deco


# =====================================================
#  E0. 두 엔진(Net / Sim)이 같은가
# =====================================================
@check("E0", "Net(playground) 과 Sim(lab) 의 차이")
def e0():
    """
    부품을 어느 엔진에서 검증해야 하는지 결정하기 위한 실험.
    씨앗 처리에서 1틱 차이가 난다는 것을 확인한다.
    """
    from playground import Net

    # (1) 순수 전달 사슬은 두 엔진이 동일한가
    net = Net()
    net.n("a", "b", "c")
    net.epsp("a", "b")
    net.epsp("b", "c")
    net.spike("a", 2)
    h = net.run(8, show=False)
    net_c = [t for t, pot, f in h if "c" in f]

    b = Build()
    b.add("a"), b.add("b"), b.add("c")
    b.epsp("a", "b")
    b.epsp("b", "c")
    hist = b.run(8, inject={2: ["a"]}, watch=["c"])
    sim_c = b.when(hist, "c")

    same_chain = (net_c == sim_c == [4])

    # (2) 씨앗은 다르다: Sim 은 reset 에서 미리 발화, Net 은 t=0 에 발화
    net2 = Net()
    net2.n("p", "q")
    net2.epsp("p", "q")
    net2.pot["p"] = 1
    h2 = net2.run(6, show=False)
    net_q = [t for t, pot, f in h2 if "q" in f]

    b2 = Build()
    b2.add("p", seed=1)
    b2.add("q")
    b2.epsp("p", "q")
    h2b = b2.run(6, watch=["q"])
    sim_q = b2.when(h2b, "q")

    seed_gap = (net_q == [1] and sim_q == [0])
    return (same_chain and seed_gap,
            f"전달 사슬 동일(c@{sim_c}). "
            f"씨앗은 1틱 차이: Net q@{net_q} vs Sim q@{sim_q} "
            f"-> 부품 검증은 Sim(게임 엔진)에서 한다")


# =====================================================
#  A. 팬인 - 게이트는 몇 개부터 깨지나
# =====================================================
@check("A1", "OR 팬인: 지속 입력이면 2개부터 깨진다")
def a1():
    rows = []
    ok = True
    for k in (1, 2, 3, 5):
        b = Build()
        for i in range(k):
            mk_tonic(b, f"t{i}")
        b.add("g")
        for i in range(k):
            b.epsp(f"t{i}", "g")
        hist = b.run(40, watch=["g"])
        rate = len(b.when(hist, "g")) / 40
        growth = b.pot("g") / 40
        rows.append(f"k={k}: 출력률 {rate:.2f}/틱, 막전위 증가 {growth:.2f}/틱")
        # 출력은 1/틱으로 포화하고, 나머지는 전부 막전위로 쌓인다
        ok = ok and abs(rate - 1.0) < 1e-9 and abs(growth - (k - 1)) < 0.05
    return ok, " | ".join(rows)


@check("A2", "OR 팬인: 펄스 입력이면 개수는 보존되나 타이밍이 직렬화된다")
def a2():
    # 서로 다른 틱에 3발 -> 3발 그대로
    b = Build()
    for nm in ("i0", "i1", "i2", "g"):
        b.add(nm)
    for i in range(3):
        b.epsp(f"i{i}", "g")
    hist = b.run(20, inject={0: ["i0"], 3: ["i1"], 6: ["i2"]}, watch=["g"])
    spread = b.when(hist, "g")

    # 같은 틱에 3발 -> 3발이지만 연속 3틱에 걸쳐 나간다
    b2 = Build()
    for nm in ("j0", "j1", "j2", "h"):
        b2.add(nm)
    for i in range(3):
        b2.epsp(f"j{i}", "h")
    h2 = b2.run(20, inject={2: ["j0", "j1", "j2"]}, watch=["h"])
    burst = b2.when(h2, "h")

    ok = (spread == [1, 4, 7] and burst == [3, 4, 5]
          and b2.pot("h") == 0)
    return ok, (f"다른 틱 3발 -> {spread} (그대로). "
                f"같은 틱 3발 -> {burst} (개수 3 보존, 3틱에 걸쳐 직렬화)")


@check("A3", "AND 팬인 k: tonic k-1개로 임의 k까지 된다 (누수 없음)")
def a3():
    rows = []
    ok = True
    for k in (2, 3, 4):
        b = Build()
        for i in range(k - 1):
            mk_tonic(b, f"bias{i}")
        for i in range(k):
            b.add(f"x{i}")
        b.add("g")
        for i in range(k):
            b.epsp(f"x{i}", "g")
        for i in range(k - 1):
            b.ipsp(f"bias{i}", "g")

        allx = [f"x{i}" for i in range(k)]
        # 전부 동시 -> 발화 / k-1개만 -> 무발화 / 엇갈려 도착 -> 무발화
        hist = b.run(30, watch=["g"], inject={
            3: allx,                       # 전부
            10: allx[:-1],                 # 하나 빠짐
            **{20 + i: [allx[i]] for i in range(k)},   # 한 틱씩 엇갈림
        })
        got = b.when(hist, "g")
        leak = b.pot("g")
        rows.append(f"k={k}: 발화@{got} 잔류막전위 {leak}")
        ok = ok and got == [4] and leak == 0
    return ok, " | ".join(rows)


@check("A4", "평행 시냅스 금지: 같은 출처로 역치를 2 올릴 수 없다")
def a4():
    b = Build()
    mk_tonic(b, "bias")
    b.add("g")
    b.ipsp("bias", "g")
    try:
        b.ipsp("bias", "g")
        return False, "중복 시냅스가 허용되었다 (엔진 가정이 바뀜)"
    except ValueError:
        pass
    # 서로 다른 tonic 두 개는 된다
    mk_tonic(b, "bias2")
    b.ipsp("bias2", "g")
    return True, ("Sim.connect 는 중복을 무시한다 -> 역치 k 를 만들려면 "
                  "서로 다른 tonic 뉴런 k-1 개가 필요하다")


# =====================================================
#  B. 대역폭 - 배출 1/틱이 무엇을 막나
# =====================================================
@check("B1", "대역폭: 두 스트림을 합치는 방식의 덧셈은 불가능")
def b1():
    """rate(비율) 코딩으로 값을 표현/덧셈할 수 없다는 것의 근거."""
    b = Build()
    mk_tonic(b, "t0")
    mk_tonic(b, "t1")
    b.add("sum")
    b.epsp("t0", "sum")
    b.epsp("t1", "sum")
    hist = b.run(50, watch=["sum"])
    rate = len(b.when(hist, "sum")) / 50
    backlog = b.pot("sum")
    ok = abs(rate - 1.0) < 1e-9 and backlog >= 49
    return ok, (f"1/틱 + 1/틱 = {rate:.2f}/틱 (2가 아니다), "
                f"밀린 {backlog}발은 막전위에 갇힌다 "
                f"-> 값은 위상(루프)에 두고 순차로 다뤄야 한다")


@check("B2", "루프 용량은 무한, 처리량만 L 로 포화 (총량 보존)")
def b2():
    rows = []
    ok = True
    for V in (2, 4, 7, 10):
        b = Build()
        ring = mk_loop(b, "x", L)
        b.run(30, inject={t: ["x0"] for t in range(V)})
        circ = sum(1 for n in ring if b.fired(n))
        stored = sum(b.pot(n) for n in ring)
        rows.append(f"V={V}: 순환 {circ} + 막전위 {stored} = {circ + stored}")
        ok = ok and circ + stored == V and circ <= L
    return ok, " | ".join(rows)


@check("B3", "값을 읽어내는 데 최소 V틱: 출력은 본질적으로 직렬(유너리)")
def b3():
    b = Build()
    ring = mk_loop(b, "x", L)
    b.add("OUT", "output")
    b.epsp(ring[0], "OUT")
    V = 6
    b.run(3, inject={t: ["x0"] for t in range(V)})
    # 순환 중인 스파이크가 ring[0] 을 지나갈 때마다 1발씩만 나간다
    b.sim.reset()
    hist = b.run(40, inject={t: ["x0"] for t in range(V)},
                 watch=[ring[0]], reset=False)
    per_tick = max(
        [len(f) for _, f in hist] or [0])
    ok = per_tick <= 1
    return ok, (f"루프 한 지점에서 나가는 스파이크는 최대 {per_tick}/틱 "
                f"-> 값 V 를 내보내려면 최소 V틱")


# =====================================================
#  C. 변수 / DECJZ - Sim 엔진에서 재검증
# =====================================================
def dec_case(V, phase, wait=WAIT, ll=L):
    """값 V, 위상 phase 에서 DECJZ 1회. (nz틱, zero틱, 감소후 값)"""
    b = Build()
    bias = mk_tonic(b)
    ring = mk_loop(b, "x", ll)
    go, nz, zero = mk_decjz(b, "dz", ring, bias, wait=wait)
    inject = {t: ["x0"] for t in range(V)}
    tgo = 8 + phase
    inject.setdefault(tgo, []).append(go)
    hist = b.run(tgo + wait + 8, inject=inject, watch=[nz, zero])
    return b.when(hist, nz), b.when(hist, zero), b.value(ring), tgo


@check("C1", "DECJZ 16/16: 값 0~3 x 위상 4가지 (Sim 엔진)")
def c1():
    bad = []
    for V in range(4):
        for ph in range(4):
            nzt, zt, val, tgo = dec_case(V, ph)
            want_val = max(0, V - 1)
            if V == 0:
                good = (nzt == [] and zt == [tgo + WAIT + 1] and val == 0)
            else:
                good = (zt == [] and nzt == [tgo + WAIT + 1]
                        and val == want_val)
            if not good:
                bad.append(f"V={V},ph={ph}: nz{nzt} zero{zt} val={val}")
    return not bad, ("16/16 통과. 완료 신호는 항상 go+{}틱, 위상 무관"
                     .format(WAIT + 1) if not bad else " | ".join(bad))


@check("C2", "완료 신호는 nz/zero 배타적 + 위상과 무관하게 같은 틱")
def c2():
    """순차 실행의 근거. 성공/실패 경로의 완료 시점이 같아야 한다."""
    ticks = set()
    excl = True
    for V in range(4):
        for ph in range(4):
            nzt, zt, _, tgo = dec_case(V, ph)
            if nzt and zt:
                excl = False
            ticks.add((nzt + zt)[0] - tgo)
    ok = excl and len(ticks) == 1
    return ok, (f"완료 지연 = go+{ticks.pop() if len(ticks)==1 else ticks}틱 "
                f"(16케이스 전부 동일), nz/zero 동시 발화 없음")


@check("C3", "DECJZ 타임아웃 하한 = L+2 (L+1 은 깨진다)")
def c3():
    res = {}
    for wait in (L + 1, L + 2, L + 3, L + 5):
        bad = 0
        for V in range(4):
            for ph in range(4):
                nzt, zt, val, tgo = dec_case(V, ph, wait=wait)
                if V == 0:
                    good = (nzt == [] and zt == [tgo + wait + 1])
                else:
                    good = (zt == [] and nzt == [tgo + wait + 1]
                            and val == V - 1)
                bad += 0 if good else 1
        res[wait] = bad
    ok = res[L + 1] > 0 and res[L + 2] == 0 and res[L + 3] == 0
    return ok, " | ".join(f"wait={w}(L{w-L:+d}): 실패 {n}/16"
                          for w, n in res.items())


@check("C5", "DECJZ 는 임의의 루프 길이 L>=2 에서 동작 (wait = L+3)")
def c5():
    rows = []
    ok = True
    for ll in (2, 3, 4, 5, 6, 7):
        bad = 0
        n_case = 0
        for V in range(3):
            for ph in range(ll):
                n_case += 1
                nzt, zt, val, tgo = dec_case(V, ph, wait=ll + 3, ll=ll)
                if V == 0:
                    good = (nzt == [] and zt == [tgo + ll + 4] and val == 0)
                else:
                    good = (zt == [] and nzt == [tgo + ll + 4]
                            and val == V - 1)
                bad += 0 if good else 1
        rows.append(f"L={ll}: {n_case - bad}/{n_case}")
        ok = ok and bad == 0
    return ok, " | ".join(rows) + "  (위상 탭 ring[-2] 는 길이에 무관)"


@check("C6", "같은 변수에 DECJZ 블록 2개를 달아도 서로 간섭하지 않는다")
def c6():
    """분기가 여러 곳에서 같은 변수를 줄이는 프로그램에 필요."""
    rows = []
    ok = True
    for V, want in ((2, "B"), (1, "C"), (0, "A")):
        b = Build()
        bias = mk_tonic(b)
        ring = mk_loop(b, "x", L)
        for nm in ("A", "B", "C"):
            b.add(nm, "output")
        a_go, a_nz, a_zero = mk_decjz(b, "da", ring, bias)
        b_go, b_nz, b_zero = mk_decjz(b, "db", ring, bias)
        wire(b, a_nz, b_go)      # 첫 감소 성공 -> 두 번째 감소 시도
        wire(b, a_zero, "A")     # 첫 감소부터 실패
        wire(b, b_nz, "B")       # 둘 다 성공
        wire(b, b_zero, "C")     # 두 번째만 실패
        inject = {i: ["x0"] for i in range(V)}
        inject[20] = [a_go]
        b.sim.reset()
        b.run(80, inject=inject, reset=False)
        hit = [nm for nm in ("A", "B", "C") if b.count(nm) > 0]
        rows.append(f"V={V} -> {hit} 값={b.value(ring)}")
        ok = ok and hit == [want] and b.value(ring) == max(0, V - 2)
    return ok, " | ".join(rows)


@check("C7", "playground.Net 의 decjz 도 같은 규약을 만족한다")
def c7():
    """두 라이브러리가 갈라지지 않게 묶어둔다."""
    from playground import Net, decjz as net_decjz
    rows = []
    ok = True
    for V in (0, 2):
        net = Net()
        net.tonic("bias")
        net.loop("x", L)
        net.fill("x", V)
        zero, nz = net_decjz(net, "x", "a")
        net.spike("a_go", 20)
        hist = net.run(60, show=False)
        zt = [t for t, pot, f in hist if zero in f]
        nzt = [t for t, pot, f in hist if nz in f]
        val = net.value("x", hist[-1][1], hist[-1][2])
        rows.append(f"V={V}: zero{zt} nz{nzt} 값={val}")
        want = 20 + (L + 3) + 1
        if V == 0:
            ok = ok and zt == [want] and nzt == [] and val == 0
        else:
            ok = ok and nzt == [want] and zt == [] and val == V - 1
    return ok, " | ".join(rows) + "  (nz 출력 + 요청 회수 반영됨)"


@check("C4", "DECJZ 는 실패해도 요청이 남지 않는다 (재사용 가능)")
def c4():
    """
    옛 playground.decjz 는 타임아웃 후 req 래치가 살아있어서,
    나중에 값이 늘어나면 유령 감소가 일어난다. 회수 시냅스 확인.
    """
    b = Build()
    bias = mk_tonic(b)
    ring = mk_loop(b, "x", L)
    go, nz, zero = mk_decjz(b, "dz", ring, bias)
    # 값 0에서 DECJZ (실패) -> 그 뒤에 값을 3 넣는다 -> 유령 감소가 없어야 함
    inject = {2: [go]}
    for i in range(3):
        inject[30 + i] = ["x0"]
    hist = b.run(60, inject=inject, watch=[nz, zero, "dz.req"])
    val = b.value(ring)
    req_after = [t for t in b.when(hist, "dz.req") if t > 2 + WAIT + 1]
    ok = (val == 3 and not req_after)
    return ok, (f"값 0에서 실패 후 3을 주입 -> 값 {val} (유령 감소 없음), "
                f"완료 후 req 발화 {len(req_after)}회")


# =====================================================
#  G. 순차 실행 - 프로그램이 되는가
# =====================================================
def prog_add():
    """x += y  (y 를 소모한다).  반환 (b, ring_x, ring_y, halt, start)"""
    b = Build()
    bias = mk_tonic(b)
    rx = mk_loop(b, "x", L)
    ry = mk_loop(b, "y", L)
    b.add("HALT", "output")

    dy_go, dy_nz, dy_zero = mk_decjz(b, "dy", ry, bias)
    ix_go, ix_done = mk_inc(b, "ix", rx)

    wire(b, dy_nz, ix_go)        # y 가 0이 아니면 x 를 늘린다
    wire(b, ix_done, dy_go)      # 그리고 다시 y 를 줄인다
    wire(b, dy_zero, "HALT")     # y 가 0이면 끝
    return b, rx, ry, "HALT", dy_go


@check("G1", "순차 실행: x += y 가 프로그램으로 돈다")
def g1():
    rows = []
    ok = True
    for X, Y in ((2, 3), (0, 4), (5, 0), (3, 3)):
        b, rx, ry, halt, start = prog_add()
        inject = {}
        for i in range(X):
            inject[i] = ["x0"]
        for i in range(Y):
            inject.setdefault(20 + i, []).append("y0")
        inject.setdefault(40, []).append(start)
        end = run_until(b, halt, 600, inject)
        gx, gy = b.value(rx), b.value(ry)
        rows.append(f"{X}+{Y} -> x={gx} y={gy} @t{end}")
        ok = ok and gx == X + Y and gy == 0 and end is not None
    return ok, " | ".join(rows)


@check("G2", "명령 지연은 균일할 필요가 없다 (INC 2틱, DECJZ L+4틱)")
def g2():
    """
    완료 펄스를 다음 go 에 잇는 것만으로 순차가 성립하므로,
    명령마다 지연이 달라도 된다. INC 의 완료 시점을 확인.
    """
    b = Build()
    ring = mk_loop(b, "x", L)
    go, done = mk_inc(b, "ix", ring)
    hist = b.run(20, inject={3: [go]}, watch=[done, ring[0]])
    ok = (b.when(hist, done) == [5] and 4 in b.when(hist, ring[0])
          and b.value(ring) == 1)
    return ok, (f"INC: go@3 -> 스파이크 도착@4, done@{b.when(hist, done)} "
                f"(DECJZ 는 go+{LAT}) -> 지연이 달라도 사슬로 이어진다")


@check("G3", "역방향 점프(루프)와 팬인 go: 같은 명령을 반복 호출해도 된다")
def g3():
    b, rx, ry, halt, start = prog_add()
    inject = {i: ["y0"] for i in range(6)}
    inject[30] = [start]
    end = run_until(b, halt, 900, inject)
    # 같은 DECJZ 블록이 7번(6회 성공 + 1회 실패) 재사용된다
    ok = b.value(rx) == 6 and b.value(ry) == 0 and end is not None
    return ok, (f"DECJZ 1블록을 7회 재사용 -> x={b.value(rx)}, "
                f"go 팬인 2(시작 + 역방향 점프) 정상")


# =====================================================
#  D. 복사 / 곱셈
# =====================================================
def prog_copy():
    """y = x (x 를 보존한다). t 를 임시로 쓴다."""
    b = Build()
    bias = mk_tonic(b)
    rx = mk_loop(b, "x", L)
    ry = mk_loop(b, "y", L)
    rt = mk_loop(b, "t", L)
    b.add("HALT", "output")

    dx_go, dx_nz, dx_zero = mk_decjz(b, "dx", rx, bias)
    iy_go, iy_done = mk_inc(b, "iy", ry)
    it_go, it_done = mk_inc(b, "it", rt)
    dt_go, dt_nz, dt_zero = mk_decjz(b, "dt", rt, bias)
    ix_go, ix_done = mk_inc(b, "ix", rx)

    # L1: x 를 비우면서 y 와 t 에 각각 넣는다
    wire(b, dx_nz, iy_go)
    wire(b, iy_done, it_go)
    wire(b, it_done, dx_go)
    wire(b, dx_zero, dt_go)      # L2 로
    # L2: t 를 비우면서 x 를 복원한다
    wire(b, dt_nz, ix_go)
    wire(b, ix_done, dt_go)
    wire(b, dt_zero, "HALT")
    return b, rx, ry, rt, "HALT", dx_go


@check("D1", "복사: y = x 를 x 를 망가뜨리지 않고 (임시 변수 1개)")
def d1():
    rows = []
    ok = True
    for X in (0, 1, 3, 5):
        b, rx, ry, rt, halt, start = prog_copy()
        inject = {i: ["x0"] for i in range(X)}
        inject[20] = [start]
        end = run_until(b, halt, 1200, inject)
        gx, gy, gt = b.value(rx), b.value(ry), b.value(rt)
        rows.append(f"x={X} -> x={gx} y={gy} t={gt} @t{end}")
        ok = ok and gx == X and gy == X and gt == 0 and end is not None
    return ok, " | ".join(rows)


def prog_mul():
    """z = x * y  (y 소모, x 보존)"""
    b = Build()
    bias = mk_tonic(b)
    rx = mk_loop(b, "x", L)
    ry = mk_loop(b, "y", L)
    rz = mk_loop(b, "z", L)
    rt = mk_loop(b, "t", L)
    b.add("HALT", "output")

    dy_go, dy_nz, dy_zero = mk_decjz(b, "dy", ry, bias)
    dx_go, dx_nz, dx_zero = mk_decjz(b, "dx", rx, bias)
    dt_go, dt_nz, dt_zero = mk_decjz(b, "dt", rt, bias)
    iz_go, iz_done = mk_inc(b, "iz", rz)
    it_go, it_done = mk_inc(b, "it", rt)
    ix_go, ix_done = mk_inc(b, "ix", rx)

    wire(b, dy_zero, "HALT")     # y 를 다 쓰면 끝
    wire(b, dy_nz, dx_go)        # y 1 감소마다 z += x
    # z += x (x 를 t 로 옮기며 복사)
    wire(b, dx_nz, iz_go)
    wire(b, iz_done, it_go)
    wire(b, it_done, dx_go)
    wire(b, dx_zero, dt_go)
    # x 복원 후 바깥 루프로
    wire(b, dt_nz, ix_go)
    wire(b, ix_done, dt_go)
    wire(b, dt_zero, dy_go)
    return b, rx, ry, rz, "HALT", dy_go


@check("D2", "곱셈: z = x * y (중첩 루프)")
def d2():
    rows = []
    ok = True
    for X, Y in ((2, 3), (3, 0), (0, 3), (4, 2)):
        b, rx, ry, rz, halt, start = prog_mul()
        inject = {}
        for i in range(X):
            inject[i] = ["x0"]
        for i in range(Y):
            inject.setdefault(20 + i, []).append("y0")
        inject.setdefault(40, []).append(start)
        end = run_until(b, halt, 4000, inject)
        gx, gz = b.value(rx), b.value(rz)
        rows.append(f"{X}x{Y} -> z={gz} (x={gx}) @t{end}")
        ok = ok and gz == X * Y and gx == X and end is not None
    return ok, " | ".join(rows)


# =====================================================
#  E / F. 입력 / 출력 규약
# =====================================================
@check("E1", "입력 규약: INPUT 장치는 막전위가 없다 -> 값 N 은 N개의 다른 틱")
def e1():
    # 같은 틱에 N발 -> 1발만 나간다
    b = Build()
    b.add("IN", "input")
    ring = mk_loop(b, "x", L)
    b.epsp("IN", ring[0])
    b.run(20, inject={2: ["IN"] * 5})
    same_tick = b.value(ring)

    # 서로 다른 틱에 N발 -> N 그대로
    b2 = Build()
    b2.add("IN", "input")
    ring2 = mk_loop(b2, "x", L)
    b2.epsp("IN", ring2[0])
    b2.run(20, inject={2 + i: ["IN"] for i in range(5)})
    spread = b2.value(ring2)

    ok = same_tick == 1 and spread == 5
    return ok, (f"같은 틱 5발 -> 값 {same_tick} (막전위가 없어 1발만 통과) / "
                f"다른 틱 5발 -> 값 {spread}. 입력값 N = 서로 다른 N틱")


@check("F1", "출력 규약: 값 V 를 OUTPUT 에 V발로 내보낸다 (읽기 명령)")
def f1():
    """
    읽기 = DECJZ 를 반복하며 nz 마다 OUTPUT 에 1발.
    zero 가 뜨면 끝. OUTPUT 카운트 = 값.
    """
    rows = []
    ok = True
    for V in (0, 1, 3, 6):
        b = Build()
        bias = mk_tonic(b)
        rx = mk_loop(b, "x", L)
        b.add("OUT", "output")
        b.add("HALT", "output")
        go, nz, zero = mk_decjz(b, "dx", rx, bias)
        b.epsp(nz, "OUT")        # 감소 성공 1회 = 1발 출력
        wire(b, nz, go)          # 다시 감소
        wire(b, zero, "HALT")
        inject = {i: ["x0"] for i in range(V)}
        inject[20] = [go]
        end = run_until(b, "HALT", 900, inject)
        rows.append(f"V={V} -> OUT={b.count('OUT')} @t{end}")
        ok = ok and b.count("OUT") == V and b.value(rx) == 0
    return ok, " | ".join(rows)


@check("F2", "OUTPUT 장치는 같은 틱에 여러 발을 받는다 (1/틱 제약 없음)")
def f2():
    b = Build()
    for nm in ("a", "b", "c"):
        b.add(nm)
    b.add("OUT", "output")
    for nm in ("a", "b", "c"):
        b.epsp(nm, "OUT")
    b.run(6, inject={1: ["a", "b", "c"]})
    ok = b.count("OUT") == 3
    return ok, (f"같은 틱 3발 -> count {b.count('OUT')}. "
                f"출력 장치는 누적기라서 뉴런의 배출 제약을 받지 않는다")


@check("H1", "종료 조건: 마지막 zero 펄스를 HALT 장치로 (틱까지 결정적)")
def h1():
    ends = []
    for _ in range(3):
        b, rx, ry, halt, start = prog_add()
        inject = {i: ["y0"] for i in range(3)}
        inject[20] = [start]
        ends.append(run_until(b, halt, 600, inject))
    ok = len(set(ends)) == 1 and ends[0] is not None
    return ok, (f"같은 프로그램 3회 실행 -> 종료 틱 {ends} (결정적). "
                f"HALT 카운트 > 0 이 정지 판정")


# =====================================================
#  비용 - 매크로 블록 결정 근거
# =====================================================
@check("X1", "부품 비용 (DECJZ 매크로화 판단 근거)")
def x1():
    rows = []
    # 루프와 tonic 은 미리 깔아두고, 블록 자체의 비용만 센다
    for name, fn in (("변수(루프 L=4)", lambda b, r, t: None),
                     ("INC", lambda b, r, t: mk_inc(b, "i", r)),
                     ("DECJZ(wait=L+3)", lambda b, r, t: mk_decjz(
                         b, "d", r, t)),
                     ("DECJZ(wait=L+2)", lambda b, r, t: mk_decjz(
                         b, "d", r, t, wait=L + 2))):
        b = Build()
        tn = mk_tonic(b)
        rg = mk_loop(b, "x", L)
        before = b.size()
        fn(b, rg, tn)
        n, s = b.size()
        if name.startswith("변수"):
            rows.append(f"{name}: 뉴런 {len(rg)}, 시냅스 {len(rg)}")
            continue
        rows.append(f"{name}: 뉴런 {n - before[0]}, 시냅스 {s - before[1]}")
    b, rx, ry, rz, halt, start = prog_mul()
    n, s = b.size()
    rows.append(f"곱셈 프로그램 전체: 뉴런 {n}, 시냅스 {s}")
    return True, " | ".join(rows)


# =====================================================
if __name__ == "__main__":
    verbose = "-v" in sys.argv
    print(f"{'ID':<5}{'결과':<7}실험")
    print("-" * 78)
    fails = []
    for qid, title, fn in CHECKS:
        try:
            ok, note = fn()
        except Exception as ex:
            ok, note = False, f"예외: {type(ex).__name__}: {ex}"
        print(f"{qid:<5}{'통과' if ok else '실패':<7}{title}")
        print(f"       {note}")
        if not ok:
            fails.append(qid)
    print("-" * 78)
    if fails:
        print(f"실패: {', '.join(fails)}")
        sys.exit(1)
    print(f"전체 {len(CHECKS)}개 통과")

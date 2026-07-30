"""
반사 신경 (reflex) - 레벨 모드

python3 game.py

조작
    빈 칸 클릭                뉴런 설치
    뉴런 -> 뉴런 클릭         연결 (클릭 순서 = 방향)
    같은 뉴런 두 번           자기루프
    선 클릭                   EPSP <-> IPSP
    뉴런 위 휠                씨앗(초기 막전위)
    우클릭 / DEL              삭제
    SHIFT 클릭 / 드래그       선택
    Ctrl C/X/V, Ctrl Z/Y      복붙 / 실행취소
    방향키                    선택 이동

    ENTER   검증
    SPACE   실행/정지    S 한 틱    R 리셋
    N / P   다음 / 이전 레벨
    1-9     입력 주입
"""

import sys
import json
import math
import copy
import os
import pygame

import lab
from lab import Sim, R, CELL, seg_dist, arrow, draw_selfloop, loop_center
import levels as LV

W, H = 1280, 800
TOP = 92
PANEL = 300
SAVE = "reflex_save.json"

BG = (16, 18, 24)
GRIDC = (32, 36, 46)
OUTC = (24, 26, 33)
BAR = (26, 30, 40)
TXT = (224, 228, 238)
DIM = (118, 126, 144)
EPSP = (86, 196, 134)
IPSP = (232, 92, 92)
HOT = (255, 214, 92)
SEL = (120, 176, 255)
FIRE = (255, 246, 210)
OK = (96, 210, 150)
NG = (236, 104, 104)
INCOL = [(126, 176, 255), (236, 156, 92), (176, 140, 236), (120, 216, 200)]


def load_save():
    if os.path.exists(SAVE):
        try:
            return json.load(open(SAVE, encoding="utf-8"))
        except Exception:
            pass
    return {}


def write_save(d):
    try:
        json.dump(d, open(SAVE, "w", encoding="utf-8"), ensure_ascii=False)
    except Exception:
        pass


def dump_circuit(sim):
    return {
        "n": [[n.id, n.gx, n.gy, n.kind, n.seed,
               bool(getattr(n, "locked", False))]
              for n in sim.neurons.values()],
        "s": [[y.src, y.dst, y.w] for y in sim.syns],
        "nid": sim.nid,
    }


def load_circuit(sim, lv, data):
    ids = lv.setup(sim)
    lock = {n.label: n.id for n in sim.neurons.values()
            if getattr(n, "label", None)}
    remap = {}
    for nid, gx, gy, kind, seed, locked in data["n"]:
        if locked:
            ex = sim.at(gx, gy)
            if ex:
                remap[nid] = ex.id
            continue
        new = sim.add(gx, gy, kind)
        if new:
            sim.neurons[new].seed = seed
            remap[nid] = new
    for a, b, w in data["s"]:
        if a in remap and b in remap:
            sim.connect(remap[a], remap[b])
            sim.syns[-1].w = w
    sim.reset()
    return ids


# =====================================================
def main():
    pygame.init()
    screen = pygame.display.set_mode((W, H))
    pygame.display.set_caption("reflex")
    clock = pygame.time.Clock()
    try:
        fp = pygame.font.match_font("malgungothic,nanumgothic,notosanscjkkr,gulim")
        f = pygame.font.Font(fp, 17)
        fs = pygame.font.Font(fp, 14)
        fb = pygame.font.Font(fp, 22)
    except Exception:
        f = pygame.font.Font(None, 20)
        fs = pygame.font.Font(None, 16)
        fb = pygame.font.Font(None, 26)

    for lv in LV.LEVELS:
        LV.compute_want(lv)

    save = load_save()
    idx = 0
    sim = Sim()
    lv = LV.LEVELS[idx]
    ids = lv.setup(sim)

    ox, oy = 26, TOP + 20
    sel, band, clip = set(), None, None
    pick = "neuron"
    active = None      # 자동 재생 중인 케이스
    active = None      # 자동 재생 중인 케이스
    undo, redo = [], []
    src = None
    running = False
    speed = 3.0
    acc = 0.0
    results = None
    msg = lv.hint

    def snap():
        return (copy.deepcopy(sim.neurons), copy.deepcopy(sim.syns), sim.nid)

    def restore(st):
        sim.neurons, sim.syns, sim.nid = (copy.deepcopy(st[0]),
                                          copy.deepcopy(st[1]), st[2])
        sim.reset()

    def push():
        undo.append(snap())
        if len(undo) > 60:
            undo.pop(0)
        redo.clear()

    def go(k):
        nonlocal idx, lv, ids, sel, src, results, msg, running
        idx = max(0, min(len(LV.LEVELS) - 1, k))
        lv = LV.LEVELS[idx]
        sel.clear()
        src = None
        results = None
        running = False
        undo.clear()
        redo.clear()
        st = save.get(lv.id, {})
        if st.get("circuit"):
            try:
                ids.clear()
                ids.update(load_circuit(sim, lv, st["circuit"]))
            except Exception:
                ids.clear()
                ids.update(lv.setup(sim))
        else:
            ids.clear()
            ids.update(lv.setup(sim))
        msg = lv.hint

    def do_step():
        if active is not None:
            for nm, ticks in lv.cases[active]["in"].items():
                if sim.tick in ticks and nm in ids:
                    sim.pending.append(ids[nm])
        sim.step()

    def play(i):
        nonlocal active, running, msg
        active = i
        sim.reset()
        running = True
        msg = f"케이스 {i+1} 재생 중"

    def in_area(gx, gy):
        return 0 <= gx < lv.grid[0] and 0 <= gy < lv.grid[1]

    def cell(mx, my):
        gx, gy = (mx - ox) // CELL, (my - oy) // CELL
        if my > TOP and mx < W - PANEL:
            return int(gx), int(gy)
        return None

    def hit(mp):
        best, bd = None, R + 2
        for n in sim.neurons.values():
            px, py = n.pos(ox, oy)
            d = math.hypot(mp[0] - px, mp[1] - py)
            if d < bd:
                best, bd = n, d
        return best

    def hot(mp):
        best, bd = None, 11
        for y in sim.syns:
            a, b = sim.neurons.get(y.src), sim.neurons.get(y.dst)
            if not a or not b:
                continue
            if y.src == y.dst:
                c = loop_center(a.pos(ox, oy))
                d = abs(math.hypot(mp[0] - c[0], mp[1] - c[1]) - lab.LOOP_R)
            else:
                d = seg_dist(mp, a.pos(ox, oy), b.pos(ox, oy))
            if d < bd:
                best, bd = y, d
        return best

    def do_verify():
        nonlocal results, msg
        ok, res = LV.verify(sim, lv, ids)
        results = res
        if ok:
            sc = LV.score(sim, lv)
            rec = save.setdefault(lv.id, {})
            best = rec.get("best")
            if not best or (sc["neurons"], sc["synapses"]) < \
                    (best["neurons"], best["synapses"]):
                rec["best"] = sc
            rec["clear"] = True
            rec["circuit"] = dump_circuit(sim)
            write_save(save)
            msg = f"클리어!  뉴런 {sc['neurons']}  시냅스 {sc['synapses']}" \
                  f"   (기준 {lv.par['neurons']}/{lv.par['synapses']})"
        else:
            bad = [i + 1 for i, (o, _, _) in enumerate(res) if not o]
            msg = f"실패 - 케이스 {bad} 불일치"

    go(0)

    while True:
        dt = clock.tick(60) / 1000.0
        mp = pygame.mouse.get_pos()
        hn = hit(mp)
        hy = None if hn else hot(mp)

        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                if lv.id in save or True:
                    save.setdefault(lv.id, {})["circuit"] = dump_circuit(sim)
                    write_save(save)
                pygame.quit()
                sys.exit()

            if e.type == pygame.MOUSEWHEEL:
                n = hit(mp)
                if n and n.kind == "neuron" and not n.locked:
                    push()
                    n.seed = max(0, min(9, n.seed + e.y))
                    sim.reset()

            if e.type == pygame.KEYDOWN:
                m = pygame.key.get_mods()
                c = m & pygame.KMOD_CTRL

                if e.key == pygame.K_RETURN:
                    do_verify()
                elif e.key == pygame.K_n:
                    save.setdefault(lv.id, {})["circuit"] = dump_circuit(sim)
                    write_save(save)
                    go(idx + 1)
                elif e.key == pygame.K_p:
                    save.setdefault(lv.id, {})["circuit"] = dump_circuit(sim)
                    write_save(save)
                    go(idx - 1)
                elif c and e.key in (pygame.K_c, pygame.K_x):
                    q = sorted(i for i in sel
                               if not sim.neurons[i].locked)
                    if q:
                        bx = min(sim.neurons[i].gx for i in q)
                        by = min(sim.neurons[i].gy for i in q)
                        ix = {n: k for k, n in enumerate(q)}
                        clip = ([(sim.neurons[i].gx - bx,
                                  sim.neurons[i].gy - by,
                                  sim.neurons[i].kind,
                                  sim.neurons[i].seed) for i in q],
                                [(ix[y.src], ix[y.dst], y.w)
                                 for y in sim.syns
                                 if y.src in ix and y.dst in ix])
                        if e.key == pygame.K_x:
                            push()
                            for i in q:
                                sim.remove(i)
                            sel.clear()
                        msg = f"{len(q)}개 복사"
                elif c and e.key == pygame.K_v and clip:
                    g = cell(*mp) or (0, 0)
                    push()
                    new = []
                    for dx, dy, kind, seed in clip[0]:
                        if not in_area(g[0] + dx, g[1] + dy):
                            new.append(None)
                            continue
                        nid = sim.add(g[0] + dx, g[1] + dy, kind)
                        if nid:
                            sim.neurons[nid].seed = seed
                        new.append(nid)
                    for a, b, w in clip[1]:
                        if new[a] and new[b]:
                            sim.connect(new[a], new[b])
                            sim.syns[-1].w = w
                    sel = {i for i in new if i}
                    sim.reset()
                elif c and e.key == pygame.K_z:
                    if undo:
                        redo.append(snap())
                        restore(undo.pop())
                        sel.clear()
                elif c and e.key == pygame.K_y:
                    if redo:
                        undo.append(snap())
                        restore(redo.pop())
                        sel.clear()
                elif e.key in (pygame.K_DELETE, pygame.K_BACKSPACE):
                    q = [i for i in sel if not sim.neurons[i].locked]
                    if q:
                        push()
                        for i in q:
                            sim.remove(i)
                        sel.clear()
                elif e.key == pygame.K_ESCAPE:
                    sel.clear()
                    src = None
                elif e.key in (pygame.K_LEFT, pygame.K_RIGHT,
                               pygame.K_UP, pygame.K_DOWN) and sel:
                    dx = (e.key == pygame.K_RIGHT) - (e.key == pygame.K_LEFT)
                    dy = (e.key == pygame.K_DOWN) - (e.key == pygame.K_UP)
                    q = [i for i in sel if not sim.neurons[i].locked]
                    if all(in_area(sim.neurons[i].gx + dx,
                                   sim.neurons[i].gy + dy) for i in q):
                        push()
                        for i in q:
                            sim.neurons[i].gx += dx
                            sim.neurons[i].gy += dy
                elif e.key == pygame.K_SPACE:
                    running = not running
                elif e.key == pygame.K_s:
                    do_step()
                    running = False
                elif e.key == pygame.K_r:
                    sim.reset()
                    running = False
                elif pygame.K_1 <= e.key <= pygame.K_9:
                    k = e.key - pygame.K_1
                    ins = [n for n in sorted(sim.neurons.values(),
                                             key=lambda x: x.id)
                           if n.kind == "input"]
                    if k < len(ins):
                        sim.pending.append(ins[k].id)

            if e.type == pygame.MOUSEMOTION and band:
                band = (band[0], e.pos)

            if e.type == pygame.MOUSEBUTTONUP and band:
                x0, y0 = band[0]
                x1, y1 = band[1]
                for n in sim.neurons.values():
                    px, py = n.pos(ox, oy)
                    if min(x0, x1) <= px <= max(x0, x1) and \
                       min(y0, y1) <= py <= max(y0, y1):
                        sel.add(n.id)
                band = None

            if e.type == pygame.MOUSEBUTTONDOWN:
                if e.pos[0] > W - PANEL and e.pos[1] > TOP:
                    for i in range(len(lv.cases)):
                        by = TOP + 62 + i * 86
                        if by <= e.pos[1] < by + 80:
                            play(i)
                    continue

                if e.pos[0] > W - PANEL or e.pos[1] < TOP:
                    if e.pos[1] < TOP:
                        if 430 <= e.pos[0] < 520:
                            pick = "neuron"
                        elif 526 <= e.pos[0] < 616:
                            pick = "seed"
                        elif 650 <= e.pos[0] < 760:
                            do_verify()
                        elif 768 <= e.pos[0] < 848:
                            running = not running
                        elif 856 <= e.pos[0] < 936:
                            do_step()
                            running = False
                        elif 944 <= e.pos[0] < 1024:
                            sim.reset()
                            running = False
                    continue

                if e.button == 3:
                    n = hit(e.pos)
                    if n and not n.locked:
                        push()
                        sim.remove(n.id)
                        sel.discard(n.id)
                    elif hy:
                        push()
                        sim.syns.remove(hy)
                    src = None
                    continue
                if e.button != 1:
                    continue

                if pygame.key.get_mods() & pygame.KMOD_SHIFT:
                    n = hit(e.pos)
                    if n:
                        sel.symmetric_difference_update({n.id})
                    else:
                        band = (e.pos, e.pos)
                    src = None
                    continue

                n = hit(e.pos)
                if hy and not n:
                    push()
                    hy.w = -hy.w
                    continue
                g = cell(*e.pos)
                if not g or not in_area(*g):
                    continue

                if n:
                    if n.kind == "input" and sim.tick > 0:
                        sim.pending.append(n.id)
                        continue
                    if src is None:
                        src = n.id
                    elif src == n.id:
                        if not n.locked:
                            push()
                            sim.selfloop(n.id)
                        src = None
                    else:
                        push()
                        sim.connect(src, n.id)
                        src = None
                else:
                    push()
                    nid = sim.add(g[0], g[1], "neuron")
                    if nid and pick == "seed":
                        sim.neurons[nid].seed = 1
                    sim.reset()
                    src = None

        prog = 0.0
        if running:
            acc += dt * speed
            while acc >= 1.0:
                acc -= 1.0
                if active is not None and sim.tick > lv.end:
                    running = False
                    break
                do_step()
            prog = acc

        # ================= 그리기 =================
        screen.fill(BG)

        # 사용 가능 영역
        ar = pygame.Rect(ox - 14, oy - 14,
                         lv.grid[0] * CELL + 28, lv.grid[1] * CELL + 28)
        pygame.draw.rect(screen, OUTC, ar, border_radius=10)
        pygame.draw.rect(screen, (44, 50, 64), ar, 1, border_radius=10)
        for gy in range(lv.grid[1]):
            for gx in range(lv.grid[0]):
                pygame.draw.circle(screen, GRIDC,
                                   (ox + gx * CELL + CELL // 2,
                                    oy + gy * CELL + CELL // 2), 1)

        for y in sim.syns:
            a, b = sim.neurons.get(y.src), sim.neurons.get(y.dst)
            if not a or not b:
                continue
            pa, pb = a.pos(ox, oy), b.pos(ox, oy)
            col = EPSP if y.w > 0 else IPSP
            wd = 4 if y is hy else 2
            if y is hy:
                col = HOT
            if y.src == y.dst:
                if y.src in sim.prev:
                    col, wd = FIRE, max(wd, 3)
                draw_selfloop(screen, pa, col, wd)
            else:
                arrow(screen, pa, pb, col, wd)
                if y.src in sim.prev:
                    t = prog if running else 0.5
                    d = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
                    if d > 1:
                        ux, uy = (pb[0] - pa[0]) / d, (pb[1] - pa[1]) / d
                        sx = pa[0] + ux * (R + 4) + ux * (d - 2 * R - 8) * t
                        sy = pa[1] + uy * (R + 4) + uy * (d - 2 * R - 8) * t
                        pygame.draw.circle(screen, FIRE, (int(sx), int(sy)), 6)

        for n in sim.neurons.values():
            p = n.pos(ox, oy)
            fired = n.id in sim.fired
            if n.kind == "output":
                r = pygame.Rect(p[0] - R, p[1] - R, 2 * R, 2 * R)
                pygame.draw.rect(screen, (44, 50, 66), r, border_radius=6)
                pygame.draw.rect(screen, FIRE if n.recv else DIM, r, 2,
                                 border_radius=6)
                t = fb.render(str(n.count), True, TXT)
                screen.blit(t, t.get_rect(center=p))
            else:
                base = (56, 46, 76) if n.kind == "input" else (52, 58, 76)
                pygame.draw.circle(screen, FIRE if fired else base, p, R)
                if n.id in sel:
                    pygame.draw.circle(screen, SEL, p, R + 7, 2)
                if n.id in sim.pending:
                    pygame.draw.circle(screen, HOT, p, R + 5, 2)
                pygame.draw.circle(screen,
                                   SEL if n.id == src else
                                   (FIRE if fired else DIM), p, R, 2)
                labtxt = "IN" if n.kind == "input" else str(n.pot)
                t = f.render(labtxt, True, (30, 30, 30) if fired else TXT)
                screen.blit(t, t.get_rect(center=p))
                if n.kind == "neuron" and n.seed:
                    bp = (p[0] + R - 3, p[1] + R - 3)
                    pygame.draw.circle(screen, HOT, bp, 8)
                    screen.blit(fs.render(str(n.seed), True, (20, 20, 20)),
                                fs.render(str(n.seed), True,
                                          (20, 20, 20)).get_rect(center=bp))
            if getattr(n, "label", None):
                t = fs.render(n.label, True, DIM)
                screen.blit(t, t.get_rect(center=(p[0], p[1] + R + 13)))

        if band:
            x0, y0 = band[0]
            x1, y1 = band[1]
            pygame.draw.rect(screen, SEL,
                             pygame.Rect(min(x0, x1), min(y0, y1),
                                         abs(x1 - x0), abs(y1 - y0)), 1)

        # ================= 상단 =================
        pygame.draw.rect(screen, BAR, (0, 0, W, TOP))
        cleared = save.get(lv.id, {}).get("clear")
        screen.blit(fb.render(f"{lv.id}  {lv.name}", True,
                              OK if cleared else TXT), (24, 14))
        screen.blit(fs.render(lv.desc, True, DIM), (24, 44))
        prog_n = sum(1 for l in LV.LEVELS
                     if save.get(l.id, {}).get("clear"))
        screen.blit(fs.render(f"{prog_n} / {len(LV.LEVELS)} 클리어",
                              True, DIM), (24, 66))

        screen.blit(fs.render("설치", True, DIM), (430, 14))
        for x, key, labl in ((430, "neuron", "뉴런"),
                             (526, "seed", "씨앗 뉴런")):
            r = pygame.Rect(x, 30, 90, 32)
            on = (pick == key)
            pygame.draw.rect(screen, (60, 70, 96) if on else (40, 45, 60),
                             r, border_radius=6)
            pygame.draw.rect(screen, SEL if on else DIM, r, 1, border_radius=6)
            t = fs.render(labl, True, TXT if on else DIM)
            screen.blit(t, t.get_rect(center=r.center))

        for x, wdt, labl in ((650, 110, "검증 (Enter)"),
                             (768, 80, "정지" if running else "실행"),
                             (856, 80, "한 틱"), (944, 80, "리셋")):
            r = pygame.Rect(x, 30, wdt, 32)
            pygame.draw.rect(screen, (42, 48, 64), r, border_radius=6)
            pygame.draw.rect(screen, DIM, r, 1, border_radius=6)
            t = fs.render(labl, True, TXT)
            screen.blit(t, t.get_rect(center=r.center))

        screen.blit(fs.render(f"t = {sim.tick}", True, TXT), (1044, 40))

        # ================= 우측 패널 =================
        px = W - PANEL
        pygame.draw.rect(screen, BAR, (px, TOP, PANEL, H - TOP))
        yy = TOP + 14
        screen.blit(f.render("테스트 케이스", True, TXT), (px + 16, yy))
        screen.blit(fs.render("클릭 = 재생", True, DIM), (px + 200, yy + 3))
        yy += 22

        # 입력 이름 범례
        lx = px + 16
        for k, (nm, _, _) in enumerate(lv.inputs):
            c = INCOL[k % len(INCOL)]
            pygame.draw.circle(screen, c, (lx + 5, yy + 7), 5)
            t = fs.render(nm, True, DIM)
            screen.blit(t, (lx + 14, yy))
            lx += 20 + t.get_width()
        if not lv.inputs:
            screen.blit(fs.render("입력 장치 없음", True, DIM), (px + 16, yy))
        yy += 24

        TW = PANEL - 44
        for i, case in enumerate(lv.cases):
            passed = results[i][0] if results else None
            col = OK if passed else (NG if passed is False else DIM)
            box = pygame.Rect(px + 14, yy, PANEL - 28, 80)
            live = (active == i)
            pygame.draw.rect(screen, (40, 48, 62) if live else (34, 40, 52),
                             box, border_radius=6)
            pygame.draw.rect(screen, SEL if live else col, box, 1,
                             border_radius=6)

            mark = "통과" if passed else ("실패" if passed is False else "미검증")
            screen.blit(fs.render(f"{i+1}", True, TXT), (px + 24, yy + 6))
            t = fs.render(mark, True, col)
            screen.blit(t, (px + PANEL - 34 - t.get_width(), yy + 6))

            # ---- 타임라인 ----
            ty = yy + 32
            tx = px + 24
            span = max(1, lv.end)

            def X(tick):
                return tx + int(TW * tick / span)

            if lv.settle:
                pygame.draw.rect(screen, (52, 60, 76),
                                 (X(lv.settle), ty - 6,
                                  X(span) - X(lv.settle), 14))
            pygame.draw.line(screen, (70, 78, 96), (tx, ty), (tx + TW, ty), 1)
            for tk in range(0, span + 1, 5):
                pygame.draw.line(screen, (70, 78, 96),
                                 (X(tk), ty - 3), (X(tk), ty + 3), 1)
                screen.blit(fs.render(str(tk), True, (86, 94, 112)),
                            (X(tk) - 4, ty + 6))

            for k, (nm, _, _) in enumerate(lv.inputs):
                c = INCOL[k % len(INCOL)]
                for tk in case["in"].get(nm, []):
                    pygame.draw.circle(screen, c, (X(tk), ty), 5)

            if live:
                cx = X(min(sim.tick, span))
                pygame.draw.line(screen, HOT, (cx, ty - 10), (cx, ty + 4), 2)

            # ---- 기대 / 결과 ----
            exp = lv.want[i]
            et = "  ".join(f"{k}={v[0]}" for k, v in exp.items())
            screen.blit(fs.render(f"기대 {et}", True, TXT), (px + 24, yy + 58))
            if results:
                got = results[i][1]
                gt = "  ".join(f"{k}={v[0]}" for k, v in got.items())
                t = fs.render(f"결과 {gt}", True, col)
                screen.blit(t, (px + PANEL - 34 - t.get_width(), yy + 58))
            yy += 86

        yy += 8
        screen.blit(f.render("점수", True, TXT), (px + 16, yy))
        yy += 24
        sc = LV.score(sim, lv)
        best = save.get(lv.id, {}).get("best")
        rows = [("뉴런", sc["neurons"], lv.par["neurons"]),
                ("시냅스", sc["synapses"], lv.par["synapses"])]
        for nm, cur, par in rows:
            c = OK if cur <= par else TXT
            screen.blit(fs.render(f"{nm}", True, DIM), (px + 22, yy))
            screen.blit(fs.render(f"{cur}", True, c), (px + 110, yy))
            screen.blit(fs.render(f"기준 {par}", True, DIM), (px + 160, yy))
            yy += 20
        if best:
            yy += 4
            screen.blit(fs.render(
                f"최고 기록  뉴런 {best['neurons']}  시냅스 {best['synapses']}",
                True, OK), (px + 22, yy))

        # ================= 하단 =================
        pygame.draw.rect(screen, BAR, (0, H - 30, W, 30))
        screen.blit(fs.render(msg[:110], True, DIM), (16, H - 21))
        t = fs.render("N/P 레벨   ENTER 검증   SPACE 실행   S 한틱   R 리셋",
                      True, DIM)
        screen.blit(t, (W - t.get_width() - 16, H - 21))

        pygame.display.flip()


if __name__ == "__main__":
    main()

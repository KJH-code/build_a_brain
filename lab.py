"""
뉴런 계산 모델 - 시각 편집기 / 시뮬레이터  (pygame)

엔진 규칙 (전부 이것뿐):
    매 틱, 모든 뉴런이 동시에:
        delta   = 들어온 EPSP 수 - 들어온 IPSP 수
        pot    += delta
        pot < 0  이면  0
        pot >= 1 이면  발화, pot -= 1
    모든 시냅스 지연 = 1틱

조작법
    팔레트에서 종류 고르고 빈 칸 클릭   -> 설치
    뉴런 클릭 -> 다른 뉴런 클릭         -> 연결 (클릭 순서 = 방향)
    선 위에 커서                        -> 하이라이트
    선 클릭                             -> EPSP <-> IPSP 토글
    우클릭                              -> 삭제
    INPUT 을 클릭                       -> 스파이크 1발 주입
    SPACE 실행/정지   S 한 틱   R 리셋   E 파이썬 코드로 내보내기
    1 / 2             예제 불러오기
"""

import sys
import math
import pygame

# ---------- 배치 ----------
W, H = 1180, 760
BAR = 46
CELL = 62
R = 20

BG = (18, 20, 26)
GRID = (34, 38, 48)
BARBG = (28, 32, 42)
TXT = (222, 226, 236)
DIM = (120, 128, 145)
EPSP_C = (86, 196, 134)
IPSP_C = (232, 92, 92)
HOT = (255, 214, 92)
SEL = (120, 176, 255)
FIRE = (255, 246, 210)


# =====================================================
class Neuron:
    def __init__(self, nid, gx, gy, kind="neuron"):
        self.id = nid
        self.gx, self.gy = gx, gy
        self.kind = kind          # neuron / input / output / tonic
        self.seed = 0             # 초기 막전위 (씨앗)
        self.label = None         # 레벨 모드용 이름
        self.locked = False       # 고정 장치 (삭제/이동 불가)
        self.pot = 0
        self.count = 0            # output 전용
        self.recv = 0

    def pos(self, ox, oy):
        return (ox + self.gx * CELL + CELL // 2,
                oy + self.gy * CELL + CELL // 2)


class Syn:
    def __init__(self, src, dst, w=1):
        self.src, self.dst, self.w = src, dst, w


# =====================================================
class Sim:
    def __init__(self):
        self.neurons = {}
        self.syns = []
        self.nid = 0
        self.reset()

    def reset(self):
        self.tick = 0
        self.fired = set()
        self.prime = True
        self.prev = set()
        self.pending = []
        for n in self.neurons.values():
            n.pot = n.seed
            n.count = 0
            n.recv = 0
        for n in self.neurons.values():
            if n.kind == "tonic":
                self.fired.add(n.id)
            elif n.kind == "neuron" and n.seed >= 1:
                n.pot -= 1
                self.fired.add(n.id)

    # ---------- 편집 ----------
    def at(self, gx, gy):
        for n in self.neurons.values():
            if n.gx == gx and n.gy == gy:
                return n
        return None

    def add(self, gx, gy, kind):
        if self.at(gx, gy):
            return None
        self.nid += 1
        nid = self.nid
        self.neurons[nid] = Neuron(nid, gx, gy, kind)
        return nid

    def remove(self, nid):
        self.neurons.pop(nid, None)
        self.syns = [s for s in self.syns
                     if s.src != nid and s.dst != nid]

    def connect(self, a, b):
        for s in self.syns:
            if s.src == a and s.dst == b:
                return
        self.syns.append(Syn(a, b, 1))

    def selfloop(self, a):
        self.connect(a, a)

    # ---------- 엔진 ----------
    def step(self):
        delta = {nid: 0 for nid in self.neurons}

        for s in self.syns:
            if s.src in self.fired and s.dst in delta:
                delta[s.dst] += s.w

        for nid in self.pending:
            if nid in delta:
                delta[nid] += 1
        self.pending = []

        now = set()
        for n in self.neurons.values():
            d = delta[n.id]
            if n.kind == "output":
                n.recv = d
                if d > 0:
                    n.count += d
                continue
            if n.kind == "tonic":
                now.add(n.id)
                continue
            if n.kind == "input":
                if d > 0:
                    now.add(n.id)
                continue
            n.pot += d
            if n.pot < 0:
                n.pot = 0
            if n.pot >= 1:
                n.pot -= 1
                now.add(n.id)

        self.prev = self.fired
        self.fired = now
        self.tick += 1

    # ---------- 내보내기 ----------
    def export(self):
        out = ["from playground import Net", "", "net = Net()"]
        name = {}
        cnt = {"neuron": 0, "input": 0, "output": 0, "tonic": 0}
        for nid, n in sorted(self.neurons.items()):
            cnt[n.kind] += 1
            pre = {"neuron": "n", "input": "in", "output": "out",
                   "tonic": "bias"}[n.kind]
            name[nid] = f"{pre}{cnt[n.kind]}"
        for nid, n in sorted(self.neurons.items()):
            if n.kind == "tonic":
                out.append(f'net.tonic("{name[nid]}")')
            else:
                out.append(f'net.n("{name[nid]}")')
                if n.seed:
                    out.append(f'net.pot["{name[nid]}"] = {n.seed}')
        out.append("")
        for s in self.syns:
            if s.src in name and s.dst in name:
                fn = "epsp" if s.w > 0 else "ipsp"
                out.append(f'net.{fn}("{name[s.src]}", "{name[s.dst]}")')
        out.append("")
        out.append("net.run(20)")
        return "\n".join(out)


# =====================================================
def seg_dist(p, a, b):
    px, py = p
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    if L == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


LOOP_R = 16


def loop_center(p):
    return (p[0], p[1] - R - 4)


def draw_selfloop(surf, p, col, wd):
    """뉴런 위쪽에 걸치는 고리. 뉴런 원이 나중에 그려져 겹침을 가린다."""
    c = loop_center(p)
    pygame.draw.circle(surf, col, c, LOOP_R, wd)
    # 뉴런으로 들어가는 화살촉 (오른쪽 아래)
    ang = math.radians(58)
    tx = c[0] + LOOP_R * math.cos(ang)
    ty = c[1] + LOOP_R * math.sin(ang)
    d = ang + math.pi / 2          # 시계방향 접선
    tip = (tx + 7 * math.cos(d), ty + 7 * math.sin(d))
    pygame.draw.polygon(surf, col, [
        tip,
        (tx + 7 * math.cos(d + 2.4), ty + 7 * math.sin(d + 2.4)),
        (tx + 7 * math.cos(d - 2.4), ty + 7 * math.sin(d - 2.4)),
    ])


def arrow(surf, a, b, col, wd, shrink=R + 4):
    ax, ay = a
    bx, by = b
    d = math.hypot(bx - ax, by - ay)
    if d < 1:
        return
    ux, uy = (bx - ax) / d, (by - ay) / d
    ax2, ay2 = ax + ux * shrink, ay + uy * shrink
    bx2, by2 = bx - ux * shrink, by - uy * shrink
    pygame.draw.line(surf, col, (ax2, ay2), (bx2, by2), wd)
    ang = math.atan2(by2 - ay2, bx2 - ax2)
    for s in (2.6, -2.6):
        pygame.draw.line(surf, col, (bx2, by2),
                         (bx2 + 12 * math.cos(ang + s),
                          by2 + 12 * math.sin(ang + s)), wd)


# =====================================================
def main():
    pygame.init()
    screen = pygame.display.set_mode((W, H))
    pygame.display.set_caption("neuron lab")
    clock = pygame.time.Clock()
    f = pygame.font.Font(None, 22)
    fs = pygame.font.Font(None, 18)
    fb = pygame.font.Font(None, 26)

    sim = Sim()
    ox, oy = 20, BAR + 14
    cols = (W - 300 - 40) // CELL
    rows = (H - BAR - 40) // CELL

    palette = ["neuron", "input", "output"]
    plabel = {"neuron": "NEURON", "input": "INPUT",
              "output": "OUTPUT"}
    pick = "neuron"
    src = None
    sel = set()
    band = None            # (시작점, 현재점) 러버밴드
    clip = None
    undo_stack = []
    redo_stack = []

    def snap():
        import copy
        return (copy.deepcopy(sim.neurons), copy.deepcopy(sim.syns), sim.nid)

    def restore(st):
        import copy
        sim.neurons, sim.syns, sim.nid = copy.deepcopy(st[0]), copy.deepcopy(st[1]), st[2]
        sim.reset()

    def push_undo():
        undo_stack.append(snap())
        if len(undo_stack) > 80:
            undo_stack.pop(0)
        redo_stack.clear()
    running = False
    speed = 3.0
    acc = 0.0
    msg = "click empty cell to place / click two neurons to connect"

    def cell(mx, my):
        gx, gy = (mx - ox) // CELL, (my - oy) // CELL
        if 0 <= gx < cols and 0 <= gy < rows and my > BAR:
            return int(gx), int(gy)
        return None

    def hit_neuron(mp):
        best, bd = None, R + 2
        for n in sim.neurons.values():
            px, py = n.pos(ox, oy)
            d = math.hypot(mp[0] - px, mp[1] - py)
            if d < bd:
                best, bd = n, d
        return best

    def hot_syn(mp):
        best, bd = None, 11
        for s in sim.syns:
            a = sim.neurons.get(s.src)
            b = sim.neurons.get(s.dst)
            if not a or not b:
                continue
            if s.src == s.dst:
                c = loop_center(a.pos(ox, oy))
                d = abs(math.hypot(mp[0] - c[0], mp[1] - c[1]) - LOOP_R)
            else:
                d = seg_dist(mp, a.pos(ox, oy), b.pos(ox, oy))
            if d < bd:
                best, bd = s, d
        return best

    def preset(k):
        sim.neurons.clear()
        sim.syns.clear()
        sim.nid = 0
        if k == 1:                       # 길이 4 루프
            ids = [sim.add(2 + i, 2, "neuron") for i in range(4)]
            for i in range(4):
                sim.connect(ids[i], ids[(i + 1) % 4])
            a = sim.add(1, 2, "input")
            sim.connect(a, ids[0])
            o = sim.add(2, 4, "output")
            sim.connect(ids[0], o)
        else:                            # AND 게이트
            a = sim.add(1, 1, "input")
            b = sim.add(1, 3, "input")
            t = sim.add(1, 5, "tonic")
            g = sim.add(4, 3, "neuron")
            o = sim.add(6, 3, "output")
            sim.connect(a, g)
            sim.connect(b, g)
            sim.connect(t, g)
            sim.syns[-1].w = -1
            sim.connect(g, o)
        sim.reset()

    while True:
        dt = clock.tick(60) / 1000.0
        mp = pygame.mouse.get_pos()
        hn = hit_neuron(mp)
        hs = None if hn else hot_syn(mp)

        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()

            if e.type == pygame.KEYDOWN:
                mods = pygame.key.get_mods()
                ctrl = mods & pygame.KMOD_CTRL

                if ctrl and e.key in (pygame.K_c, pygame.K_x):
                    ids = sorted(sel)
                    if ids:
                        base_x = min(sim.neurons[i].gx for i in ids)
                        base_y = min(sim.neurons[i].gy for i in ids)
                        idx = {nid: k for k, nid in enumerate(ids)}
                        clip = (
                            [(sim.neurons[i].gx - base_x,
                              sim.neurons[i].gy - base_y,
                              sim.neurons[i].kind,
                              sim.neurons[i].seed) for i in ids],
                            [(idx[y.src], idx[y.dst], y.w) for y in sim.syns
                             if y.src in idx and y.dst in idx])
                        msg = f"copied {len(ids)}"
                        if e.key == pygame.K_x:
                            push_undo()
                            for i in ids:
                                sim.remove(i)
                            sel.clear()
                            msg = f"cut {len(ids)}"
                    continue

                if ctrl and e.key == pygame.K_v and clip:
                    c = cell(*mp) or (0, 0)
                    push_undo()
                    new = []
                    for dx, dy, kind, seed in clip[0]:
                        nid = sim.add(c[0] + dx, c[1] + dy, kind)
                        if nid:
                            sim.neurons[nid].seed = seed
                        new.append(nid)
                    for a, b, w in clip[1]:
                        if new[a] and new[b]:
                            sim.connect(new[a], new[b])
                            sim.syns[-1].w = w
                    sel = {i for i in new if i}
                    sim.reset()
                    msg = f"pasted {len(sel)}"
                    continue

                if ctrl and e.key == pygame.K_z:
                    if undo_stack:
                        redo_stack.append(snap())
                        restore(undo_stack.pop())
                        sel.clear()
                        msg = "undo"
                    continue

                if ctrl and e.key in (pygame.K_y, pygame.K_r):
                    if redo_stack:
                        undo_stack.append(snap())
                        restore(redo_stack.pop())
                        sel.clear()
                        msg = "redo"
                    continue

                if e.key in (pygame.K_DELETE, pygame.K_BACKSPACE) and sel:
                    push_undo()
                    for i in list(sel):
                        sim.remove(i)
                    sel.clear()
                    msg = "deleted"
                    continue

                if e.key == pygame.K_ESCAPE:
                    sel.clear()
                    src = None
                    continue

                if e.key in (pygame.K_LEFT, pygame.K_RIGHT,
                             pygame.K_UP, pygame.K_DOWN) and sel:
                    dx = (e.key == pygame.K_RIGHT) - (e.key == pygame.K_LEFT)
                    dy = (e.key == pygame.K_DOWN) - (e.key == pygame.K_UP)
                    push_undo()
                    for i in sel:
                        sim.neurons[i].gx += dx
                        sim.neurons[i].gy += dy
                    continue

                if e.key == pygame.K_LEFTBRACKET:
                    speed = max(0.5, speed / 1.4)
                    continue
                if e.key == pygame.K_RIGHTBRACKET:
                    speed = min(30, speed * 1.4)
                    continue

                if e.key == pygame.K_SPACE:
                    running = not running
                elif e.key == pygame.K_s:
                    sim.step()
                    running = False
                elif e.key == pygame.K_r:
                    sim.reset()
                    running = False
                elif e.key == pygame.K_e:
                    print("\n" + "=" * 40)
                    print(sim.export())
                    print("=" * 40 + "\n")
                    msg = "exported to console"
                elif e.key == pygame.K_F1:
                    preset(1)
                elif e.key == pygame.K_F2:
                    preset(2)
                elif pygame.K_1 <= e.key <= pygame.K_9:
                    k = e.key - pygame.K_1
                    ins = [n for n in sorted(sim.neurons.values(),
                                             key=lambda x: x.id)
                           if n.kind == "input"]
                    if k < len(ins):
                        sim.pending.append(ins[k].id)
                        msg = f"input I{k+1} spike queued"
                    else:
                        msg = f"no input I{k+1}"

            if e.type == pygame.MOUSEWHEEL:
                n = hit_neuron(mp)
                if n and n.kind == "neuron":
                    n.seed = max(0, min(9, n.seed + e.y))
                    sim.reset()
                    msg = f"#{n.id} seed = {n.seed}"

            if e.type == pygame.MOUSEMOTION and band:
                band = (band[0], e.pos)

            if e.type == pygame.MOUSEBUTTONUP and band:
                x0, y0 = band[0]
                x1, y1 = band[1]
                lo = (min(x0, x1), min(y0, y1))
                hi = (max(x0, x1), max(y0, y1))
                for n in sim.neurons.values():
                    px, py = n.pos(ox, oy)
                    if lo[0] <= px <= hi[0] and lo[1] <= py <= hi[1]:
                        sel.add(n.id)
                band = None
                msg = f"selected {len(sel)}"

            if e.type == pygame.MOUSEBUTTONDOWN:
                # --- 툴바 ---
                if e.pos[1] < BAR:
                    for i, p in enumerate(palette):
                        if 12 + i * 104 <= e.pos[0] < 12 + i * 104 + 96:
                            pick = p
                            src = None
                    if 460 <= e.pos[0] < 540:
                        running = not running
                    elif 548 <= e.pos[0] < 628:
                        sim.step()
                        running = False
                    elif 636 <= e.pos[0] < 716:
                        sim.reset()
                        running = False
                    continue

                # --- 우클릭 삭제 ---
                if e.button == 3:
                    n = hit_neuron(e.pos)
                    if n:
                        push_undo()
                        sim.remove(n.id)
                        sel.discard(n.id)
                    elif hs:
                        push_undo()
                        sim.syns.remove(hs)
                    src = None
                    continue

                if e.button != 1:
                    continue

                mods = pygame.key.get_mods()
                if mods & pygame.KMOD_SHIFT:
                    n = hit_neuron(e.pos)
                    if n:
                        sel.symmetric_difference_update({n.id})
                        msg = f"selected {len(sel)}"
                    else:
                        band = (e.pos, e.pos)
                    src = None
                    continue

                # --- 시냅스 토글 ---
                n = hit_neuron(e.pos)
                if hs and not n:
                    push_undo()
                    hs.w = -hs.w
                    continue

                c = cell(*e.pos)
                if not c:
                    continue

                if n:
                    if n.kind == "input" and (running or sim.tick > 0):
                        sim.pending.append(n.id)
                        msg = f"input #{n.id} spike queued"
                        continue
                    if src is None:
                        src = n.id
                        msg = f"from #{n.id} -- click target"
                    elif src == n.id:
                        push_undo()
                        sim.selfloop(n.id)
                        src = None
                        msg = f"#{n.id} self-loop (latch)"
                    else:
                        push_undo()
                        sim.connect(src, n.id)
                        msg = f"#{src} -> #{n.id}"
                        src = None
                else:
                    push_undo()
                    sim.add(c[0], c[1], pick)
                    src = None

        # ---------- 진행 ----------
        prog = 0.0
        if running:
            acc += dt * speed
            while acc >= 1.0:
                acc -= 1.0
                sim.step()
            prog = acc

        # ---------- 그리기 ----------
        screen.fill(BG)
        for gy in range(rows + 1):
            for gx in range(cols + 1):
                pygame.draw.circle(screen, GRID,
                                   (ox + gx * CELL, oy + gy * CELL), 1)

        # 시냅스
        for s in sim.syns:
            a = sim.neurons.get(s.src)
            b = sim.neurons.get(s.dst)
            if not a or not b:
                continue
            pa, pb = a.pos(ox, oy), b.pos(ox, oy)
            col = EPSP_C if s.w > 0 else IPSP_C
            wd = 2
            if s is hs:
                col = HOT
                wd = 4
            if s.src == s.dst:
                lc = col
                lw = wd
                if s.src in sim.prev:
                    lc = FIRE
                    lw = max(wd, 3)
                draw_selfloop(screen, pa, lc, lw)
            else:
                arrow(screen, pa, pb, col, wd)

            # 비행 중인 스파이크
            if s.src in sim.prev and s.src != s.dst:
                t = prog if running else 0.5
                d = math.hypot(pb[0] - pa[0], pb[1] - pa[1])
                if d > 1:
                    ux, uy = (pb[0] - pa[0]) / d, (pb[1] - pa[1]) / d
                    sx = pa[0] + ux * (R + 4) + ux * (d - 2 * R - 8) * t
                    sy = pa[1] + uy * (R + 4) + uy * (d - 2 * R - 8) * t
                    pygame.draw.circle(screen, FIRE, (int(sx), int(sy)), 6)
                    pygame.draw.circle(screen, col, (int(sx), int(sy)), 6, 2)

        # 뉴런
        for n in sim.neurons.values():
            p = n.pos(ox, oy)
            hot = n.id in sim.fired
            if n.kind == "output":
                rct = pygame.Rect(p[0] - R, p[1] - R, 2 * R, 2 * R)
                pygame.draw.rect(screen, (46, 52, 68), rct, border_radius=5)
                pygame.draw.rect(screen, FIRE if n.recv else DIM,
                                 rct, 2, border_radius=5)
                t = fb.render(str(n.count), True, TXT)
                screen.blit(t, t.get_rect(center=p))
            else:
                base = {"neuron": (52, 58, 76), "input": (58, 48, 78),
                        "tonic": (70, 60, 40)}[n.kind]
                pygame.draw.circle(screen, FIRE if hot else base, p, R)
                if n.id in sim.pending:
                    pygame.draw.circle(screen, HOT, p, R + 5, 2)
                if n.id in sel:
                    pygame.draw.circle(screen, SEL, p, R + 7, 2)
                edge = SEL if n.id == src else (FIRE if hot else DIM)
                pygame.draw.circle(screen, edge, p, R, 3 if n.id == src else 2)
                if n.kind == "neuron":
                    lab = str(n.pot)
                elif n.kind == "input":
                    ins = [m for m in sorted(sim.neurons.values(),
                                             key=lambda x: x.id)
                           if m.kind == "input"]
                    lab = f"I{ins.index(n)+1}"
                else:
                    lab = "T"
                c = (30, 30, 30) if hot else TXT
                t = f.render(lab, True, c)
                screen.blit(t, t.get_rect(center=p))
                if n.kind == "neuron" and n.seed:
                    bp = (p[0] + R - 3, p[1] + R - 3)
                    pygame.draw.circle(screen, HOT, bp, 8)
                    bt = fs.render(str(n.seed), True, (20, 20, 20))
                    screen.blit(bt, bt.get_rect(center=bp))

        if band:
            x0, y0 = band[0]
            x1, y1 = band[1]
            r = pygame.Rect(min(x0, x1), min(y0, y1),
                            abs(x1 - x0), abs(y1 - y0))
            pygame.draw.rect(screen, SEL, r, 1)

        # ---------- 툴바 ----------
        pygame.draw.rect(screen, BARBG, (0, 0, W, BAR))
        for i, p in enumerate(palette):
            r = pygame.Rect(12 + i * 104, 8, 96, 30)
            on = (p == pick)
            pygame.draw.rect(screen, (60, 70, 96) if on else (40, 45, 60),
                             r, border_radius=5)
            pygame.draw.rect(screen, SEL if on else DIM, r, 1, border_radius=5)
            t = fs.render(plabel[p], True, TXT if on else DIM)
            screen.blit(t, t.get_rect(center=r.center))

        for x, lab in ((460, "RUN" if not running else "PAUSE"),
                       (548, "STEP"), (636, "RESET")):
            r = pygame.Rect(x, 8, 80, 30)
            pygame.draw.rect(screen, (40, 45, 60), r, border_radius=5)
            pygame.draw.rect(screen, DIM, r, 1, border_radius=5)
            t = fs.render(lab, True, TXT)
            screen.blit(t, t.get_rect(center=r.center))

        info = f"t = {sim.tick}     speed {speed:.1f}/s     " \
               f"neurons {len(sim.neurons)}  synapses {len(sim.syns)}"
        screen.blit(f.render(info, True, TXT), (740, 15))

        # ---------- 하단 ----------
        pygame.draw.rect(screen, BARBG, (0, H - 30, W, 30))
        screen.blit(fs.render(msg, True, DIM), (14, H - 22))
        hint = "SPACE run  S step  R reset  E export  1-9 inject  " \
               "WHEEL seed  [ ] speed  SHIFT sel  C/X/V  Z/Y  DEL  ARROWS move"
        t = fs.render(hint, True, DIM)
        screen.blit(t, (W - t.get_width() - 14, H - 22))

        pygame.display.flip()


if __name__ == "__main__":
    main()

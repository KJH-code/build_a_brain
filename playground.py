"""
뉴런 계산 모델 - 실험용 놀이터

핵심 규칙 (이게 전부다):
  매 틱, 모든 뉴런이 동시에:
      delta   = 들어온 EPSP 수 - 들어온 IPSP 수
      막전위 += delta
      막전위 < 0  이면  0 으로 잘림
      막전위 >= 1 이면  발화하고 막전위 -= 1
  모든 시냅스 지연 = 1틱

사용법:
    net = Net()
    net.n("a", "b")            # 뉴런 만들기
    net.epsp("a", "b")         # a -> b 흥분성
    net.ipsp("a", "b")         # a -> b 억제성
    net.tonic("bias")          # 매 틱 무조건 발화
    net.spike("a", 3)          # t=3 에 a 에 스파이크 1발
    net.run(20)                # 실행 + 표 출력
"""


class Net:
    def __init__(self):
        self.names = []
        self.pot = {}
        self.syn = []
        self.tonics = set()
        self.inj = {}
        self.loops = {}
        self.watch = None

    # ---------- 만들기 ----------
    def n(self, *names):
        for nm in names:
            if nm not in self.pot:
                self.names.append(nm)
                self.pot[nm] = 0
        return names[0] if len(names) == 1 else names

    def tonic(self, name):
        self.n(name)
        self.tonics.add(name)
        return name

    def epsp(self, src, dst):
        self.n(src, dst)
        self.syn.append((src, dst, 1))

    def ipsp(self, src, dst):
        self.n(src, dst)
        self.syn.append((src, dst, -1))

    def spike(self, name, *ticks):
        self.n(name)
        for t in ticks:
            self.inj.setdefault(t, []).append(name)

    def loop(self, name, length):
        """길이 length 인 순환 루프. 변수 하나에 해당."""
        ring = [f"{name}{i}" for i in range(length)]
        self.n(*ring)
        for i in range(length):
            self.epsp(ring[i], ring[(i + 1) % length])
        self.loops[name] = ring
        return ring

    def fill(self, name, count):
        """루프에 스파이크 count 개 넣기 = 변수 초기값"""
        ring = self.loops[name]
        for i in range(count):
            self.spike(ring[0], i)

    # ---------- 실행 ----------
    def step(self, incoming):
        delta = {n: 0 for n in self.names}
        for src, dst, w in self.syn:
            if src in incoming:
                delta[dst] += w
        return delta

    def run(self, ticks, show=True, only=None):
        fired = set(self.tonics)
        hist = []
        for t in range(ticks):
            delta = self.step(fired)
            for nm in self.inj.get(t, []):
                delta[nm] += 1

            now = set()
            for nm in self.names:                 # 동시 갱신
                self.pot[nm] += delta[nm]
                if self.pot[nm] < 0:
                    self.pot[nm] = 0
                if self.pot[nm] >= 1:
                    self.pot[nm] -= 1
                    now.add(nm)
            now |= self.tonics
            hist.append((t, dict(self.pot), set(now)))
            fired = now
        if show:
            self.show(hist, only)
        return hist

    # ---------- 보기 ----------
    def value(self, name, pot, fired):
        """루프에 담긴 값 = 순환 중인 스파이크 + 남은 막전위"""
        ring = self.loops[name]
        return len([n for n in ring if n in fired]) + sum(pot[n] for n in ring)

    def show(self, hist, only=None):
        in_loop = {n for r in self.loops.values() for n in r}
        cols = [n for n in self.names
                if n not in self.tonics and n not in in_loop]
        if only:
            cols = [c for c in cols if c in only]
        lp = list(self.loops.keys())

        head = "  t |" + "".join(f"{k:>5}" for k in lp)
        if lp and cols:
            head += " |"
        head += "".join(f"{c:>7}" for c in cols)
        print(head)
        print("-" * len(head))
        for t, pot, f in hist:
            row = f"{t:>3} |"
            for k in lp:
                row += f"{self.value(k, pot, f):>5}"
            if lp and cols:
                row += " |"
            for c in cols:
                row += f"{pot[c]:>6}{'*' if c in f else ' '}"
            print(row)
        print("   (루프는 값, 나머지는 막전위. * = 발화)")


# =========================================================
#  검증된 부품들 - 그대로 갖다 쓰면 된다
# =========================================================

def latch(net, name):
    """한 번 켜지면 계속 발화. IPSP 1발로 끔."""
    net.n(name)
    net.epsp(name, name)
    return name


def refractory(net, name):
    """연속 발화 금지 (자기 억제)"""
    net.ipsp(name, name)


def decjz(net, loop_name, tag="dz", wait=None):
    """
    감소를 시도하고, 실패하면 ZERO 신호를 낸다.
    net.spike(f"{tag}_go", t) 로 발동.
    결과: f"{tag}_zero" 뉴런이 발화하면 그 변수는 0이었다.

    반드시 bias(tonic) 뉴런이 있어야 한다.
    """
    ring = net.loops[loop_name]
    L = len(ring)
    if wait is None:
        wait = L + 3

    go = f"{tag}_go"
    req = f"{tag}_req"
    kill = f"{tag}_kill"
    zero = f"{tag}_zero"
    net.n(go, req, kill, zero)

    net.epsp(go, req)
    latch(net, req)

    net.epsp(req, kill)
    net.epsp(ring[-2], kill)      # 위상 탭: 감소 지점의 2칸 앞
    net.ipsp("bias", kill)        # AND
    refractory(net, kill)

    net.ipsp(kill, ring[0])       # 실제 감소
    net.ipsp(kill, req)           # 요청 소모

    chain = [f"{tag}_d{i}" for i in range(wait)]
    net.n(*chain)
    net.epsp(go, chain[0])
    for i in range(wait - 1):
        net.epsp(chain[i], chain[i + 1])

    net.epsp(chain[-1], zero)     # 타임아웃
    net.epsp(req, zero)           # 아직 요청이 살아있으면 = 0이었다
    net.ipsp("bias", zero)
    return zero


# =========================================================
#  실험장 - 여기서 놀면 된다
# =========================================================

def demo():
    print("\n=== 데모: 변수 x=3 에 DECJZ 두 번 ===\n")
    net = Net()
    net.tonic("bias")
    net.loop("x", 4)
    net.fill("x", 3)
    decjz(net, "x", "a")
    net.spike("a_go", 8)
    net.run(20, only=["a_zero"])


def sandbox():
    """여기에 직접 뉴런 놓고 실험."""
    net = Net()
    net.tonic("bias")

    # --- 예: 뉴런 3개 원형 ---
    net.n("p", "q", "r")
    net.epsp("p", "q")
    net.epsp("q", "r")
    net.epsp("r", "p")
    net.spike("p", 0)

    net.run(10)


# ---------------------------------------------------------
#  풀리지 않은 것들 - 직접 확인해볼 만한 것
# ---------------------------------------------------------
OPEN = """
1. 복사   : 변수 x 를 y 로 복사할 수 있나? (x 를 안 망가뜨리고)
2. 덧셈   : x += y 를 회로로. DECJZ 두 개 조합?
3. 출력   : 값을 어떻게 밖으로? 스파이크 개수를 세는 게 출력인가?
4. 입력   : 외부에서 값을 어떻게 넣나?
5. 종료   : 프로그램이 끝났다는 걸 어떻게 아나?
6. 순서   : 명령 A 다음에 B 를 실행하려면? (DECJZ 끝난 걸 어떻게 감지?)
7. 대역폭 : 배출 1/틱 제약 때문에 못 하는 게 뭐가 있나?
8. 팬인   : 게이트에 입력을 2개 넘게 넣으면 언제 깨지나?
"""

if __name__ == "__main__":
    demo()
    print(OPEN)

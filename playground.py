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
    감소를 시도하고, 결과를 두 갈래로 알린다.
    net.spike(f"{tag}_go", t) 로 발동.
        f"{tag}_zero" 가 발화하면 그 변수는 0이었다 (감소 실패)
        f"{tag}_nz"   가 발화하면 감소에 성공했다
    둘은 go + wait + 1 틱에 배타적으로 발화한다 (루프 위상과 무관).
    -> 완료 신호를 다음 명령의 go 에 이으면 순차 실행이 된다.

    반드시 bias(tonic) 뉴런이 있어야 한다.
    반환: (zero, nz)

    주의: 타임아웃 시 요청 래치를 회수해야 한다. 회수하지 않으면 실패한
    요청이 살아남아, 나중에 값이 늘어난 순간 유령 감소가 일어난다
    (mechanisms.py C4/C7 이 이 회로를 검증한다).
    """
    ring = net.loops[loop_name]
    L = len(ring)
    if wait is None:
        wait = L + 3

    go = f"{tag}_go"
    req = f"{tag}_req"
    kill = f"{tag}_kill"
    zero = f"{tag}_zero"
    nz = f"{tag}_nz"
    net.n(go, req, kill, zero, nz)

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

    net.epsp(chain[-1], nz)       # 타임아웃 시점에
    net.ipsp(req, nz)             # 요청이 죽어있으면 = 감소 성공

    net.ipsp(chain[-1], req)      # 요청 회수 (실패해도 재사용 가능하게)
    return zero, nz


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
아래 8개는 전부 닫혔다.  python3 mechanisms.py  /  MECHANISMS.md

1. 복사   : 된다. 임시 변수 1개로 x 보존 복사            (D1)
2. 덧셈   : 된다. DECJZ + INC 루프. 곱셈까지 확인         (G1, D2)
3. 출력   : 값 V = OUTPUT 도착 스파이크 V발. 읽기=DECJZ 반복 (F1)
4. 입력   : 값 N = 서로 다른 N개 틱에 주입 (INPUT 은 막전위 없음) (E1)
5. 종료   : 마지막 zero 펄스를 HALT 장치로. 종료 틱까지 결정적  (H1)
6. 순서   : nz/zero 를 같은 틱에 내보내면 끝.
            완료 펄스를 다음 명령 go 에 잇는 것이 전부       (C2, G1)
7. 대역폭 : rate 코딩과 스트림 합산 덧셈이 불가능.
            개수는 보존되고 타이밍만 직렬화된다              (A2, B1)
8. 팬인   : 지속 입력이면 OR 은 k=2부터 발산(막전위 +(k-1)/틱).
            AND 는 tonic k-1개로 임의 k까지 누수 없음        (A1, A3)
"""

if __name__ == "__main__":
    demo()
    print(OPEN)

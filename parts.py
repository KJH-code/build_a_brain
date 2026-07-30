"""
reflex - 게임 엔진(lab.Sim) 위의 회로 조립층 + 검증된 부품

왜 Net(playground.py) 이 아니라 Sim(lab.py) 인가:
    레벨(levels.py)과 게임(game.py)은 Sim 을 쓴다. 두 엔진은 씨앗 처리에서
    1틱 차이가 있으므로(mechanisms.py E0), Net 에서 맞은 회로가 게임에서
    틀릴 수 있다. 레벨에 들어갈 부품은 반드시 Sim 위에서 검증한다.

명령 규약 (mechanisms.py G 에서 확정):
    모든 명령 블록은 go 입력 1개와 완료 출력을 갖는다.
    완료 출력은 1틱 펄스이고, 다음 명령의 go 에 연결하면 순차 실행이 된다.
    DECJZ 의 완료 출력은 nz / zero 두 개이며, 둘은 항상 같은 틱에 배타적으로
    발화한다 (루프 위상과 무관). 이것이 분기의 근거다.
    -> 명령마다 지연이 달라도 된다. 균일 클럭이 필요 없다.
"""

from lab import Sim


class Build:
    """이름으로 회로를 조립한다. 격자 위치는 자동 배치(헤드리스 실험용)."""

    def __init__(self, cols=30):
        self.sim = Sim()
        self.id = {}
        self.cols = cols
        self._slot = 0

    # ---------- 만들기 ----------
    def add(self, name, kind="neuron", seed=0, at=None):
        if name in self.id:
            raise ValueError(f"이름 중복: {name}")
        if at is None:
            gx, gy = self._slot % self.cols, self._slot // self.cols
            self._slot += 1
        else:
            gx, gy = at
        nid = self.sim.add(gx, gy, kind)
        if nid is None:
            raise ValueError(f"격자 충돌: {name} at {(gx, gy)}")
        self.sim.neurons[nid].seed = seed
        self.sim.neurons[nid].label = name
        self.id[name] = nid
        return name

    def link(self, a, b, w):
        """a -> b. Sim.connect 은 중복을 조용히 무시하므로 여기서 잡는다."""
        sa, sb = self.id[a], self.id[b]
        for y in self.sim.syns:
            if y.src == sa and y.dst == sb:
                raise ValueError(
                    f"시냅스 중복: {a} -> {b}. "
                    f"Sim 은 평행 시냅스를 허용하지 않는다 (가중치 +-2 불가)")
        self.sim.connect(sa, sb)
        self.sim.syns[-1].w = w

    def epsp(self, a, b):
        self.link(a, b, 1)

    def ipsp(self, a, b):
        self.link(a, b, -1)

    # ---------- 보기 ----------
    def pot(self, name):
        return self.sim.neurons[self.id[name]].pot

    def fired(self, name):
        return self.id[name] in self.sim.fired

    def count(self, name):
        return self.sim.neurons[self.id[name]].count

    def value(self, ring):
        """루프에 담긴 값 = 순환 중인 스파이크 + 남은 막전위"""
        return (sum(1 for n in ring if self.fired(n))
                + sum(self.pot(n) for n in ring))

    def size(self):
        return len(self.sim.neurons), len(self.sim.syns)

    # ---------- 실행 ----------
    def run(self, ticks, inject=None, watch=(), reset=True):
        """
        inject: {틱: [이름, ...]}  해당 틱에 스파이크 1발씩 주입
        watch:  [이름, ...]       발화 기록을 남길 뉴런
        반환: [{"t": t, "fired": {이름...}, "value": {...}}]  watch 대상만
        """
        if reset:
            self.sim.reset()
        inject = inject or {}
        hist = []
        for t in range(ticks):
            for nm in inject.get(t, []):
                self.sim.pending.append(self.id[nm])
            self.sim.step()
            if watch:
                hist.append((t, {nm for nm in watch if self.fired(nm)}))
        return hist

    def when(self, hist, name):
        """watch 기록에서 name 이 발화한 틱 목록"""
        return [t for t, f in hist if name in f]


# =====================================================
#  검증된 부품  (mechanisms.py 가 전부 실행으로 확인한다)
# =====================================================

def mk_tonic(b, name="bias"):
    """상시 발화. 씨앗 1 + 자기루프. t=0 부터 매 틱 발화."""
    b.add(name, seed=1)
    b.epsp(name, name)
    return name


def mk_latch(b, name):
    """한 번 켜지면 계속 발화. 같은 틱에 IPSP 1발이 들어오면 꺼진다."""
    b.add(name)
    b.epsp(name, name)
    return name


def mk_delay(b, tag, k, src):
    """src 발화 후 k틱 뒤에 발화하는 뉴런을 만들어 이름을 반환 (k >= 1)"""
    prev = src
    for i in range(k):
        nm = f"{tag}.d{i}"
        b.add(nm)
        b.epsp(prev, nm)
        prev = nm
    return prev


def mk_loop(b, name, L):
    """길이 L 순환 루프 = 변수 하나. 값 = 순환 중인 스파이크 개수."""
    if L < 2:
        raise ValueError("루프 길이는 2 이상 (위상 탭이 2칸 앞을 쓴다)")
    ring = [f"{name}{i}" for i in range(L)]
    for nm in ring:
        b.add(nm)
    for i in range(L):
        b.epsp(ring[i], ring[(i + 1) % L])
    return ring


def mk_inc(b, tag, ring):
    """
    INC: go 가 발화하면 루프에 스파이크 1발을 넣는다.
    스파이크는 go+1 틱에 ring[0] 에 도착하고, done 은 go+2 틱에 발화한다.
    반환: (go, done)
    """
    go = b.add(f"{tag}.go")
    b.epsp(go, ring[0])
    done = mk_delay(b, tag, 2, go)
    return go, done


def mk_decjz(b, tag, ring, bias, wait=None):
    """
    DECJZ: 값을 1 줄이려 시도하고, 결과를 두 갈래로 알린다.
        nz   = 감소 성공 (값이 0이 아니었다)
        zero = 감소 실패 (값이 0이었다)
    nz 와 zero 는 go + wait + 1 틱에 배타적으로 발화한다. 위상과 무관.

    구조:
        go -> req(래치).  req + 위상탭(ring[-2]) 의 AND = kill.
        kill 이 ring[0] 을 억제(= 감소)하고 req 를 소거한다.
        go 와 동시에 wait 길이 지연 사슬이 출발한다. 사슬 끝에서
        req 가 아직 살아있으면 zero, 죽었으면 nz.
        사슬 끝은 req 도 회수한다 -> 실패해도 요청이 남지 않아 재사용 가능.

    반환: (go, nz, zero)
    """
    L = len(ring)
    if wait is None:
        wait = L + 3

    go = b.add(f"{tag}.go")
    req = mk_latch(b, f"{tag}.req")
    kill = b.add(f"{tag}.kill")
    zero = b.add(f"{tag}.zero")
    nz = b.add(f"{tag}.nz")

    b.epsp(go, req)

    b.epsp(req, kill)
    b.epsp(ring[-2], kill)        # 위상 탭: 감소 지점의 2칸 앞
    b.ipsp(bias, kill)            # AND (역치를 2로)
    b.ipsp(kill, kill)            # 불응기: 이중 감소 방지

    b.ipsp(kill, ring[0])         # 실제 감소
    b.ipsp(kill, req)             # 요청 소모

    end = mk_delay(b, f"{tag}.w", wait, go)

    b.epsp(end, zero)             # 타임아웃
    b.epsp(req, zero)             # 요청이 아직 살아있으면 = 0이었다
    b.ipsp(bias, zero)            # AND

    b.epsp(end, nz)               # 타임아웃
    b.ipsp(req, nz)               # 요청이 죽어있으면 = 감소 성공

    b.ipsp(end, req)              # 요청 회수 (재사용 가능하게)
    return go, nz, zero


def wire(b, src, dst):
    """완료 출력 -> 다음 명령의 go. 순차 실행은 이것뿐이다."""
    b.epsp(src, dst)


def run_until(b, halt, max_ticks, inject=None):
    """halt(OUTPUT 장치)에 스파이크가 들어올 때까지 돌린다. 종료 틱 또는 None."""
    b.sim.reset()
    inject = inject or {}
    for t in range(max_ticks):
        for nm in inject.get(t, []):
            b.sim.pending.append(b.id[nm])
        b.sim.step()
        if b.count(halt) > 0:
            return t
    return None

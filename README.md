# reflex

스파이킹 뉴런으로 계산하는 모델과, 그것을 다루는 퍼즐 게임.

매 틱, 모든 뉴런이 동시에:

```
delta   = 들어온 EPSP 수 - 들어온 IPSP 수
막전위 += delta
막전위 < 0  이면  0 으로 자름
막전위 >= 1 이면  발화하고 막전위 -= 1

모든 시냅스 지연 = 1틱 균일
```

이 규칙만으로 tonic/래치/불응기/AND/OR/NOT, 그리고 루프를 변수로 쓰는
DECJZ까지 구성되며, INC + DECJZ = 민스키 레지스터 머신이므로 튜링 완전하다.
(시뮬레이션으로 검증됨 — 자세한 내용은 [CONTEXT.md](CONTEXT.md) 4장)

## 설치 / 실행

```sh
pip install -r requirements.txt

python3 game.py        # 레벨 모드 (메인 게임)
python3 lab.py         # 자유 편집기 (샌드박스)
python3 levels.py      # 레벨 자체 검증 (현재 8/8 통과)
python3 mechanisms.py  # 메커니즘 확정 실험 (현재 25/25 통과)
python3 playground.py  # 헤드리스 데모

bash tools/check_all.sh   # 전체 검증 (파이썬 + 스펙 + C# 엔진)
```

## 유니티 포팅

`unity/Assets/Reflex/Core/` 에 C# 엔진이 있고, **파이썬과 틱 단위로 일치하는 것이
검증돼 있다** (골든 벡터 42개 / 1637틱, 레벨 채점 8/8, 프레임 독립성).
`Core` 는 UnityEngine 을 참조하지 않으므로 유니티 없이도 테스트된다:

```sh
dotnet run --project tools/GoldenTest
```

파이썬이 정답지이고 유니티는 클라이언트다. 레벨 저작은 파이썬에 남긴다 —
자세한 구조·결정성 규칙·남은 작업은 [unity/README.md](unity/README.md).

## 파일

| 파일 | 역할 |
|---|---|
| `lab.py` | 엔진(`Neuron`/`Syn`/`Sim`) + 자유 편집기 UI |
| `parts.py` | 게임 엔진(`Sim`) 위의 조립층 + 검증된 부품 (변수/INC/DECJZ) |
| `playground.py` | 헤드리스 API(`Net`) + 부품 라이브러리 (탐색용) |
| `levels.py` | 레벨 정의 + 검증기 (참조 해답으로 기대 출력 자동 생성) |
| `game.py` | 레벨 모드 UI |
| `mechanisms.py` | 메커니즘 확정 실험 스위트 (회귀 테스트) |
| `tools/export_spec.py` | 파이썬 → JSON (레벨 정의 + 골든 벡터) |
| `tools/GoldenTest/` | C# 엔진이 파이썬과 일치하는지 검증하는 콘솔 하네스 |
| `unity/Assets/Reflex/Core/` | C# 엔진·회로·레벨·채점기 (UnityEngine 의존 없음) |
| `CONTEXT.md` | 설계 기록 — 확정된 모델, 폐기된 설계, 검증된 사실, 다음 할 일 |
| `MECHANISMS.md` | 확정된 규약 — 명령/입력/출력/종료, 대역폭·팬인 정량화 |

작업을 이어받는 경우 **`CONTEXT.md`를 먼저 읽을 것.** 특히 4장(검증된 사실)은
전부 실제 실행으로 확인된 내용이므로 직관으로 뒤집지 말아야 한다.

순차 실행·입출력·종료 규약은 [MECHANISMS.md](MECHANISMS.md)에서 확정됐다.
덧셈·복사·곱셈이 실제 프로그램으로 도는 것까지 확인된 상태다.

## 고칠 때

- 레벨을 추가하면 `python3 levels.py`로 자체 검증을 반드시 돌린다
- 참조 해답과 위상이 다른 변형 해답으로도 통과하는지 확인한다 (지연 민감성 회귀 방지)
- 엔진(`lab.py`)이나 부품(`parts.py`)을 고치면 `python3 mechanisms.py`를 다시 돌린다

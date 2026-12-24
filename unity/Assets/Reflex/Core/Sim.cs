using System.Collections.Generic;

namespace Reflex.Core
{
    /// <summary>
    /// 뉴런 계산 모델의 엔진. 규칙은 이것뿐이다:
    ///
    ///     매 틱, 모든 뉴런이 동시에:
    ///         delta   = 들어온 EPSP 수 - 들어온 IPSP 수
    ///         막전위 += delta
    ///         막전위 &lt; 0  이면 0 으로 자름
    ///         막전위 &gt;= 1 이면 발화하고 막전위 -= 1
    ///     모든 시냅스 지연 = 1틱, 갱신은 더블 버퍼링
    ///
    /// 결정성이 이 프로젝트의 최우선 기준이다 (CONTEXT.md 2장). 그래서:
    ///   * 전부 int 다. 부동소수는 어디에도 쓰지 않는다.
    ///   * 프레임/시간에 의존하지 않는다. Step() 은 호출된 횟수만큼만 진행한다.
    ///   * 순회는 항상 슬롯 배열 순서다. 딕셔너리 순회에 의존하는 곳이 없다.
    ///   * UnityEngine 을 참조하지 않는다 (asmdef 의 noEngineReferences 로 강제).
    ///
    /// 파이썬 원본(lab.Sim)과 틱 단위로 일치하는지는 골든 벡터로 검증한다.
    /// tools/export_spec.py -> unity/Tests/Fixtures/golden.json
    /// </summary>
    public sealed class Sim
    {
        readonly int[] _id;
        readonly Kind[] _kind;
        readonly int[] _seed;
        readonly Dictionary<int, int> _slot;

        // 시냅스는 슬롯 번호로 미리 변환해 둔다 (매 틱 딕셔너리 조회 없음)
        readonly int[] _synSrc;
        readonly int[] _synDst;
        readonly int[] _synW;

        readonly int[] _pot;
        readonly int[] _count;
        readonly int[] _recv;
        readonly int[] _delta;
        bool[] _fired;
        bool[] _prev;
        readonly List<int> _pending = new List<int>();

        public int Tick { get; private set; }
        public int Count { get { return _id.Length; } }

        public Sim(Circuit c)
        {
            int n = c.Neurons.Count;
            _id = new int[n];
            _kind = new Kind[n];
            _seed = new int[n];
            _pot = new int[n];
            _count = new int[n];
            _recv = new int[n];
            _delta = new int[n];
            _fired = new bool[n];
            _prev = new bool[n];
            _slot = new Dictionary<int, int>(n);

            for (int i = 0; i < n; i++)
            {
                NeuronDef d = c.Neurons[i];
                _id[i] = d.Id;
                _kind[i] = d.Kind;
                _seed[i] = d.Seed;
                _slot[d.Id] = i;
            }

            // 양쪽 끝이 살아있는 시냅스만 남긴다 (파이썬의 dst in delta 가드)
            List<int> src = new List<int>(c.Synapses.Count);
            List<int> dst = new List<int>(c.Synapses.Count);
            List<int> w = new List<int>(c.Synapses.Count);
            for (int i = 0; i < c.Synapses.Count; i++)
            {
                SynapseDef s = c.Synapses[i];
                int a, b;
                if (!_slot.TryGetValue(s.Src, out a)) continue;
                if (!_slot.TryGetValue(s.Dst, out b)) continue;
                src.Add(a);
                dst.Add(b);
                w.Add(s.W);
            }
            _synSrc = src.ToArray();
            _synDst = dst.ToArray();
            _synW = w.ToArray();

            Reset();
        }

        public int SlotOf(int id)
        {
            int s;
            return _slot.TryGetValue(id, out s) ? s : -1;
        }

        public int IdAt(int slot) { return _id[slot]; }
        public Kind KindAt(int slot) { return _kind[slot]; }
        public int Pot(int slot) { return _pot[slot]; }
        public int OutCount(int slot) { return _count[slot]; }
        public int Recv(int slot) { return _recv[slot]; }
        public bool Fired(int slot) { return _fired[slot]; }
        public bool FiredPrev(int slot) { return _prev[slot]; }
        public bool PendingAt(int slot) { return _pending.Contains(slot); }

        /// <summary>다음 Step 에서 이 뉴런에 스파이크 1발을 넣는다.</summary>
        public void Inject(int slot)
        {
            if (slot >= 0 && slot < _id.Length) _pending.Add(slot);
        }

        public void InjectById(int id)
        {
            Inject(SlotOf(id));
        }

        public void Reset()
        {
            Tick = 0;
            _pending.Clear();
            for (int i = 0; i < _id.Length; i++)
            {
                _pot[i] = _seed[i];
                _count[i] = 0;
                _recv[i] = 0;
                _fired[i] = false;
                _prev[i] = false;
            }
            // 씨앗은 첫 스텝 '전에' 이미 발화한 것으로 둔다.
            // 이 1틱이 파이썬 Net 과 Sim 이 갈리는 지점이다 (mechanisms.py E0).
            for (int i = 0; i < _id.Length; i++)
            {
                if (_kind[i] == Kind.Tonic)
                {
                    _fired[i] = true;
                }
                else if (_kind[i] == Kind.Neuron && _seed[i] >= 1)
                {
                    _pot[i] -= 1;
                    _fired[i] = true;
                }
            }
        }

        public void Step()
        {
            int n = _id.Length;
            for (int i = 0; i < n; i++) _delta[i] = 0;

            for (int s = 0; s < _synSrc.Length; s++)
                if (_fired[_synSrc[s]]) _delta[_synDst[s]] += _synW[s];

            for (int p = 0; p < _pending.Count; p++) _delta[_pending[p]] += 1;
            _pending.Clear();

            bool[] now = _prev;              // 버퍼 재사용 (더블 버퍼링)
            for (int i = 0; i < n; i++) now[i] = false;

            for (int i = 0; i < n; i++)
            {
                int d = _delta[i];
                switch (_kind[i])
                {
                    case Kind.Output:
                        // 누적기. 뉴런의 배출 1/틱 제약을 받지 않는다.
                        _recv[i] = d;
                        if (d > 0) _count[i] += d;
                        break;

                    case Kind.Tonic:
                        now[i] = true;
                        break;

                    case Kind.Input:
                        // 막전위가 없다. 같은 틱에 몇 발이 와도 1발만 낸다.
                        if (d > 0) now[i] = true;
                        break;

                    default:
                        _pot[i] += d;
                        if (_pot[i] < 0) _pot[i] = 0;
                        if (_pot[i] >= 1)
                        {
                            _pot[i] -= 1;
                            now[i] = true;
                        }
                        break;
                }
            }

            _prev = _fired;
            _fired = now;
            Tick++;
        }

        /// <summary>루프에 담긴 값 = 순환 중인 스파이크 + 남은 막전위.</summary>
        public int LoopValue(IList<int> slots)
        {
            int v = 0;
            for (int i = 0; i < slots.Count; i++)
            {
                if (_fired[slots[i]]) v++;
                v += _pot[slots[i]];
            }
            return v;
        }
    }
}

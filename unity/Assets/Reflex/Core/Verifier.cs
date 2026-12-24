using System.Collections.Generic;

namespace Reflex.Core
{
    public struct CaseOut
    {
        public int Count;
        public int First;       // -1 = 도착 안 함
    }

    public sealed class CaseResult
    {
        public bool Ok;
        public readonly Dictionary<string, CaseOut> Got =
            new Dictionary<string, CaseOut>();
    }

    public sealed class VerifyResult
    {
        public bool Ok;
        public readonly List<CaseResult> Cases = new List<CaseResult>();
        public int Neurons;
        public int Synapses;
    }

    /// <summary>
    /// 플레이어 회로 채점. 파이썬 levels.run_case / levels.verify 와 같아야 한다.
    ///
    /// 채점 규칙:
    ///   * 출력은 settle 틱부터 센다. 안 그러면 경로 길이가 1홉만 달라도
    ///     개수가 바뀌어, 참조 해답과 위상이 완전히 같아야만 통과한다
    ///     (실제로 레벨 1-3 이 이 때문에 풀 수 없었다).
    ///   * earliest 는 '이보다 빨리 도착하면 실패' 조건이다 (전도 지연 레벨).
    /// </summary>
    public static class Verifier
    {
        /// <summary>라벨이 붙은 고정 장치를 이름으로 찾는다.</summary>
        public static Dictionary<string, int> DeviceIds(Circuit c)
        {
            Dictionary<string, int> map = new Dictionary<string, int>();
            for (int i = 0; i < c.Neurons.Count; i++)
            {
                NeuronDef n = c.Neurons[i];
                if (!string.IsNullOrEmpty(n.Label)) map[n.Label] = n.Id;
            }
            return map;
        }

        public static CaseResult RunCase(Sim sim, Dictionary<string, int> ids,
                                        LevelDef lv, LevelCase c)
        {
            sim.Reset();

            Dictionary<string, int> cnt = new Dictionary<string, int>();
            Dictionary<string, int> first = new Dictionary<string, int>();

            for (int t = 0; t <= lv.End; t++)
            {
                foreach (KeyValuePair<string, List<int>> kv in c.Inputs)
                {
                    int id;
                    if (!ids.TryGetValue(kv.Key, out id)) continue;
                    List<int> ticks = kv.Value;
                    for (int k = 0; k < ticks.Count; k++)
                        if (ticks[k] == t) sim.InjectById(id);
                }

                sim.Step();

                for (int o = 0; o < lv.Outputs.Count; o++)
                {
                    string nm = lv.Outputs[o].Name;
                    int id;
                    if (!ids.TryGetValue(nm, out id)) continue;
                    int slot = sim.SlotOf(id);
                    if (slot < 0 || sim.KindAt(slot) != Kind.Output) continue;
                    int recv = sim.Recv(slot);
                    if (recv <= 0) continue;
                    if (!first.ContainsKey(nm)) first[nm] = t;
                    if (t >= lv.Settle)
                    {
                        int prev;
                        if (!cnt.TryGetValue(nm, out prev)) prev = 0;
                        cnt[nm] = prev + recv;
                    }
                }
            }

            CaseResult res = new CaseResult();
            for (int o = 0; o < lv.Outputs.Count; o++)
            {
                string nm = lv.Outputs[o].Name;
                int gc, gf;
                res.Got[nm] = new CaseOut
                {
                    Count = cnt.TryGetValue(nm, out gc) ? gc : 0,
                    First = first.TryGetValue(nm, out gf) ? gf : -1,
                };
            }
            return res;
        }

        public static VerifyResult Verify(Circuit circuit, LevelDef lv)
        {
            Dictionary<string, int> ids = DeviceIds(circuit);
            Sim sim = new Sim(circuit);

            VerifyResult vr = new VerifyResult();
            vr.Ok = true;
            circuit.Score(out vr.Neurons, out vr.Synapses);

            for (int i = 0; i < lv.Cases.Count; i++)
            {
                LevelCase c = lv.Cases[i];
                CaseResult res = RunCase(sim, ids, lv, c);
                res.Ok = true;

                foreach (KeyValuePair<string, Expect> kv in c.Want)
                {
                    CaseOut got;
                    if (!res.Got.TryGetValue(kv.Key, out got))
                        got = new CaseOut { Count = 0, First = -1 };

                    if (got.Count != kv.Value.Count) res.Ok = false;

                    int lo;
                    if (lv.Earliest.TryGetValue(kv.Key, out lo)
                        && got.First >= 0 && got.First < lo)
                        res.Ok = false;
                }

                vr.Cases.Add(res);
                if (!res.Ok) vr.Ok = false;
            }
            return vr;
        }
    }
}

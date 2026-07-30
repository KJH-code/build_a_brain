using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using Reflex.Core;

namespace Reflex.GoldenTest
{
    /// <summary>
    /// C# 엔진이 파이썬 엔진(lab.Sim)과 틱 단위로 일치하는지 검증한다.
    ///
    ///     dotnet run --project tools/GoldenTest
    ///
    /// 골든 벡터는 tools/export_spec.py 가 만든다. 엔진을 고치면 둘 다 다시 돌릴 것.
    /// 이 프로젝트는 결정성이 최우선 기준이므로(CONTEXT.md 2장), 이 테스트가
    /// 통과하지 않는 상태로 유니티 작업을 진행하면 안 된다.
    ///
    /// JSON 파싱은 여기(테스트 하네스)에만 있다. Core 는 의존성이 없어야 한다.
    /// </summary>
    internal static class Program
    {
        static int _fail;
        static int _checked;

        static int Main(string[] args)
        {
            string root = FindRoot();
            if (root == null)
            {
                Console.Error.WriteLine("저장소 루트를 찾지 못했다");
                return 2;
            }

            string goldenPath = Path.Combine(root, "unity", "Tests",
                                             "Fixtures", "golden.json");
            string levelsPath = Path.Combine(root, "unity", "Assets", "Reflex",
                                             "Resources", "levels.json");

            if (!File.Exists(goldenPath) || !File.Exists(levelsPath))
            {
                Console.Error.WriteLine(
                    "스펙 파일이 없다. python3 tools/export_spec.py 를 먼저 돌릴 것");
                return 2;
            }

            Console.WriteLine("== 엔진 골든 벡터 ==");
            RunGolden(goldenPath);

            Console.WriteLine();
            Console.WriteLine("== 레벨 채점기 (참조 해답이 자기 레벨을 통과하는가) ==");
            RunLevels(levelsPath);

            Console.WriteLine();
            Console.WriteLine("== 프레임 독립성 (배치 크기가 결과를 바꾸지 않는가) ==");
            RunFrameIndependence(goldenPath);

            Console.WriteLine();
            Console.WriteLine(new string('-', 62));
            if (_fail > 0)
            {
                Console.WriteLine($"실패 {_fail}건 / 검사 {_checked}건");
                return 1;
            }
            Console.WriteLine($"전부 일치. 검사 {_checked}건");
            return 0;
        }

        static string FindRoot()
        {
            DirectoryInfo d = new DirectoryInfo(Directory.GetCurrentDirectory());
            while (d != null)
            {
                if (File.Exists(Path.Combine(d.FullName, "mechanisms.py")))
                    return d.FullName;
                d = d.Parent;
            }
            return null;
        }

        // ---------- 회로 복원 ----------
        static Circuit ReadCircuit(JsonElement e)
        {
            Circuit c = new Circuit();
            foreach (JsonElement n in e.GetProperty("neurons").EnumerateArray())
            {
                NeuronDef d = new NeuronDef
                {
                    Id = n.GetProperty("id").GetInt32(),
                    Gx = n.GetProperty("gx").GetInt32(),
                    Gy = n.GetProperty("gy").GetInt32(),
                    Kind = ParseKind(n.GetProperty("kind").GetString()),
                    Seed = n.GetProperty("seed").GetInt32(),
                };
                if (n.TryGetProperty("label", out JsonElement lb))
                    d.Label = lb.GetString();
                if (n.TryGetProperty("locked", out JsonElement lk))
                    d.Locked = lk.GetBoolean();
                c.Neurons.Add(d);
                if (d.Id > c.NextId) c.NextId = d.Id;
            }
            foreach (JsonElement s in e.GetProperty("synapses").EnumerateArray())
            {
                c.Synapses.Add(new SynapseDef(
                    s.GetProperty("src").GetInt32(),
                    s.GetProperty("dst").GetInt32(),
                    s.GetProperty("w").GetInt32()));
            }
            return c;
        }

        static Kind ParseKind(string s)
        {
            switch (s)
            {
                case "input": return Kind.Input;
                case "output": return Kind.Output;
                case "tonic": return Kind.Tonic;
                case "neuron": return Kind.Neuron;
                default: throw new Exception("알 수 없는 kind: " + s);
            }
        }

        // ---------- 1. 엔진 궤적 ----------
        static void RunGolden(string path)
        {
            JsonDocument doc = JsonDocument.Parse(File.ReadAllText(path));
            int okCount = 0;
            int totalTicks = 0;

            foreach (JsonElement v in doc.RootElement
                     .GetProperty("vectors").EnumerateArray())
            {
                string name = v.GetProperty("name").GetString();
                Circuit c = ReadCircuit(v);
                Sim sim = new Sim(c);

                // 틱 -> 주입할 뉴런 id 목록
                Dictionary<int, List<int>> inject =
                    new Dictionary<int, List<int>>();
                foreach (JsonProperty p in v.GetProperty("inject")
                         .EnumerateObject())
                {
                    List<int> lst = new List<int>();
                    foreach (JsonElement x in p.Value.EnumerateArray())
                        lst.Add(x.GetInt32());
                    inject[int.Parse(p.Name)] = lst;
                }

                int ticks = v.GetProperty("ticks").GetInt32();
                JsonElement firedExp = v.GetProperty("fired");

                string diff = null;
                int t = 0;
                foreach (JsonElement want in firedExp.EnumerateArray())
                {
                    List<int> inj;
                    if (inject.TryGetValue(t, out inj))
                        for (int i = 0; i < inj.Count; i++) sim.InjectById(inj[i]);

                    sim.Step();
                    totalTicks++;

                    List<int> got = new List<int>();
                    for (int s = 0; s < sim.Count; s++)
                        if (sim.Fired(s)) got.Add(sim.IdAt(s));
                    got.Sort();

                    List<int> exp = new List<int>();
                    foreach (JsonElement x in want.EnumerateArray())
                        exp.Add(x.GetInt32());

                    if (!SameList(got, exp))
                    {
                        diff = $"t={t} 발화 불일치  기대[{string.Join(",", exp)}] "
                             + $"실제[{string.Join(",", got)}]";
                        break;
                    }
                    t++;
                }

                // 최종 막전위 / 출력 카운트
                if (diff == null)
                {
                    JsonElement fin = v.GetProperty("final");
                    foreach (JsonProperty p in fin.GetProperty("pot")
                             .EnumerateObject())
                    {
                        int slot = sim.SlotOf(int.Parse(p.Name));
                        int want = p.Value.GetInt32();
                        if (slot < 0 || sim.Pot(slot) != want)
                        {
                            diff = $"최종 막전위 불일치 id={p.Name} "
                                 + $"기대 {want} 실제 "
                                 + (slot < 0 ? "없음" : sim.Pot(slot).ToString());
                            break;
                        }
                    }
                }
                if (diff == null)
                {
                    JsonElement fin = v.GetProperty("final");
                    foreach (JsonProperty p in fin.GetProperty("count")
                             .EnumerateObject())
                    {
                        int slot = sim.SlotOf(int.Parse(p.Name));
                        int want = p.Value.GetInt32();
                        if (slot < 0 || sim.OutCount(slot) != want)
                        {
                            diff = $"출력 카운트 불일치 id={p.Name} "
                                 + $"기대 {want} 실제 "
                                 + (slot < 0 ? "없음"
                                    : sim.OutCount(slot).ToString());
                            break;
                        }
                    }
                }

                _checked++;
                if (diff == null)
                {
                    okCount++;
                }
                else
                {
                    _fail++;
                    Console.WriteLine($"  실패  {name}: {diff}");
                }
            }
            Console.WriteLine($"  벡터 {okCount}개 일치 (검증 틱 {totalTicks}개)");
        }

        // ---------- 3. 프레임 독립성 ----------
        /// <summary>
        /// 같은 회로를 한 틱씩 / 여러 틱씩 몰아서 돌려도 최종 상태가 같아야 한다.
        /// 유니티에서 프레임률에 따라 Step 호출이 뭉치는 것을 흉내낸다.
        /// SimClock 이 '언제'만 정하고 '무엇'은 건드리지 않는다는 것의 검증.
        /// </summary>
        static void RunFrameIndependence(string path)
        {
            JsonDocument doc = JsonDocument.Parse(File.ReadAllText(path));
            int[] batches = { 1, 3, 7, 60, 1000 };
            int cases = 0;

            foreach (JsonElement v in doc.RootElement
                     .GetProperty("vectors").EnumerateArray())
            {
                string name = v.GetProperty("name").GetString();
                if (!name.StartsWith("prog/")) continue;   // 가장 긴 회로들만

                Dictionary<int, List<int>> inject =
                    new Dictionary<int, List<int>>();
                foreach (JsonProperty p in v.GetProperty("inject")
                         .EnumerateObject())
                {
                    List<int> lst = new List<int>();
                    foreach (JsonElement x in p.Value.EnumerateArray())
                        lst.Add(x.GetInt32());
                    inject[int.Parse(p.Name)] = lst;
                }
                int ticks = v.GetProperty("ticks").GetInt32();

                string baseline = null;
                foreach (int batch in batches)
                {
                    Sim sim = new Sim(ReadCircuit(v));
                    SimClock clock = new SimClock();
                    clock.Running = true;

                    int t = 0;
                    while (t < ticks)
                    {
                        int n = batch < ticks - t ? batch : ticks - t;
                        for (int k = 0; k < n; k++)
                        {
                            List<int> inj;
                            if (inject.TryGetValue(t, out inj))
                                for (int i = 0; i < inj.Count; i++)
                                    sim.InjectById(inj[i]);
                            sim.Step();
                            t++;
                        }
                        // 그리기용 보간값을 만져도 시뮬레이션은 영향받지 않아야 한다
                        clock.Advance(0.016f);
                    }

                    string digest = Digest(sim);
                    if (baseline == null)
                    {
                        baseline = digest;
                    }
                    else if (digest != baseline)
                    {
                        _fail++;
                        Console.WriteLine(
                            $"  실패  {name}: 배치 {batch} 에서 상태가 갈렸다");
                    }
                    _checked++;
                }
                cases++;
            }
            Console.WriteLine($"  프로그램 {cases}개 x 배치 {batches.Length}종 "
                            + $"-> 최종 상태 동일");
        }

        static string Digest(Sim sim)
        {
            System.Text.StringBuilder sb = new System.Text.StringBuilder();
            sb.Append(sim.Tick).Append('|');
            for (int s = 0; s < sim.Count; s++)
            {
                sb.Append(sim.Pot(s)).Append(',');
                sb.Append(sim.OutCount(s)).Append(',');
                sb.Append(sim.Fired(s) ? '1' : '0').Append(';');
            }
            return sb.ToString();
        }

        // ---------- 2. 레벨 채점기 ----------
        static void RunLevels(string path)
        {
            JsonDocument doc = JsonDocument.Parse(File.ReadAllText(path));
            foreach (JsonElement e in doc.RootElement
                     .GetProperty("levels").EnumerateArray())
            {
                LevelDef lv = ReadLevel(e);
                Circuit refc = lv.Reference;
                VerifyResult vr = Verifier.Verify(refc, lv);

                _checked++;
                bool scoreOk = vr.Neurons == lv.ParNeurons
                            && vr.Synapses == lv.ParSynapses;
                if (vr.Ok && scoreOk)
                {
                    Console.WriteLine(
                        $"  통과  {lv.Id,-5} {lv.Name,-14} "
                        + $"뉴런 {vr.Neurons} 시냅스 {vr.Synapses}");
                }
                else
                {
                    _fail++;
                    string why = vr.Ok
                        ? $"점수 불일치 (기대 {lv.ParNeurons}/{lv.ParSynapses}, "
                          + $"실제 {vr.Neurons}/{vr.Synapses})"
                        : "케이스 불일치: " + BadCases(vr);
                    Console.WriteLine($"  실패  {lv.Id,-5} {lv.Name,-14} {why}");
                }
            }
        }

        static string BadCases(VerifyResult vr)
        {
            List<string> bad = new List<string>();
            for (int i = 0; i < vr.Cases.Count; i++)
                if (!vr.Cases[i].Ok) bad.Add((i + 1).ToString());
            return string.Join(",", bad);
        }

        static LevelDef ReadLevel(JsonElement e)
        {
            LevelDef lv = new LevelDef
            {
                Id = e.GetProperty("id").GetString(),
                Name = e.GetProperty("name").GetString(),
                Desc = e.GetProperty("desc").GetString(),
                Hint = e.GetProperty("hint").GetString(),
                Cols = e.GetProperty("grid").GetProperty("cols").GetInt32(),
                Rows = e.GetProperty("grid").GetProperty("rows").GetInt32(),
                Settle = e.GetProperty("settle").GetInt32(),
                End = e.GetProperty("end").GetInt32(),
                ParNeurons = e.GetProperty("par").GetProperty("neurons").GetInt32(),
                ParSynapses = e.GetProperty("par").GetProperty("synapses").GetInt32(),
                Reference = ReadCircuit(e.GetProperty("ref")),
            };

            foreach (JsonElement d in e.GetProperty("inputs").EnumerateArray())
                lv.Inputs.Add(new DeviceDef
                {
                    Name = d.GetProperty("name").GetString(),
                    Gx = d.GetProperty("gx").GetInt32(),
                    Gy = d.GetProperty("gy").GetInt32(),
                });
            foreach (JsonElement d in e.GetProperty("outputs").EnumerateArray())
                lv.Outputs.Add(new DeviceDef
                {
                    Name = d.GetProperty("name").GetString(),
                    Gx = d.GetProperty("gx").GetInt32(),
                    Gy = d.GetProperty("gy").GetInt32(),
                });
            foreach (JsonProperty p in e.GetProperty("earliest").EnumerateObject())
                lv.Earliest[p.Name] = p.Value.GetInt32();

            foreach (JsonElement c in e.GetProperty("cases").EnumerateArray())
            {
                LevelCase lc = new LevelCase();
                foreach (JsonProperty p in c.GetProperty("inputs").EnumerateObject())
                {
                    List<int> ticks = new List<int>();
                    foreach (JsonElement x in p.Value.EnumerateArray())
                        ticks.Add(x.GetInt32());
                    lc.Inputs[p.Name] = ticks;
                }
                foreach (JsonProperty p in c.GetProperty("want").EnumerateObject())
                {
                    JsonElement w = p.Value;
                    int first = -1;
                    JsonElement fe = w.GetProperty("first");
                    if (fe.ValueKind == JsonValueKind.Number) first = fe.GetInt32();
                    lc.Want[p.Name] = new Expect
                    {
                        Count = w.GetProperty("count").GetInt32(),
                        First = first,
                    };
                }
                lv.Cases.Add(lc);
            }
            return lv;
        }

        static bool SameList(List<int> a, List<int> b)
        {
            if (a.Count != b.Count) return false;
            for (int i = 0; i < a.Count; i++) if (a[i] != b[i]) return false;
            return true;
        }
    }
}

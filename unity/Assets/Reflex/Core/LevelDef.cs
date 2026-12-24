using System.Collections.Generic;

namespace Reflex.Core
{
    public sealed class DeviceDef
    {
        public string Name;
        public int Gx;
        public int Gy;
    }

    /// <summary>한 케이스의 기대 출력. 파이썬 want 의 (count, first) 쌍.</summary>
    public sealed class Expect
    {
        public int Count;
        public int First = -1;      // -1 = 도착하지 않음
    }

    public sealed class LevelCase
    {
        /// <summary>입력 장치 이름 -> 스파이크를 주입할 틱 목록</summary>
        public readonly Dictionary<string, List<int>> Inputs =
            new Dictionary<string, List<int>>();

        /// <summary>출력 장치 이름 -> 기대 출력</summary>
        public readonly Dictionary<string, Expect> Want =
            new Dictionary<string, Expect>();
    }

    /// <summary>
    /// 레벨 정의. 파이썬 levels.py 가 참조 해답을 실행해서 만든 것을
    /// tools/export_spec.py 가 levels.json 으로 내보낸다.
    ///
    /// 기대 출력(Want)을 손으로 적지 않는다는 것이 이 설계의 핵심이다.
    /// 참조 해답이 코드로 있고, 그것을 실행한 결과가 정답이 된다.
    /// </summary>
    public sealed class LevelDef
    {
        public string Id;
        public string Name;
        public string Desc;
        public string Hint;
        public int Cols;
        public int Rows;

        /// <summary>이 틱부터 출력을 센다 (초기 지연 무시). 필수 개념.</summary>
        public int Settle;

        /// <summary>관찰 종료 틱</summary>
        public int End;

        public readonly List<DeviceDef> Inputs = new List<DeviceDef>();
        public readonly List<DeviceDef> Outputs = new List<DeviceDef>();

        /// <summary>출력 이름 -> 최소 도착 틱 (이보다 빠르면 실패)</summary>
        public readonly Dictionary<string, int> Earliest =
            new Dictionary<string, int>();

        public readonly List<LevelCase> Cases = new List<LevelCase>();

        public int ParNeurons;
        public int ParSynapses;

        /// <summary>참조 해답 회로 (힌트/기준 기록 확인용, 플레이어에겐 숨긴다)</summary>
        public Circuit Reference;

        /// <summary>고정 장치만 놓인 빈 판을 만든다 (levels.Level.setup 과 동일).</summary>
        public Circuit NewBoard()
        {
            Circuit c = new Circuit();
            for (int i = 0; i < Inputs.Count; i++)
            {
                DeviceDef d = Inputs[i];
                int id = c.Add(d.Gx, d.Gy, Kind.Input);
                NeuronDef n = c.Find(id);
                n.Label = d.Name;
                n.Locked = true;
            }
            for (int i = 0; i < Outputs.Count; i++)
            {
                DeviceDef d = Outputs[i];
                int id = c.Add(d.Gx, d.Gy, Kind.Output);
                NeuronDef n = c.Find(id);
                n.Label = d.Name;
                n.Locked = true;
            }
            return c;
        }

        public bool InArea(int gx, int gy)
        {
            return gx >= 0 && gx < Cols && gy >= 0 && gy < Rows;
        }
    }
}

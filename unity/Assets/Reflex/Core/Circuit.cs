using System.Collections.Generic;

namespace Reflex.Core
{
    public enum Kind
    {
        Neuron = 0,
        Input = 1,
        Output = 2,
        Tonic = 3,
    }

    /// <summary>격자에 놓인 뉴런 하나. 편집 대상이므로 클래스다.</summary>
    public sealed class NeuronDef
    {
        public int Id;
        public int Gx;
        public int Gy;
        public Kind Kind;
        public int Seed;        // 초기 막전위 (외부에서 들어오는 유일한 것)
        public string Label;    // 레벨 장치 이름
        public bool Locked;     // 고정 장치 (삭제/이동 불가)

        public NeuronDef Clone()
        {
            return new NeuronDef
            {
                Id = Id, Gx = Gx, Gy = Gy, Kind = Kind,
                Seed = Seed, Label = Label, Locked = Locked,
            };
        }
    }

    public struct SynapseDef
    {
        public int Src;
        public int Dst;
        public int W;           // +1 = EPSP, -1 = IPSP

        public SynapseDef(int src, int dst, int w)
        {
            Src = src;
            Dst = dst;
            W = w;
        }
    }

    /// <summary>
    /// 편집 가능한 회로. 파이썬 lab.Sim 의 편집부와 규칙이 같아야 한다.
    ///   - 한 칸에 뉴런 하나
    ///   - 같은 방향의 시냅스는 중복 불가 (가중치 +-2 를 만들 수 없다)
    /// 시뮬레이션은 <see cref="Sim"/> 이 이 회로의 스냅샷으로 돌린다.
    /// </summary>
    public sealed class Circuit
    {
        public readonly List<NeuronDef> Neurons = new List<NeuronDef>();
        public readonly List<SynapseDef> Synapses = new List<SynapseDef>();
        public int NextId;

        public NeuronDef Find(int id)
        {
            for (int i = 0; i < Neurons.Count; i++)
                if (Neurons[i].Id == id) return Neurons[i];
            return null;
        }

        public NeuronDef At(int gx, int gy)
        {
            for (int i = 0; i < Neurons.Count; i++)
                if (Neurons[i].Gx == gx && Neurons[i].Gy == gy)
                    return Neurons[i];
            return null;
        }

        /// <summary>설치. 칸이 차 있으면 -1.</summary>
        public int Add(int gx, int gy, Kind kind, int seed = 0)
        {
            if (At(gx, gy) != null) return -1;
            NextId++;
            Neurons.Add(new NeuronDef
            {
                Id = NextId, Gx = gx, Gy = gy, Kind = kind, Seed = seed,
            });
            return NextId;
        }

        public void Remove(int id)
        {
            Neurons.RemoveAll(n => n.Id == id);
            Synapses.RemoveAll(s => s.Src == id || s.Dst == id);
        }

        public bool HasSynapse(int src, int dst)
        {
            for (int i = 0; i < Synapses.Count; i++)
                if (Synapses[i].Src == src && Synapses[i].Dst == dst)
                    return true;
            return false;
        }

        /// <summary>연결. 이미 같은 방향이 있으면 false (파이썬과 동일).</summary>
        public bool Connect(int src, int dst, int w = 1)
        {
            if (HasSynapse(src, dst)) return false;
            Synapses.Add(new SynapseDef(src, dst, w));
            return true;
        }

        public bool SelfLoop(int id)
        {
            return Connect(id, id);
        }

        public bool ToggleWeight(int index)
        {
            if (index < 0 || index >= Synapses.Count) return false;
            SynapseDef s = Synapses[index];
            s.W = -s.W;
            Synapses[index] = s;
            return true;
        }

        public Circuit Clone()
        {
            Circuit c = new Circuit();
            c.NextId = NextId;
            for (int i = 0; i < Neurons.Count; i++)
                c.Neurons.Add(Neurons[i].Clone());
            c.Synapses.AddRange(Synapses);
            return c;
        }

        /// <summary>점수: 고정 장치는 세지 않는다 (levels.score 와 동일).</summary>
        public void Score(out int neurons, out int synapses)
        {
            int fixedCount = 0;
            for (int i = 0; i < Neurons.Count; i++)
                if (Neurons[i].Locked) fixedCount++;
            neurons = Neurons.Count - fixedCount;
            synapses = Synapses.Count;
        }
    }
}

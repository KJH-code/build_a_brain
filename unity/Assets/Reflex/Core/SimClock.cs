namespace Reflex.Core
{
    /// <summary>
    /// 실시간(프레임)과 틱을 분리하는 장치.
    ///
    /// 유니티에서 이 모델이 망가지는 경로는 사실상 하나다:
    /// 시뮬레이션을 Update() 의 deltaTime 에 직접 묶는 것. 그러면 프레임률에 따라
    /// 실행 결과가 달라지고, 같은 회로가 기계마다 다르게 채점된다.
    ///
    /// 그래서 규칙을 하나로 못박는다:
    ///
    ///     float 은 '언제 Step 할지'만 결정한다. '무엇이 일어나는지'는 절대 건드리지 않는다.
    ///
    /// Advance() 는 이번 프레임에 돌려야 할 틱 수만 돌려준다. Sim.Step() 은 그 횟수만큼
    /// 호출되며, 호출 간격이나 배치 크기는 결과에 영향을 주지 않는다
    /// (tools/GoldenTest 의 '프레임 독립성' 검사가 이것을 확인한다).
    ///
    /// Progress 는 시냅스 위를 나는 스파이크를 보간해 그리는 용도다.
    /// 이 값을 시뮬레이션 쪽으로 되먹이면 안 된다.
    /// </summary>
    public sealed class SimClock
    {
        public float TicksPerSecond = 3f;
        public bool Running;

        float _acc;

        /// <summary>0..1. 다음 틱까지 얼마나 왔는가 (그리기 전용).</summary>
        public float Progress { get { return Running ? _acc : 0.5f; } }

        /// <summary>이번 프레임에 Sim.Step() 을 몇 번 호출해야 하는가.</summary>
        public int Advance(float deltaTime)
        {
            if (!Running) return 0;
            _acc += deltaTime * TicksPerSecond;
            int n = 0;
            while (_acc >= 1f)
            {
                _acc -= 1f;
                n++;
            }
            return n;
        }

        public void Reset()
        {
            _acc = 0f;
        }
    }
}

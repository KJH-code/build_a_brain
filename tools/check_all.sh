#!/usr/bin/env bash
# 전체 검증. 커밋 전에 이걸 돌린다.
#
#   bash tools/check_all.sh
#
# 순서가 중요하다: 파이썬이 정답지이므로 먼저 통과해야 하고,
# 스펙을 다시 뽑아서 커밋된 것과 같은지 확인한 뒤, C# 이 그것을 재현하는지 본다.

set -u
cd "$(dirname "$0")/.."

# 헤드리스 환경에서 pygame 이 디스플레이를 찾지 않게 한다
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-dummy}"
export SDL_AUDIODRIVER="${SDL_AUDIODRIVER:-dummy}"

fail=0
step() {
    echo
    echo "=== $1 ==="
    shift
    if ! "$@"; then
        echo "  -> 실패"
        fail=1
    fi
}

step "레벨 자체 검증 (levels.py)" python3 levels.py
step "메커니즘 회귀 테스트 (mechanisms.py)" python3 mechanisms.py
step "스펙 내보내기 (export_spec.py)" python3 tools/export_spec.py

echo
echo "=== 커밋된 스펙이 최신인가 ==="
SPEC="unity/Assets/Reflex/Resources/levels.json unity/Tests/Fixtures/golden.json"
for f in $SPEC; do
    if ! git ls-files --error-unmatch -- "$f" >/dev/null 2>&1; then
        echo "  $f: 아직 커밋되지 않음 (신규)"
    elif git diff --quiet -- "$f" 2>/dev/null; then
        echo "  $f: 최신"
    else
        echo "  -> $f 가 낡았다. 다시 뽑힌 내용을 커밋할 것:"
        git diff --stat -- "$f"
        fail=1
    fi
done

if command -v dotnet >/dev/null 2>&1; then
    step "C# 엔진 골든 벡터 (GoldenTest)" dotnet run -v quiet \
        --project tools/GoldenTest
else
    echo
    echo "=== C# 엔진 골든 벡터 ==="
    echo "  건너뜀 (dotnet 없음). 유니티를 만지기 전에 반드시 돌릴 것"
fi

echo
if [ "$fail" -ne 0 ]; then
    echo "실패 있음"
    exit 1
fi
echo "전부 통과"

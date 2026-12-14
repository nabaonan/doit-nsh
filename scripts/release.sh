#!/usr/bin/env bash
# doit 发版脚本
#
# 做四件事：校验工作区 → 递增 nsh.json 的版本与 build → 提交并打 tag → 推到远端。
# tag 推上去后，.github/workflows/release.yml 会自动为 macOS / Windows / Linux 三端构建并发布。
#
# 用法：
#   scripts/release.sh                       # patch：1.0.0 → 1.0.1，build +1
#   scripts/release.sh --bump minor          # 1.0.0 → 1.1.0
#   scripts/release.sh --version 2.0.0       # 显式指定版本
#   scripts/release.sh --version 2.0.0 --build 9
#   scripts/release.sh --dry-run             # 只打印将要做的事，不改文件/不打 tag/不 push
#   scripts/release.sh --no-push             # 本地提交打 tag，但不推远端（先自己看一眼）
#   scripts/release.sh --skip-checks         # 跳过发版前的 check / test

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

NSH_JSON="$ROOT/nsh.json"
BUMP="patch"
VERSION=""
BUILD=""
DRY_RUN=0
NO_PUSH=0
SKIP_CHECKS=0
BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo main)"

usage() {
  sed -n '2,16p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --bump)
      BUMP="${2:?--bump 需要 patch|minor|major}"
      [[ "$BUMP" == patch || "$BUMP" == minor || "$BUMP" == major ]] || { echo "无效的 --bump: $BUMP" >&2; exit 1; }
      shift 2
      ;;
    --version)
      VERSION="${2:?--version 需要 X.Y.Z}"
      shift 2
      ;;
    --build)
      BUILD="${2:?--build 需要整数}"
      shift 2
      ;;
    --dry-run)   DRY_RUN=1;   shift ;;
    --no-push)   NO_PUSH=1;   shift ;;
    --skip-checks) SKIP_CHECKS=1; shift ;;
    -h|--help)   usage; exit 0 ;;
    *) echo "未知参数: $1" >&2; usage >&2; exit 1 ;;
  esac
done

# 从 nsh.json 读取当前版本与 build（用 python3，避免 jq 依赖；兼容 macOS 自带 bash 3.2）
read_meta() {
  python3 - "$NSH_JSON" "$1" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    d = json.load(f)
print(d.get(sys.argv[2], ""))
PY
}
CUR_VERSION="$(read_meta version)"
CUR_VERSION="${CUR_VERSION:-0.0.0}"
CUR_BUILD="$(read_meta build)"
CUR_BUILD="${CUR_BUILD:-0}"

# 计算新版本
if [[ -z "$VERSION" ]]; then
  IFS='.' read -r MAJOR MINOR PATCH <<< "$CUR_VERSION"
  MAJOR="${MAJOR:-0}"; MINOR="${MINOR:-0}"; PATCH="${PATCH:-0}"
  case "$BUMP" in
    patch) PATCH=$((PATCH + 1)) ;;
    minor) MINOR=$((MINOR + 1)); PATCH=0 ;;
    major) MAJOR=$((MAJOR + 1)); MINOR=0; PATCH=0 ;;
  esac
  VERSION="${MAJOR}.${MINOR}.${PATCH}"
fi
if [[ -z "$BUILD" ]]; then
  BUILD=$((CUR_BUILD + 1))
fi

TAG="v${VERSION}"

# 校验版本格式
if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "版本格式应为 X.Y.Z，收到: $VERSION" >&2; exit 1
fi
if ! [[ "$BUILD" =~ ^[0-9]+$ ]]; then
  echo "build 应为整数，收到: $BUILD" >&2; exit 1
fi

echo "doit 发版：${CUR_VERSION} (build ${CUR_BUILD}) → ${VERSION} (build ${BUILD})  tag=${TAG}"

if [[ $DRY_RUN -eq 1 ]]; then
  echo "[dry-run] 将执行："
  echo "  1. 写入 $NSH_JSON: version=$VERSION, build=$BUILD"
  [[ $SKIP_CHECKS -eq 1 ]] || echo "  2. nsh check + nsh test"
  echo "  3. git commit -m \"chore: release $TAG\""
  echo "  4. git tag -a $TAG"
  [[ $NO_PUSH -eq 1 ]] || echo "  5. git push origin $BRANCH && git push origin $TAG"
  echo "[dry-run] 未做任何改动。"
  exit 0
fi

# 校验工作区干净、tag 不重复
if [[ -n "$(git status --porcelain)" ]]; then
  echo "工作区有未提交改动，请先提交或暂存：" >&2
  git status --short >&2
  exit 1
fi
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
  echo "tag $TAG 已存在，换一个版本号。" >&2
  exit 1
fi

# 写回 nsh.json（python3 保持 JSON 合法与 2 空格缩进）
python3 - "$NSH_JSON" "$VERSION" "$BUILD" <<'PY'
import json, sys
path, version, build = sys.argv[1], sys.argv[2], int(sys.argv[3])
with open(path, encoding="utf-8") as f:
    d = json.load(f)
d["version"] = version
d["build"] = build
with open(path, "w", encoding="utf-8") as f:
    json.dump(d, f, ensure_ascii=False, indent=2)
    f.write("\n")
PY

# 发版前把关：类型检查 + 全量测试
if [[ $SKIP_CHECKS -eq 0 ]]; then
  echo "→ nsh check"
  (cd "$ROOT" && CARGO_TARGET_DIR="$ROOT/.rust-target" nsh check "$ROOT/App.tsx")
  echo "→ nsh test"
  (cd "$ROOT" && CARGO_TARGET_DIR="$ROOT/.rust-target" nsh test)
fi

echo "→ 提交并打 tag $TAG"
git add "$NSH_JSON"
git commit -m "chore: release $TAG (build $BUILD)"
git tag -a "$TAG" -m "$TAG"

if [[ $NO_PUSH -eq 1 ]]; then
  echo "完成（未推送）。手动推送以触发云端构建："
  echo "  git push origin $BRANCH && git push origin $TAG"
else
  echo "→ 推送 ${BRANCH} 与 ${TAG}，触发云端构建"
  git push origin "$BRANCH"
  git push origin "$TAG"
fi

echo "✓ 已发版 ${TAG}。三桌面端构建进度见 GitHub Actions。"

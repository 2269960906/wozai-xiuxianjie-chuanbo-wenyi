#!/usr/bin/env bash
# 一键把当前提交里的游戏目录同步到 gh-pages 分支（GitHub Pages 线上试玩）
# 用法：bash tools/sync-gh-pages.sh   （或双击 tools/sync-gh-pages.bat）
set -euo pipefail

PREFIX="wozai-xiuxianjie-chuanbo-wenyi"
BRANCH="gh-pages"

cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain --untracked-files=no -- "$PREFIX")" ]; then
  echo "[!] $PREFIX 下有已修改但未提交的文件，请先提交后重试："
  git status --short --untracked-files=no -- "$PREFIX"
  exit 1
fi

untracked="$(git status --porcelain --untracked-files=normal -- "$PREFIX" | sed -n 's/^?? //p')"
if [ -n "$untracked" ]; then
  echo "[i] 以下未跟踪文件不会被同步（要发布请先 git add 并 commit）："
  echo "$untracked" | sed 's/^/    /'
fi

GIT=(git)
if [ -z "${http_proxy:-}" ] && [ -z "${https_proxy:-}" ]; then
  PROXY="${GH_PAGES_PROXY:-http://127.0.0.1:7897}"
  if curl -fsS -m 3 -o /dev/null -x "$PROXY" https://github.com >/dev/null 2>&1; then
    GIT=(git -c "http.proxy=$PROXY" -c "https.proxy=$PROXY")
  fi
fi

REMOTE_URL="$(git remote get-url origin)"
OWNER_REPO="$(echo "$REMOTE_URL" | sed -E 's#^(https://github.com/|git@github.com:)##; s#\.git$##')"
OWNER="${OWNER_REPO%%/*}"
REPO="${OWNER_REPO##*/}"
PAGES_URL="https://${OWNER}.github.io/${REPO}/"

echo "[1/3] 生成 $PREFIX 的子树提交…"
SPLIT="$(git subtree split -q --prefix="$PREFIX" HEAD)"

echo "[2/3] 检查远程 $BRANCH…"
REMOTE_HEAD="$("${GIT[@]}" ls-remote origin "refs/heads/$BRANCH" 2>/dev/null | awk '{print $1}')"
if [ "$REMOTE_HEAD" = "$SPLIT" ]; then
  git branch -f "$BRANCH" "$SPLIT" >/dev/null 2>&1 || true
  echo "[=] 线上 $BRANCH 已是最新，无需推送。"
  echo "    $PAGES_URL"
  exit 0
fi

echo "[3/3] 推送 $BRANCH 到 origin…"
"${GIT[@]}" push origin "$SPLIT:refs/heads/$BRANCH"
git branch -f "$BRANCH" "$SPLIT" >/dev/null 2>&1 || true
echo "[OK] $BRANCH 已更新，GitHub Pages 通常 1 分钟内自动重新发布："
echo "    $PAGES_URL"

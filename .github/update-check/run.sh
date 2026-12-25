#!/usr/bin/env bash
# 更新チェックを1回動かす。順番：記録を読む → 確認 → データを更新 → お知らせ → 記録を残す → 公開サイトに出たか確かめる
# 途中で失敗したら記録を残さずに終わるので、次の日に同じ所からやり直す。
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
HOME_DIR="$(mktemp -d)"; BRANCH=update-check; FILES=(hokkaido-stations.json index.html carshare.html sw.js)
git config user.name 'github-actions[bot]'; git config user.email '41898282+github-actions[bot]@users.noreply.github.com'

if git fetch -q --depth 1 origin "$BRANCH"; then
  for f in state.json last-data.json; do git show "FETCH_HEAD:$f" > "$HOME_DIR/$f" 2>/dev/null || rm -f "$HOME_DIR/$f"; done
fi
[ -s "$HOME_DIR/state.json" ] || { echo '前回までの記録がありません（update-check ブランチ）'; exit 1; }

python3 .github/update-check/check.py --cloud . --home "$HOME_DIR" ${DRY:+--no-apply} ${CHECK_ARGS:-}
cat "$HOME_DIR/README.md" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
if [ -n "${DRY:-}" ]; then
  if grep -q 'を確認できませんでした' "$HOME_DIR/README.md"; then echo '読めないページがありました'; exit 1; fi
  echo '試すだけなので、ここで終わります'; exit 0
fi

git add -- "${FILES[@]}"
if ! git diff --cached --quiet; then
  git commit -q -F "$HOME_DIR/commit.txt"
  git push -q origin HEAD:main || { git fetch -q origin main; git rebase -q FETCH_HEAD; git push -q origin HEAD:main; }
fi

if [ -s "$HOME_DIR/issue-title.txt" ]; then
  gh issue create --title "$(cat "$HOME_DIR/issue-title.txt")" --body-file "$HOME_DIR/issue.md" --assignee "$OWNER"
fi

# 記録は別の枝に、いつも1つだけ置く（アプリの履歴を太らせない）
export GIT_INDEX_FILE="$HOME_DIR/index"
for f in state.json last-data.json README.md; do git update-index --add --cacheinfo "100644,$(git hash-object -w "$HOME_DIR/$f"),$f"; done
git push -q --force origin "$(git commit-tree "$(git write-tree)" -m '更新チェックの記録'):refs/heads/$BRANCH"
unset GIT_INDEX_FILE

published() { for f in "${FILES[@]}"; do curl -fsS --max-time 40 "$PUBLIC_URL/$f?t=$(date +%s)" | cmp -s - "$f" || return 1; done; }
published && { echo '公開サイトは最新です'; exit 0; }
gh api -X POST "repos/$GITHUB_REPOSITORY/pages/builds" >/dev/null
for _ in $(seq "${TRIES:-40}"); do sleep "${WAIT:-15}"; if published; then echo '公開サイトに反映されました'; exit 0; fi; done
echo '公開サイトに反映されたことを確かめられませんでした'; exit 1

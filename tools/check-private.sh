#!/usr/bin/env bash
# Fails when a tracked file holds something private to the operator. The patterns are kept in
# tools/private-patterns.txt, one extended regular expression per line, which git ignores.
# With --history it searches every commit on every ref instead of the working tree, since a detail
# committed and later removed is still public in the history; it names each commit and file.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
patterns="tools/private-patterns.txt"
history=0
case "${1:-}" in
  "") ;;
  --history) history=1 ;;
  *) echo "check-private: unknown argument $1; the one argument is --history" >&2; exit 2 ;;
esac
if [[ ! -s "$patterns" ]]; then
  echo "check-private: $patterns is missing or empty; copy tools/private-patterns.example.txt and fill it in" >&2
  exit 2
fi
# git grep exits 0 on a match and 1 on none; anything else (a pattern it cannot read, say) means
# nothing was checked, which must never pass as clean.
rc=0
if [[ $history -eq 1 ]]; then
  mapfile -t commits < <(git rev-list --all)
  if [[ ${#commits[@]} -eq 0 ]]; then
    echo "check-private: no commits to search" >&2
    exit 2
  fi
  git grep -l -I -i -E -f "$patterns" "${commits[@]}" -- . ':!tools/private-patterns.example.txt' || rc=$?
  where="the history"
else
  git grep -n -I -i -E -f "$patterns" -- . ':!tools/private-patterns.example.txt' || rc=$?
  where="tracked files"
fi
if [[ $rc -eq 0 ]]; then
  echo "check-private: private detail found in $where" >&2
  exit 1
elif [[ $rc -ne 1 ]]; then
  echo "check-private: git grep failed (exit $rc), so nothing was checked" >&2
  exit 2
fi

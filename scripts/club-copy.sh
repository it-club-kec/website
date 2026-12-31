#!/usr/bin/env bash
# Adds the files of the version that is checked out here to the main branch of another repository, as one commit.
# The other repository gets no older commits and none of our GitHub workflows.
set -euo pipefail

target=$1
version=$(git rev-parse HEAD)
git rm -rq --cached .github
tree=$(git write-tree)
git read-tree HEAD

parent=()
if git fetch -q --depth=1 "$target" main 2>/dev/null; then
  last=$(git rev-parse FETCH_HEAD)
  if [ "$(git rev-parse "$last^{tree}")" = "$tree" ]; then
    echo 'The copy is up to date.'
    exit 0
  fi
  parent=(-p "$last")
elif [ -n "$(git ls-remote "$target")" ]; then
  echo 'The main branch of the copy could not be read.' >&2
  exit 1
fi

GIT_AUTHOR_NAME=$(git show -s --format=%an "$version")
GIT_AUTHOR_EMAIL=$(git show -s --format=%ae "$version")
GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME
GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
export GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL GIT_COMMITTER_NAME GIT_COMMITTER_EMAIL
commit=$(git show -s --format=%s "$version" | git commit-tree "$tree" ${parent[@]+"${parent[@]}"})
git push -q "$target" "$commit:refs/heads/main"
echo "Sent ${version:0:7}."

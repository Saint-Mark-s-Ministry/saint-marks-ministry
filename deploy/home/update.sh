#!/bin/sh
# Brings the app in $STACK to the newest commit on $BRANCH, once GitHub's checks
# have passed. Builds first, backs up, migrates, then swaps. A failed build or
# backup leaves the old version running, and an unhealthy one is swapped back.
# Each version is tried once; saving keys.txt or offsite.txt also counts.
set -eu
repo=Saint-Mark-s-Ministry/saint-marks-ministry
cd "$STACK"
say() { echo "$(date -u +%FT%TZ) $*"; }

sha=$(git ls-remote "https://github.com/$repo.git" "refs/heads/$BRANCH" | cut -f1)
[ -n "$sha" ] || { say "no branch $BRANCH"; exit 1; }
want="$sha $(cat keys.txt offsite.txt docker-compose.yml | sha256sum | cut -d' ' -f1)"
[ "$want" != "$(cat .tried 2>/dev/null || true)" ] || exit 0

for check in check image; do
  wget -qO- "https://api.github.com/repos/$repo/commits/$sha/check-runs?check_name=$check" |
    jq -e '.check_runs | length > 0 and all(.conclusion == "success")' > /dev/null ||
    { say "$sha: waiting for GitHub's \"$check\""; exit 0; }
done

say "$sha: building"
echo "$want" > .tried
src=$(mktemp -d)
trap 'rm -rf "$src"' EXIT
git -C "$src" init -q
git -C "$src" fetch -q --depth 1 "https://github.com/$repo.git" "$sha"
git -C "$src" checkout -q FETCH_HEAD
# Public values the browser code needs at build time.
for name in NEXT_PUBLIC_VAPID_PUBLIC_KEY NEXT_PUBLIC_PUSHER_KEY NEXT_PUBLIC_PUSHER_CLUSTER; do
  export "$name=$(sed -n "s/^$name=//p" keys.txt | tr -d "\"' \r")"
done
images="migrate app jobs backup"
for image in $images; do
  docker build -q --label stmark=1 --target "$image" -t "stmark-$image:next" \
    --build-arg NEXT_PUBLIC_VAPID_PUBLIC_KEY --build-arg NEXT_PUBLIC_PUSHER_KEY \
    --build-arg NEXT_PUBLIC_PUSHER_CLUSTER "$src" > /dev/null
done

if [ -n "$(docker compose ps -q backup)" ]; then
  docker compose exec -T backup backup
fi
# point FROM TO: retags every image that has a FROM version
point() {
  for image in $images; do
    ! docker image inspect "stmark-$image:$1" > /dev/null 2>&1 || docker tag "stmark-$image:$1" "stmark-$image:$2"
  done
}
start() {
  # shellcheck disable=SC2046 # one word per service
  docker compose up -d --no-deps --wait --wait-timeout 180 $(docker compose config --services | grep -vx migrate)
}
point latest previous
point next latest
if docker compose run --rm -T migrate && start; then
  say "$sha: running"
else
  say "$sha: did not start, going back"
  point previous latest
  start
  exit 1
fi
docker image prune -f --filter label=stmark=1 > /dev/null

#!/bin/sh
# Runs update.sh against a tiny stand-in app with real Docker. Uses the names of
# the real thing, so never run it on the NAS:
#   deploy/home/update.test.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
if [ "${1:-}" != inside ]; then
  [ -z "$(docker ps -aq --filter label=com.docker.compose.project=stmark)" ] || { echo "a real stmark project is here"; exit 1; }
  box=$(docker create -v /var/run/docker.sock:/var/run/docker.sock docker:27-cli sh /home-test/update.test.sh inside)
  trap 'docker rm -f "$box" > /dev/null' EXIT
  docker cp -q "$here" "$box:/home-test"
  docker start -a "$box"
  exit
fi

apk add -q --no-cache jq
export STACK=/volume1/docker/stmark BRANCH=main DB_PASSWORD=t CRON_SECRET=t NEXTAUTH_URL=http://localhost
mkdir -p "$STACK" /origin /bin-test
cp "$here/compose.yml" "$STACK/docker-compose.yml"
cp "$here/keys.example.txt" "$STACK/keys.txt"
cp "$here/offsite.example.txt" "$STACK/offsite.txt"
cleanup() {
  cd "$STACK" && docker compose down -v -t 1 > /dev/null 2>&1
  docker images -q --filter label=stmark=1 | sort -u | xargs -r docker rmi -f > /dev/null 2>&1
}
trap cleanup EXIT
checks=success
printf '#!/bin/sh\ncat /checks\n' > /bin-test/wget; chmod +x /bin-test/wget
export PATH=/bin-test:$PATH
git config --global init.defaultBranch main
git config --global user.email t@example.com
git config --global user.name t
git config --global protocol.file.allow always
git config --global uploadpack.allowAnySHA1InWant true
git config --global url./origin.insteadOf https://github.com/Saint-Mark-s-Ministry/saint-marks-ministry.git
git -C /origin init -q

# release VERSION [BUILD] [HEALTH] [MIGRATE] [BACKUP]: each is a command
release() {
  cat > /origin/Dockerfile <<D
FROM alpine:3 AS migrate
CMD ["sh", "-c", "${4:-true}"]
FROM alpine:3 AS jobs
CMD ["sleep", "999"]
FROM alpine:3 AS backup
RUN printf '#!/bin/sh\n${5:-true}\n' > /usr/local/bin/backup && chmod +x /usr/local/bin/backup
CMD ["sleep", "999"]
FROM alpine:3 AS app
ARG NEXT_PUBLIC_PUSHER_KEY
ENV V=$1 BAKED=\$NEXT_PUBLIC_PUSHER_KEY
RUN ${2:-true}
HEALTHCHECK --interval=1s --retries=2 CMD ${3:-true}
CMD ["sleep", "999"]
D
  git -C /origin add . && git -C /origin commit -qm "$1"
}
update() { echo "{\"check_runs\":[{\"conclusion\":\"$checks\"}]}" > /checks; sh "$here/update.sh" > /log 2>&1; }
running() { cd "$STACK" && docker compose exec -T app printenv "$1"; }
is() { [ "$1" = "$2" ] && echo "ok: $3" || { echo "FAILED: $3: got '$1', wanted '$2'"; cat /log; exit 1; }; }
fails() { ! update || { echo "FAILED: $1 should have failed"; cat /log; exit 1; }; }

release 1; checks=failure; update; is "$(docker compose -p stmark ps -q | wc -l)" 0 "waits for GitHub's checks"
checks=success; update; is "$(running V)" 1 "first version runs"
is "$(docker ps -q --filter name=stmark-jobs | wc -l)" 0 "scheduled jobs stay off"
update; is "$(cat /log)" "" "nothing to do the second time"
release 2; update; is "$(running V)" 2 "updates"
release 3 false; fails build; is "$(running V)" 2 "broken build keeps the old version"
release 4 true false; fails health; is "$(running V)" 2 "unhealthy version is swapped back"
release 5 true true false; fails migrate; is "$(running V)" 2 "failed migration keeps the old version"
release 6 true true true 'exit 1'; update; is "$(running V)" 6 "updates after failures"
release 7; fails backup; is "$(running V)" 6 "no update without a backup"
sed -i "s/^NEXT_PUBLIC_PUSHER_KEY=.*/NEXT_PUBLIC_PUSHER_KEY='abc'/; s/^GOOGLE_API_KEY=.*/GOOGLE_API_KEY='a\$b\\\\n\"c'/" "$STACK/keys.txt"
docker compose -f "$STACK/docker-compose.yml" exec -T backup sh -c 'printf "#!/bin/sh\n" > /usr/local/bin/backup'
update; is "$(running BAKED)" abc "new keys reach the build"
is "$(running GOOGLE_API_KEY)" 'a$b\n"c' "keys arrive unchanged"

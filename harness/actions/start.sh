#!/usr/bin/env bash
source "$(dirname "$0")/env.sh"
read -r eph_low eph_high < /proc/sys/net/ipv4/ip_local_port_range
for port in "$SERVER_PORT" "$DAEMON_PORT" "$LOCK_PORT"; do
  if (( port >= eph_low && port <= eph_high )); then echo "port $port is in Linux's ephemeral range ($eph_low-$eph_high), where any outgoing local connection can hold it and stop the isolated bb from starting; use ports below $eph_low"; exit 1; fi
done
mkdir -p "$S/data" "$S/tmp" "$S/logs"
if ss -ltnH "sport = :$SERVER_PORT" | grep -q .; then echo "isolated bb already listening on $SERVER_PORT"; exit 0; fi
# bb gives each child its own oom_score_adj + 500, capped at 1000. Started from an agent (700), this bb's agents would
# sit at 1000 and be the first the kernel kills; starting at the live bb daemon's 200 gives them the live agents' 700.
read -r adj < /proc/self/oom_score_adj && [ "$adj" -gt 200 ] && echo 200 > /proc/self/oom_score_adj
clock=()
[ "${PANEL_CLOCK_OFFSET_MS:-0}" != 0 ] && clock=(PANEL_CLOCK_OFFSET_MS=$PANEL_CLOCK_OFFSET_MS "NODE_OPTIONS=--import=file://$H/stand-ins/clock.mjs")
# PANEL_POOL_PARENT=1 hands this bb the calling thread's own Account Pooler route (bb's parent-pool mode): its built-in
# pool turns on and sends Claude Code turns through the live pool with that thread's routing token. No account login is
# read, copied or refreshed, and nothing in the live bb changes. Only from a pooled thread; otherwise refuse.
pool=()
if [ "${PANEL_POOL_PARENT:-0}" = 1 ]; then
  if [ -z "${BB_ACCOUNT_POOL_PARENT_URL:-}" ] || [ -z "${BB_ACCOUNT_POOL_PARENT_TOKEN:-}" ]; then echo "PANEL_POOL_PARENT=1 needs a pooled bb thread (BB_ACCOUNT_POOL_PARENT_URL and _TOKEN are not set)"; exit 1; fi
  pool=(BB_ACCOUNT_POOL_PARENT_URL="$BB_ACCOUNT_POOL_PARENT_URL" BB_ACCOUNT_POOL_PARENT_TOKEN="$BB_ACCOUNT_POOL_PARENT_TOKEN")
fi
env -i HOME=$HOME PATH=$NODE_BIN:/usr/bin:/bin TMPDIR=$S/tmp BB_DATA_DIR=$S/data 'SCRIPTED_ECHO_OPTIONS={"uniqueProviderThreadIds":true}' "${clock[@]}" "${pool[@]}" \
  setsid nohup $NODE_BIN/node $L/dist/bb-app.js start --data-dir $S/data --server-port $SERVER_PORT --host-daemon-port $DAEMON_PORT --no-in-app-updates --bundled > $S/logs/bb-app.log 2>&1 < /dev/null &
# Up means the server answers and bb says it is ready (its host daemon started too). If bb shuts down while starting
# (for example another process took a port since the check above), exit 3 tells the caller to retry.
for i in $(seq 1 120); do
  if curl -fsS -o /dev/null $ISO_URL/ 2>/dev/null && grep -q "bb is ready" $S/logs/bb-app.log; then echo "isolated bb $BB_VERSION up on $ISO_URL after ${i}s (clock offset ${PANEL_CLOCK_OFFSET_MS:-0} ms${pool:+, Claude through the parent pool})"; exit 0; fi
  if grep -q "failed to start\|Shutting down" $S/logs/bb-app.log; then echo "isolated bb stopped while starting ($(grep -m1 -o '[A-Za-z ]*failed to start' $S/logs/bb-app.log | sed 's/^ *//'); see $S/logs/bb-app.log)"; exit 3; fi
  sleep 1
done
echo "isolated bb did not start; see $S/logs/bb-app.log"; exit 1

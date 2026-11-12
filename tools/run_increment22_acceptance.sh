#!/usr/bin/env bash
# Task 13 Increment 22 — acceptance for the two instruments the owner's activation decision rests on.
#
#   1. tools/gen_lobby_burst_replay.js  — the 15 raw wires the captured client really sent, replayed
#      through the shipped authorities today and under the candidate set.
#   2. tools/scratch_activation_dryrun.js — what the documented table generator does when that set is
#      actually seeded, measured on scratch copies.
#
# Both suites re-derive their artifact from source with their own parsers, so a green run means the
# committed files still follow from the tree, not that somebody remembered them correctly. This runner
# adds the two things a suite cannot assert about itself:
#
#   step 1  the replay artifact regenerates byte-identically, twice, into temp paths;
#   step 4  nothing in the shipped tree moved while any of the above ran, which is the whole point of an
#           instrument run: a register that describes the authorized set must not be the thing that
#           changes it.
#
# Step 0 used to assert dormancy (both gates false, both approval lists empty). The owner's Increment 24
# authorization ended that state, so the preflight now asserts the boundary that replaced it: the tree
# reads back as ARMED_APPROVED against tools/approved_activation_set.js, i.e. armed with exactly the
# authorized RX/TX pairs, gates and descriptor permissions and nothing else. Anything other than
# ARMED_APPROVED - dormant, or armed with a pair the authorization does not name - fails here.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry to the
# shipped table or grants an activation permission. Every generator run is pointed at a temp path.
#
# Usage: bash tools/run_increment22_acceptance.sh   (from project root; Git Bash)
set -euo pipefail
cd "$(dirname "$0")/.."
TABLE="AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"
ARTIFACT="reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv"
TMP="${TEMP:-/tmp}/increment22_acceptance.$$"
REPLAY1="$TMP/replay1.tsv"
REPLAY2="$TMP/replay2.tsv"

mkdir -p "$TMP"
trap 'rm -rf "$TMP"' EXIT

sha() { sha256sum "$1" | cut -d' ' -f1; }

echo "=== step 0: preflight — the tree the two registers describe is the tree the owner authorized"
BEFORE_TABLE="$(sha "$TABLE")"
echo "shipped table sha256 $BEFORE_TABLE"
BEFORE_STATE="$(node tools/approved_activation_set.js || true)"
echo "$BEFORE_STATE"
case "$BEFORE_STATE" in
  *ARMED_APPROVED*) ;;
  *) echo "PREFLIGHT FAILED: the shipped state is not ARMED_APPROVED, so these registers describe a tree the authorization does not name." >&2
     exit 1 ;;
esac
grep -q 'ClientProfileId = "R187237"' AgentServer/AgentServer/Conf.cs
echo "state equals the authorized set (no unapproved pair, no excluded pair, gates and permissions as authorized), profile R187237"

echo
echo "=== step 1: the lobby-burst replay regenerates byte-identically, twice, into temp paths"
node tools/gen_lobby_burst_replay.js "$REPLAY1"
node tools/gen_lobby_burst_replay.js "$REPLAY2" >/dev/null
if ! cmp -s "$REPLAY1" "$REPLAY2"; then
  echo "NOT REPRODUCIBLE: two runs of the replay generator disagree" >&2
  diff "$REPLAY1" "$REPLAY2" | head -20 >&2
  exit 1
fi
if ! cmp -s "$REPLAY1" "$ARTIFACT"; then
  echo "STALE ARTIFACT: $ARTIFACT does not match a fresh run; regenerate it" >&2
  diff "$ARTIFACT" "$REPLAY1" | head -20 >&2
  exit 1
fi
echo "reproducible: a fresh run equals the committed $(basename "$ARTIFACT") byte for byte"

echo
echo "=== step 2: lobby-burst replay acceptance (own parsers over capture, CSV, manifest, enum, dispatcher, serializers)"
node tools/tests/lobby_burst_replay_acceptance.js | tee "$TMP/replay.log"
tail -2 "$TMP/replay.log" | grep -q 'checks passed'

echo
echo "=== step 3: scratch activation dry-run acceptance (scenario record, carried pairs, digests, source hashes)"
node tools/tests/scratch_activation_dryrun_acceptance.js | tee "$TMP/dryrun.log"
tail -2 "$TMP/dryrun.log" | grep -q 'checks passed'

echo
echo "=== step 4: postflight — the shipped tree moved by nothing above"
AFTER_TABLE="$(sha "$TABLE")"
if [ "$BEFORE_TABLE" != "$AFTER_TABLE" ]; then
  echo "SAFETY VIOLATION: $TABLE changed during this run ($BEFORE_TABLE -> $AFTER_TABLE)" >&2
  exit 1
fi
AFTER_STATE="$(node tools/approved_activation_set.js || true)"
if [ "$BEFORE_STATE" != "$AFTER_STATE" ]; then
  echo "SAFETY VIOLATION: the shipped activation state changed during this run" >&2
  printf 'before: %s\nafter:  %s\n' "$BEFORE_STATE" "$AFTER_STATE" >&2
  exit 1
fi
echo "shipped table byte-unchanged (sha256 $AFTER_TABLE) and activation state byte-unchanged"

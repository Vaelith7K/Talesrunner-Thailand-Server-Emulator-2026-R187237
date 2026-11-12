#!/usr/bin/env bash
# Task 13 Increment 23 — acceptance for the reply-side register the owner's TX-scope decision rests on.
#
#   tools/gen_lobby_reply_side.js — the 23 raw wires the shipped server really put on the captured
#   R187237 socket, each read back through the client's own table, plus the coverage join against the
#   Increment 22 request-side register.
#
# The suite re-derives every column from capture, client CSV, manifest, enum, emitter tree, shipped
# register and the Increment 22 artifact with its own parsers, so a green run means the committed file
# still follows from the tree. This runner adds what a suite cannot assert about itself:
#
#   step 1  the artifact regenerates byte-identically, twice, into temp paths and equals the committed copy;
#   step 3  the request-side register this one joins against is still green and unchanged, because a
#           reply-side claim keyed to it is only as good as it;
#   step 4  nothing in the shipped tree moved while any of the above ran.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry to the
# shipped table or grants an activation permission. Every generator run is pointed at a temp path.
#
# Usage: bash tools/run_increment23_acceptance.sh   (from project root; Git Bash)
set -euo pipefail
cd "$(dirname "$0")/.."
TABLE="AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"
ARTIFACT="reports/Task12/Task13/Task13_Increment23_LobbyReplySide.tsv"
PRIOR="reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv"
TMP="${TEMP:-/tmp}/increment23_acceptance.$$"
REPLY1="$TMP/reply1.tsv"
REPLY2="$TMP/reply2.tsv"

mkdir -p "$TMP"
trap 'rm -rf "$TMP"' EXIT

sha() { sha256sum "$1" | cut -d' ' -f1; }

echo "=== step 0: preflight — the tree this register describes is still the dormant one"
BEFORE_TABLE="$(sha "$TABLE")"
BEFORE_PRIOR="$(sha "$PRIOR")"
echo "shipped table sha256 $BEFORE_TABLE"
if [ "$(grep -c "= new List<KeyValuePair<ushort, ushort>>().AsReadOnly();" "$TABLE")" != "2" ]; then
  echo "PREFLIGHT FAILED: an approval list is populated in the shipped tree; this register is stale." >&2
  exit 1
fi
grep -q 'public static bool EnableRxTranslation = false;' AgentServer/AgentServer/Conf.cs
grep -q 'public static bool EnableTxTranslation = false;' AgentServer/AgentServer/Conf.cs
grep -q 'ClientProfileId = "R187237"' AgentServer/AgentServer/Conf.cs
echo "both approval lists empty, both gates false, profile R187237"

echo
echo "=== step 1: the reply-side register regenerates byte-identically, twice, into temp paths"
node tools/gen_lobby_reply_side.js "$REPLY1"
node tools/gen_lobby_reply_side.js "$REPLY2" >/dev/null
if ! cmp -s "$REPLY1" "$REPLY2"; then
  echo "NOT REPRODUCIBLE: two runs of the reply-side generator disagree" >&2
  diff "$REPLY1" "$REPLY2" | head -20 >&2
  exit 1
fi
if ! cmp -s "$REPLY1" "$ARTIFACT"; then
  echo "STALE ARTIFACT: $ARTIFACT does not match a fresh run; regenerate it" >&2
  diff "$ARTIFACT" "$REPLY1" | head -20 >&2
  exit 1
fi
echo "reproducible: a fresh run equals the committed $(basename "$ARTIFACT") byte for byte"

echo
echo "=== step 2: reply-side acceptance (own parsers over capture, CSV, manifest, enum, emitter tree, register, Increment 22)"
node tools/tests/lobby_reply_side_acceptance.js | tee "$TMP/reply.log"
tail -2 "$TMP/reply.log" | grep -q 'checks passed'

echo
echo "=== step 3: the request-side register this one joins against is still green"
node tools/tests/lobby_burst_replay_acceptance.js | tee "$TMP/replay.log"
tail -2 "$TMP/replay.log" | grep -q 'checks passed'
if [ "$(sha "$PRIOR")" != "$BEFORE_PRIOR" ]; then
  echo "SAFETY VIOLATION: the Increment 22 artifact changed during this run" >&2
  exit 1
fi
echo "Increment 22 artifact byte-unchanged and its own suite passes"

echo
echo "=== step 4: postflight — the shipped tree moved by nothing above"
AFTER_TABLE="$(sha "$TABLE")"
if [ "$BEFORE_TABLE" != "$AFTER_TABLE" ]; then
  echo "SAFETY VIOLATION: $TABLE changed during this run ($BEFORE_TABLE -> $AFTER_TABLE)" >&2
  exit 1
fi
if [ "$(grep -c "= new List<KeyValuePair<ushort, ushort>>().AsReadOnly();" "$TABLE")" != "2" ]; then
  echo "SAFETY VIOLATION: an approval list changed during this run" >&2
  exit 1
fi
echo "shipped table byte-unchanged (sha256 $AFTER_TABLE), both lists still empty"

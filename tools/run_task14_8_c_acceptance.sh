#!/usr/bin/env bash
# Task 14.8-C — equip request loop: prove the refused equip stays unanswered, and prove the guard bites.
# Usage: bash tools/run_task14_8_c_acceptance.sh   (from project root; Git Bash on Windows)
#
# WHAT THIS INCREMENT SHIPPED, IN ONE LINE: the answer to a refused equip. The 14.8-B arm re-armed the client's
# own retransmit — the Owner's four boots measure 23,481 C->S 118 requests against 23,481 isOn=0 answers with the
# session ending within five frames of the last request — while the same client, given nothing back, sends exactly
# seven requests over 111 ms and then plays on for 22,809 frames. So the removal is the repair, and the missing
# tblAvatarUser row for item 58018 (the TalesBookBG default that usp_getUserInfo hands every client) is the
# database half, carried as the DW-012 proposal and not executed here.
#
# A fix that consists of NOT sending something is the easiest fix in the world to undo by accident, because the
# tree looks broken to anyone who reads it without the measurements. Hence step 2: three mutation controls, each
# applied to a COPY under $TEMP, each demanded to make step 1 fail with the check that names it. M1 re-adds the
# deleted arm, M2 invents a non-zero result code for the refusal, M3 restores the inherited guard that swallowed
# the first 58018 request of every session.
#
# Step 0 re-decodes the Owner's dumps and compares the result to the frozen artifact as claims, not bytes:
# protocol_dump.tsv is a live sink, so counts may grow, but an unanswered burst must stay at 7 requests / 0
# answers and an answered refusal burst must keep answering isOn=0 and dying within five frames. A dump file that
# has rotated away is reported, not failed over — see tools/check_equip_burst_reproduction.js.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, writes a capture,
# edits a source file, changes a gate, or connects to a database. The database half is read as TEXT only.
set -euo pipefail
cd "$(dirname "$0")/.."
ARTIFACT="reports/Task14/evidence/Task14_8c_equip_burst_measured.tsv"
REGEN="${TEMP:-/tmp}/task14_8c_repro.tsv"
MUT="${TEMP:-/tmp}/task14_8c_mutants"

echo "=== step 0: the burst artifact must still reproduce as claims from the Owner's dumps"
if [ ! -f "$ARTIFACT" ]; then
  echo "FAIL: $ARTIFACT is missing; it is the frozen record of the four boots that justify this increment." >&2
  exit 1
fi
node tools/gen_task14_8c_equip_burst.js bin/Logs/Agent "$REGEN"
node tools/check_equip_burst_reproduction.js "$ARTIFACT" "$REGEN" bin/Logs/Agent || exit 1

echo
echo "=== step 1: the shipped source must refuse without answering, and the evidence must hold"
node tools/check_equip_refusal_silence.js "$ARTIFACT" || exit 1

echo
echo "=== step 2: three mutation controls, on copies only, each must break step 1"
rm -rf "$MUT"
for m in M1 M2 M3; do
	node tools/mutate_equip_refusal.js "$MUT/$m" "$m"
	out="$(node tools/check_equip_refusal_silence.js --tree="$MUT/$m" "$ARTIFACT" 2>&1)" && rc=0 || rc=$?
	if [ "$rc" -eq 0 ]; then
		echo "MUTATION CONTROL WEAK: $m did not fail the checker - the guard does not see that edit."
		echo "$out"
		exit 1
	fi
	case "$m" in
	M1) want='S01 S02 S03' ;;
	M2) want='S05' ;;
	M3) want='S06' ;;
	esac
	hit=0
	for id in $want; do
		if printf '%s\n' "$out" | grep -q "^FAIL $id"; then
			hit=1
			printf 'control %s: %s\n' "$m" "$(printf '%s\n' "$out" | grep -m1 "^FAIL $id" | cut -c1-150)"
		fi
	done
	if [ "$hit" -ne 1 ]; then
		echo "MUTATION CONTROL MISDIAGNOSED: $m failed, but not through the check that names it (wanted $want)."
		printf '%s\n' "$out"
		exit 1
	fi
done
echo "the three ways a developer 'fixes' a silent equip server all now trip a red check"

echo
echo "RESULT PASS task14_8_c equip refusal silence"

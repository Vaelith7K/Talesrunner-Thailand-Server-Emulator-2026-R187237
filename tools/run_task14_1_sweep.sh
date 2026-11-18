#!/usr/bin/env bash
# Task 14.1 delivery sweep — run every preserved runner once, print one verdict per runner, and keep the log.
#
# Nothing here edits the tree. Each runner is the shipped script with its own guards, so a red is the runner's
# own refusal, not this script's judgement: three runners are EXPECTED to refuse an armed tree (they record the
# dormant / RX-4-TX-2 state and their step-0 guards will not overwrite published evidence), and their messages
# are what §11.1 of reports/Task14/Task14_1_Wardrobe_Recovery.md quotes.
#
# TWO RUNNERS ARE EXCLUDED ON PURPOSE, AND THE COUNT SAYS SO.
#   * tools/run_increment22_mutation_controls.sh is not run at the owner's standing instruction. An earlier sweep
#     in this campaign globbed tools/run_*.sh and ran it anyway; that is recorded as a violation in the report
#     above, its result was treated as void, and the exclusion is now codified here instead of remembered.
#   * this script is skipped by itself, so running it cannot recurse.
# Both print a RESULT SKIPPED line rather than disappearing, so a reader cannot mistake an omission for a pass.
set -u
cd "$(dirname "$0")/.."
LOG="${TEMP:-/tmp}/task14_1_final_sweep.log"
: > "$LOG"
for r in tools/run_*.sh; do
	case "$r" in
	*run_increment22_mutation_controls.sh)
		echo "=== $r" >> "$LOG"
		echo "RESULT SKIPPED $r (not run at the owner's instruction)" >> "$LOG"
		continue
		;;
	*run_task14_1_sweep.sh)
		echo "=== $r" >> "$LOG"
		echo "RESULT SKIPPED $r (this script; running itself would recurse)" >> "$LOG"
		continue
		;;
	esac
	echo "=== $r" >> "$LOG"
	if bash "$r" >> "$LOG" 2>&1; then
		echo "RESULT PASS $r" >> "$LOG"
	else
		echo "RESULT FAIL $r (exit $?)" >> "$LOG"
	fi
done
echo "=== summary" | tee -a "$LOG"
# A verdict line names the runner it belongs to, so the count keys on that path. Two runners also print their
# own closing banner ("RESULT PASS task14_8_c equip refusal silence", and 14.8-D's equivalent), which an
# unqualified grep counted a second time: the 2026-11-19 sweep therefore printed 35 PASS over 33 real ones.
grep -aE "^RESULT (PASS|FAIL|SKIPPED) tools/" "$LOG" | awk '{print $2}' | sort | uniq -c
grep -aE "^RESULT (FAIL|SKIPPED) tools/" "$LOG" | sed 's/RESULT //'

#!/usr/bin/env bash
# Task 12 Increment 9J — full regression run, recorded for the report.
#
# Runs every Task 12 acceptance runner that existed before 9J, the two 9I suites, and the two new 9J
# suites, one per line, and prints each exit code plus the suite's own summary line. A runner that
# exits non-zero is reported and fails the script at the end, so no suite can be quietly skipped.
#
# Nothing here starts a client or a server, sends a packet, performs a login, reads or produces a
# real capture, or opens a translation gate. The intake suites write only to a scratch directory
# under $TEMP and never to reports/Task12/evidence.
#
# Usage: bash tools/run_increment9j_regression_table.sh [logfile]   (from the project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
LOG="${1:-/tmp/t12_9j_regression.log}"
: > "$LOG"
failures=0

run() {
  local label="$1"; shift
  local tmp="${TEMP:-/tmp}/t12_9j_case_$label.log"
  if "$@" > "$tmp" 2>&1; then ec=0; else ec=$?; fi
  local summary
  summary=$(grep -aE "PASSED|passed|FAIL|checks" "$tmp" | tail -2 | tr '\n' '|')
  printf '%-46s exit=%s  %s\n' "$label" "$ec" "$summary" | tee -a "$LOG"
  [ "$ec" -eq 0 ] || failures=$((failures + 1))
}

# the increment under review
run run_increment9j_acceptance            bash tools/run_increment9j_acceptance.sh
run capture_redaction_intake_acceptance   node tools/tests/capture_redaction_intake_acceptance.js
# the increment it builds on
run run_increment9i_acceptance            bash tools/run_increment9i_acceptance.sh
run capture_provenance_intake_acceptance  node tools/tests/capture_provenance_intake_acceptance.js
# everything inherited from increments 1..9I
run capture_intake_selftest               node tools/tests/capture_intake_selftest.js
run evidence_classify_selftest            node tools/tests/evidence_classify_selftest.js
run increment8_regression                 node tools/tests/increment8_regression.js
run run_increment9g_citation_acceptance   bash tools/run_increment9g_citation_acceptance.sh
run citation_integrity_acceptance         node tools/tests/citation_integrity_acceptance.js
run run_descriptor_acceptance             bash tools/run_descriptor_acceptance.sh
run run_rx_acceptance                     bash tools/run_rx_acceptance.sh
run run_protocol_surface_acceptance       bash tools/run_protocol_surface_acceptance.sh
run run_tx_collision_proof                bash tools/run_tx_collision_proof.sh
run run_increment7_acceptance             bash tools/run_increment7_acceptance.sh
run run_increment8_acceptance             bash tools/run_increment8_acceptance.sh
run run_increment9c_acceptance            bash tools/run_increment9c_acceptance.sh
run run_increment9d_acceptance            bash tools/run_increment9d_acceptance.sh
run run_increment9e_acceptance            bash tools/run_increment9e_acceptance.sh
run run_increment9er_acceptance           bash tools/run_increment9er_acceptance.sh
run namespace_registry_check              node tools/namespace_registry.js --check

echo
if [ "$failures" -eq 0 ]; then
  echo "all $(( $(grep -ac 'exit=' "$LOG") )) regression runners passed"
else
  echo "$failures regression runner(s) failed"
  exit 1
fi

#!/usr/bin/env bash
# Task 12 Increment 8 — run the offline evidence-promotion acceptance suites.
# Usage: bash tools/run_increment8_acceptance.sh   (from project root; Git Bash on Windows)
#
# All three suites are pure Node programs over the real offline chain:
#   capture_intake -> evidence_classify -> promotion_review -> promotion_decide
# increment8_regression.js is the 16 numbered Part F cases; the two selftests are the earlier
# per-tool contracts the increment must not break.
#
# Nothing here starts a server, opens a client, touches a database or writes outside the
# reports/Task12/evidence tree and the OS temp directory. Since Task 13 Increment 24 the shipped C#
# side is ARMED with the owner's limited lobby set, and cases 14-15 read that set from
# tools/approved_activation_set.js and prove it is exactly the authorized one; tools/
# post_build_gate_probe.ps1 remains the Release-build side of the same verification.
set -euo pipefail
cd "$(dirname "$0")/.."
for suite in \
  tools/tests/capture_intake_selftest.js \
  tools/tests/evidence_classify_selftest.js \
  tools/tests/increment8_regression.js
do
  echo "=== $suite ==="
  node "$suite"
done

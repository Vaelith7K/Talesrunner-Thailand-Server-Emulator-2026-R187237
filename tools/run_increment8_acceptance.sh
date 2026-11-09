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
# reports/Task12/evidence tree and the OS temp directory. The C# side of the verification — gates
# still off, approval lists still empty, resolvers still identity — belongs to the Release build and
# tools/post_build_gate_probe.ps1, and is asserted on by cases 13-15 regardless.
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

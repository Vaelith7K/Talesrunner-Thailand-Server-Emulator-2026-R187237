#!/usr/bin/env bash
# Task 14.7 — the Shu routing, dispatch, data-truth, fabrication and census-instrument checks.
#
# This suite is a Node script, and tools/run_task14_1_sweep.sh globs tools/run_*.sh, so until this runner existed
# the owner's one-command sweep silently skipped the only regression that judges the Shu system; the Task 14.7
# report had to disclose the gap in prose instead of counting it. The runner closes it, so a sweep tally that
# says "every tools/run_*.sh" now means it.
#
# It supplies no authorization of its own: run_task14_7_acceptance.js reads the shipped approved activation set
# through tools/approved_activation_set.js and compiles the real resolver sources into a scratch directory.
# No server is started, no database connection opened, no capture or runtime setting touched.
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/run_task14_7_acceptance.js

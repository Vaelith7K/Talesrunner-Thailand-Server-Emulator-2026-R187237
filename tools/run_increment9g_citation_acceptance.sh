#!/usr/bin/env bash
# Task 12 Increment 9G — compile-free citation integrity acceptance suite.
# Usage: bash tools/run_increment9g_citation_acceptance.sh                 (check the shipped register)
#        bash tools/run_increment9g_citation_acceptance.sh negative-control (prove the suite catches the defect)
#
# Reads only: LoginPathRegister.cs, the AgentServer sources its EvidenceRef strings cite, the local
# capture logs under bin/Logs/Agent/ and csv/trgame_unpacked_opcode.csv. The negative control points the
# same checks at a pre-repair copy in %TEMP%; it never writes into the repository. No server, no client,
# no login, no packet, no capture, no database, no activation.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-acceptance}" in
  acceptance)
    node tools/tests/citation_integrity_acceptance.js
    ;;
  negative-control)
    BEFORE="${TEMP:-/tmp}/LoginPathRegister.cs.before"
    if [ ! -f "$BEFORE" ]; then
      printf 'negative control needs a pre-repair register copy at %s\n' "$BEFORE" >&2
      exit 2
    fi
    if CITATION_REGISTER="$BEFORE" node tools/tests/citation_integrity_acceptance.js; then
      printf 'NEGATIVE CONTROL INVALID: the suite passed against the pre-repair register\n' >&2
      exit 1
    fi
    printf 'OK - negative control failed as expected; the suite detects the 9G citation defects.\n'
    ;;
  *)
    printf 'Usage: bash tools/run_increment9g_citation_acceptance.sh [acceptance|negative-control]\n' >&2
    exit 2
    ;;
esac

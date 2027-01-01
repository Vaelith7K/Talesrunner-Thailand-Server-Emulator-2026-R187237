#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node tools/tests/r187237_myroom_savecharsetting_parser_acceptance.js

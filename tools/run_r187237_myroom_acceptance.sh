#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

node tools/tests/r187237_myroom_savecharsetting_parser_acceptance.js
node tools/tests/r187237_myroom_savecharsetting_transaction_acceptance.js
node tools/tests/r187237_myroom_preset_roundtrip_acceptance.js
node tools/tests/r187237_myroom_preset_transaction_acceptance.js
node tools/tests/r187237_myroom_default_character_replace_acceptance.js
node tools/tests/r187237_myroom_dye_layer_type_acceptance.js
node tools/tests/r187237_myroom_roomserver_avatar_payload_acceptance.js
node tools/tests/r187237_myroom_costume_character_switch_acceptance.js
node tools/tests/r187237_myroom_stats_read_path_acceptance.js
node tools/tests/r187237_myroom_preset_wire_layout_acceptance.js

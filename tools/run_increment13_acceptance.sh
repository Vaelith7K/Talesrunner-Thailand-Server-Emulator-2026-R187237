#!/usr/bin/env bash
# Task 13 Increment 13 — compile and run the misdispatch hazard register acceptance suite (BLK-4).
# Usage: bash tools/run_increment13_acceptance.sh   (from project root; Git Bash on Windows)
#
# Step 1 proves the register is an instrument and not a transcription. tools/gen_misdispatch_hazard_register.js
# is run twice into two scratch paths and both outputs must equal the shipped register byte for byte, so the
# tree is never rewritten by a verification step. That catches the two ways a generated artifact rots: it stops
# matching its own inputs, or it grows a clock and diff noise. The generator reads shipped sources only.
#
# Step 2 compiles the shipped code that the register's arithmetic depends on — the Opcodes enum, the R187237
# manifest, the RX resolver, Conf — together with the suite. ClientConnection.cs, PackedAckMap.cs,
# LobbyUnhandledHandle.cs and LoginPathRegister.cs are read as TEXT: they only mean something inside a live
# connection. The suite does not reuse the generator's scan; it re-derives the classification in C# from the
# compiled enum and manifest and its own differently formulated walk of the dispatcher's switch regions, then
# requires the two to agree row for row and column for column.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry or grants an
# activation permission. Where a resolver is constructed it is a local object inside one assertion.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment13_acceptance.exe"
TSV="reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv"
REGEN="${TEMP:-/tmp}/increment13_register_reproduced.tsv"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 1: the hazard register must regenerate byte-identically, twice"
REGEN2="${TEMP:-/tmp}/increment13_register_reproduced2.tsv"
node tools/gen_misdispatch_hazard_register.js "$REGEN" >/dev/null
node tools/gen_misdispatch_hazard_register.js "$REGEN2" >/dev/null
if cmp -s "$REGEN" "$REGEN2" && cmp -s "$REGEN" "$TSV"; then
  TOTAL=$(grep -ac '^' "$TSV")
  NONCOMMENT=$(grep -c -v '^#' "$TSV")
  # The first non-comment line is the column header, not a row; counting it as one overstates the register.
  echo "reproducible: $((NONCOMMENT - 1)) data rows + 1 column header + $((TOTAL - NONCOMMENT)) comment lines = $TOTAL lines, identical across two runs and to the shipped register"
else
  echo "NOT REPRODUCIBLE: the shipped register does not match a fresh run of the generator"
  diff <(cut -f1,5,8,24 "$TSV") <(cut -f1,5,8,24 "$REGEN") | head -20
  exit 1
fi
grep -m1 '^# Arithmetic:' "$TSV"
grep -m1 '^# reason_codes tally' "$TSV"
grep -m1 '^# What the hijacked case body' "$TSV"
grep -m1 '^# Evidence coverage' "$TSV"

echo
echo "=== step 2: compile and run the acceptance suite"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/MisdispatchHazardAcceptance.cs
# The suite no longer asserts "nothing is approved": it asserts that the live set is exactly the owner's
# authorized set and that everything excluded is still dead. That question needs the authorization, so the
# authorization is handed to it from tools/approved_activation_set.js rather than copied into the suite.
"$OUT" $(node tools/approved_activation_set.js --flags)

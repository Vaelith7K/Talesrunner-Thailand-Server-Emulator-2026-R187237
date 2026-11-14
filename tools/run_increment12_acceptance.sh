#!/usr/bin/env bash
# Task 13 Increment 12 — compile and run the operator-facing surface truth acceptance suite.
# Usage: bash tools/run_increment12_acceptance.sh   (from project root; Git Bash on Windows)
#
# Step 1 proves the wire-claim register is GENERATED and not remembered: tools/gen_wire_claim_census.js
# is re-run against this working tree into a scratch file and must reproduce the shipped TSV byte for
# byte. The generator reads only sources and authorities and writes only the file it is given; it never
# touches a source.
#
# Step 2 compiles the REAL shipped code that decides a basis or holds a setting — Conf, the Opcodes enum,
# the R187237 manifest, both resolvers, ProtocolProfile — together with the suite. Form1.cs, LobbyHandle.cs,
# GameOptionGetAck.cs, SocketCheck.cs, LoginPathRegister.cs and the community server's Program.cs are read
# as TEXT: a WinForms form and a live connection only run inside their own processes. The title check does
# not remember the title; it lifts the shipped concatenation out of Form1.cs and evaluates it against the
# real Conf fields, so an edited expression changes the result.
#
# The suite writes no file and changes no state. Translating resolvers are built as local objects inside
# single assertions; none is stored on a profile or reachable from a connection. No client or server is
# started, no login is attempted, no packet is placed on a wire, no real capture is read or produced, no
# gate is opened by this suite, no approval entry is added, no activation permission is granted and no
# credential from the operator's live settings file is printed. Since Task 13 Increment 24 the shipped
# tree is ARMED with the owner's authorized set, so the title, the gate values and the approval lists are
# compared against that authorization — handed to the probe as flags, never copied into it.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment12_acceptance.exe"
TSV="reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv"
REGEN="${TEMP:-/tmp}/increment12_census_reproduced.tsv"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 1: the census register must regenerate byte-identically"
node tools/gen_wire_claim_census.js "$REGEN" >/dev/null
if cmp -s "$TSV" "$REGEN"; then
  echo "reproducible: $(grep -ac '^' "$TSV") lines, identical to the shipped register"
else
  echo "NOT REPRODUCIBLE: the shipped register does not match a fresh run of the generator"
  diff <(cut -f1-3,16 "$TSV") <(cut -f1-3,16 "$REGEN") | head -20
  exit 1
fi
grep -m1 '^# counts:' "$TSV"
grep -m1 '^# verdicts:' "$TSV"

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
  tools/tests/OperatorSurfaceAcceptance.cs
# Increment 24: the probe judges the shipped tree against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

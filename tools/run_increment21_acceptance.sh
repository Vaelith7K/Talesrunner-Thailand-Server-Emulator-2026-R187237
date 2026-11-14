#!/usr/bin/env bash
# Task 13 Increment 21 — compile and run the login->lobby activation rehearsal plus the
# approval-list carry-over acceptance for tools/gen_r187237_opcode_table.js.
# Usage: bash tools/run_increment21_acceptance.sh   (from project root; Git Bash on Windows)
#
# Step 1 proves the generator no longer destroys the owner's activation decision. The documented
# command `node tools/gen_r187237_opcode_table.js` writes the SHIPPED table in place, so this step
# never runs it against that path: it copies the shipped table into scratch, runs the generator on
# the copy — which is what an in-place regeneration really is, since the carried initializer is read
# back from the target — and requires
#   * the result to come out byte-identical to the shipped table (so the carry-over reader cannot
#     have altered the evidence manifest, and cannot have altered the approval lists either), and
#   * determinism across two runs.
# Starting from a copy is not a weakened assertion: an absent target is a different operation, one
# the generator performs loudly (empty lists plus a WARNING), and the seeded-activation survival
# proof, the fail-closed refusals and that absent-target behaviour are executed by the node suite in
# step 2, which works entirely inside os.tmpdir() fixtures.
#
# Step 2 runs the JS acceptance suite for the generator against temporary copies. It never points
# the generator at the shipped table.
#
# Step 3 compiles the shipped code the rehearsal reads — the Opcodes enum, the R187237 manifest, both
# resolvers, the descriptor register, Conf — together with the suite and tools/tests/AuthorizationArgs.cs,
# and hands it the owner's decision as flags. ClientConnection.cs and
# PackedAckMap.cs are read as TEXT: they only mean something inside a live connection. The capture
# artifact is read from reports/Task12/evidence/capture_records.tsv, which is a tracked file, so a
# fresh clone runs this identically.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry to the
# shipped table or grants an activation permission. The resolvers the rehearsal translates through are
# local objects inside single assertions; no profile ever holds them.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment21_acceptance.exe"
JSOUT="${TEMP:-/tmp}/increment21_js_acceptance.log"
TABLE="AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"
REGEN="${TEMP:-/tmp}/increment21_table_reproduced.cs"
REGEN2="${TEMP:-/tmp}/increment21_table_reproduced2.cs"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 1: the shipped table must regenerate byte-identically, twice, from a scratch copy of itself"
cp -f "$TABLE" "$REGEN"
cp -f "$TABLE" "$REGEN2"
node tools/gen_r187237_opcode_table.js "$REGEN"
node tools/gen_r187237_opcode_table.js "$REGEN2" >/dev/null
if cmp -s "$REGEN" "$REGEN2" && cmp -s "$REGEN" "$TABLE"; then
  echo "reproducible: a fresh generation over a copy of the shipped $TABLE equals it byte for byte"
else
  echo "NOT REPRODUCIBLE: the shipped table does not match a fresh run of the generator"
  diff "$TABLE" "$REGEN" | head -20
  exit 1
fi
grep -n 'ApprovedRxEntries = \|ApprovedTxEntries = ' "$REGEN"
if [ ! -s "$TABLE" ]; then echo "shipped table vanished" >&2; exit 1; fi

echo
echo "=== step 2: approval-list carry-over acceptance (tmpdir fixtures only)"
node tools/tests/opcode_table_approval_carryover_acceptance.js | tee "$JSOUT"
tail -1 "$JSOUT" | grep -q 'checks passed'

echo
echo "=== step 3: compile and run the login->lobby activation rehearsal"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs \
  AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/LoginLobbyActivationRehearsal.cs
# Since Increment 24 the rehearsal asks what the owner authorized, not whether the tree was dormant, and
# the only copy of those numbers a compiled probe may read is the authorization module.
"$OUT" $(node tools/approved_activation_set.js --flags)

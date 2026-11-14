#!/usr/bin/env bash
# Task 14.1 — compile and run the wardrobe / inventory (bag) routing acceptance suite.
# Usage: bash tools/run_task14_1_acceptance.sh   (from project root; Git Bash on Windows)
#
# The defect is a routing failure in the configuration-selected broad test table, so step 1 compiles the
# shipped decision-makers — the manifest, both resolvers, the profile factory, the broad walk, Conf — and
# lets the suite judge them as the live connection would. Sections C, D, E and F read the code that only
# runs inside a live connection as TEXT (ClientConnection, ItemHandle, the two shims, both serializers,
# the TRCommon item classes, PacketWriter) plus the verbatim stored-procedure extract, because a renamed
# handler, a moved call site, a re-keyed shim, a widened field or an edited procedure must turn a line red
# instead of the suite agreeing with a remembered copy.
#
# Step 0 re-generates that extract into scratch and compares it to the shipped artifact, the same way
# Increment 13 proved its register is an instrument and not a transcription. The owner's 175 MB schema
# dump is read as text only; if it is absent the step reports SKIP and the suite still judges the
# artifact that is in the tree.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# writes a capture, executes or alters a database, changes a gate, or touches the owner's authorization
# record. Where a resolver is constructed it is a local object inside one assertion.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/task14_1_acceptance.exe"
REGEN="${TEMP:-/tmp}/task14_1_procs_reproduced.sql"
ARTIFACT="reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql"
DUMP="bin/database/tr_game_db_utf8mb4.sql"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 0: the stored-procedure extract must regenerate byte-identically from the owner's dump"
if [ -f "$DUMP" ]; then
  node tools/gen_task14_1_proc_evidence.js "$DUMP" --out "$REGEN" >/dev/null
  if cmp -s "$REGEN" "$ARTIFACT"; then
    echo "reproducible: $ARTIFACT equals a fresh run of tools/gen_task14_1_proc_evidence.js"
  else
    echo "NOT REPRODUCIBLE: the shipped extract does not match a fresh run of the generator"
    diff <(grep '^-- ' "$ARTIFACT") <(grep '^-- ' "$REGEN") | head -20
    exit 1
  fi
else
  echo "SKIP: $DUMP is not in the tree; the extract in $ARTIFACT is judged as shipped"
fi

echo
echo "=== step 1: compile and run the acceptance suite"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/Task14InventoryRoutingAcceptance.cs
# A10/A11 and B06/B07 judge the broad table against the owner's authorized set, so the authorization is
# handed to the suite from tools/approved_activation_set.js rather than copied into it. Absent flags fail
# the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

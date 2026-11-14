#!/usr/bin/env bash
# Task 14.2 — compile and run the shop / purchase routing acceptance suite.
# Usage: bash tools/run_task14_2_acceptance.sh   (from project root; Git Bash on Windows)
#
# P2 of Task 14 is two claims, and this runner judges both. The first is a routing claim: the client's
# purchase request arrives on a wire no dispatch case can match, and four shop replies leave on wires the
# R187237 client reads as other systems' packets. So step 1 compiles the shipped decision-makers — the
# manifest, both resolvers, the profile factory, the broad walk, Conf — and lets the suite judge them as a
# live connection would, with the owner's authorization handed in from tools/approved_activation_set.js
# rather than copied into the test.
#
# The second claim is about traffic, and traffic is measurement, not source. That is the census
# (reports/Task14/evidence/Task14_2_shop_wire_census.tsv), which sections D and E read as data. Step 0
# therefore re-runs the generator and demands a byte-identical file, the way Increment 13 and Task 14.1
# proved their registers are instruments rather than transcriptions. A demand comment that no longer
# matches its own measurements fails here instead of aging quietly.
#
# Sections C and F read the code that only runs inside a live connection as TEXT (ClientConnection,
# ShopHandle, LobbyUnhandledHandle) and the shipped starter schema's procedure signature as text, because
# a renamed handler, a moved call site or an edited procedure must turn a line red instead of the suite
# agreeing with a remembered copy.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, writes a
# capture, changes a gate, or touches the owner's authorization record. The database is never connected
# to: the stored-procedure signature is matched against the text of the owner's starter dump, read-only,
# and nothing in the tree's database/ directory is created, altered or moved by this script.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/task14_2_acceptance.exe"
REGEN="${TEMP:-/tmp}/task14_2_census_reproduced.tsv"
ARTIFACT="reports/Task14/evidence/Task14_2_shop_wire_census.tsv"
REGISTER="bin/Logs/Agent/opcodes_seen.tsv"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 0: the shop-wire census must regenerate byte-identically from the retained register"
if [ -f "$REGISTER" ]; then
  node tools/gen_task14_2_shop_census.js "$REGISTER" "$REGEN" >/dev/null
  if cmp -s "$REGEN" "$ARTIFACT"; then
    echo "reproducible: $ARTIFACT equals a fresh run of tools/gen_task14_2_shop_census.js"
  else
    echo "NOT REPRODUCIBLE: the shipped census does not match a fresh run of the generator."
    echo "Either $REGISTER changed under the artifact, or a demand was edited without re-measuring it."
    diff <(grep '^#' "$ARTIFACT") <(grep '^#' "$REGEN") || true
    diff "$ARTIFACT" "$REGEN" | head -30 || true
    echo "Re-run: node tools/gen_task14_2_shop_census.js   then re-read every demand comment against it."
    exit 1
  fi
else
  echo "SKIP: $REGISTER is not in the tree; the census in $ARTIFACT is judged as shipped"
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
  tools/tests/Task14ShopPurchaseAcceptance.cs
# A16/A17 and B13 judge the broad table against the owner's authorized set, so the authorization comes
# from the shipped record rather than a literal in this script. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

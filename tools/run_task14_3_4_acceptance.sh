#!/usr/bin/env bash
# Task 14.3/14.4 — compile and run the lobby-side systems acceptance suite (item attributes, daily check-in, farm).
# Usage: bash tools/run_task14_3_4_acceptance.sh   (from project root; Git Bash on Windows)
#
# Three verdicts live in this increment and the suite has to be able to fail on each of them separately.
#
# The first two are routing claims about compiled code: the item-attribute request (RX 1967 -> 1955) and the
# daily check-in reply (TX 197 -> 1731) are now pairs the shipped broad table keeps. Step 1 therefore compiles
# the real decision-makers — the manifest, both resolvers, the profile factory, the broad walk, Conf — and lets
# the suite ask them what a live connection would ask, with the owner's authorization handed in from
# tools/approved_activation_set.js rather than copied into the test.
#
# The third claim is a refusal, and a refusal is the easiest thing in the world to fake: deleting a line and
# saying it was never possible. So section D demands the positive form of the same fact — the farm pair is
# absent from the table AND seeding it makes the shipped OpcodeRxResolver throw its chain-guard ArgumentException,
# which is the failure that would stop every client from connecting. Only the compiled guard can answer that.
#
# The remaining claims are measurements, and measurements go stale. Step 0 re-runs the census generator against
# the retained register and demands a byte-identical artifact, the way Increment 13, Task 14.1 and 14.2 proved
# their registers are instruments rather than transcriptions. A demand comment or a refusal cost that no longer
# matches its own measurements fails here instead of aging quietly.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, writes a capture,
# changes a gate, or touches the owner's authorization record. The database is never connected to: the shipped
# attendance handler's CREATE TABLE IF NOT EXISTS is matched as TEXT and reported as a pre-existing legacy fact,
# and nothing in the tree's database/ directory is created, altered or moved by this script.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/task14_3_4_acceptance.exe"
REGEN="${TEMP:-/tmp}/task14_3_4_census_reproduced.tsv"
ARTIFACT="reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv"
REGISTER="bin/Logs/Agent/opcodes_seen.tsv"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 0: the lobby-systems census must regenerate byte-identically from the retained register"
if [ -f "$REGISTER" ]; then
  node tools/gen_task14_3_4_census.js "$REGISTER" "$REGEN" >/dev/null
  if cmp -s "$REGEN" "$ARTIFACT"; then
    echo "reproducible: $ARTIFACT equals a fresh run of tools/gen_task14_3_4_census.js"
  else
    echo "NOT REPRODUCIBLE: the shipped census does not match a fresh run of the generator."
    echo "Either $REGISTER changed under the artifact, or a demand/refusal was edited without re-measuring it."
    diff <(grep '^#' "$ARTIFACT") <(grep '^#' "$REGEN") || true
    diff "$ARTIFACT" "$REGEN" | head -30 || true
    echo "Re-run: node tools/gen_task14_3_4_census.js   then re-read every demand comment and the farm refusal against it."
    exit 1
  fi
else
  echo "SKIP: $REGISTER is not in the tree; the census in $ARTIFACT is judged as shipped"
fi

echo
echo "=== step 0b: the displacement costs the census prints must be what the walk tool still reports"
# The generator derives rivals by replaying the same build() this command runs, so the two must not drift.
# Checking both directions of the refused farm pair here is what keeps Task14_3_Farm_Recovery.md's cost table
# honest: if the walk stops reporting cost=2 for RX 1192->1122, the refusal needs re-arguing, not re-wording.
node tools/explain_broad_mapping_walk.js --displaced > "${TEMP:-/tmp}/task14_3_4_displaced.txt"
node tools/explain_broad_mapping_walk.js --candidate "RX:1192:1122,TX:1122:1192" > "${TEMP:-/tmp}/task14_3_4_candidate.txt"
if grep -q "RX demand 1967->1955: kept=true cost=1" "${TEMP:-/tmp}/task14_3_4_displaced.txt" \
   && grep -q "TX demand 197->1731: kept=true cost=1" "${TEMP:-/tmp}/task14_3_4_displaced.txt"; then
  echo "cost of the two accepted demands: one rival each, and the walk still says so"
else
  echo "COST DRIFT: an accepted demand no longer displaces exactly the rival the census row names."
  grep -E "demand (1967|197)->" "${TEMP:-/tmp}/task14_3_4_displaced.txt" || true
  exit 1
fi
if grep -q "cost: 2 manifest row" "${TEMP:-/tmp}/task14_3_4_candidate.txt" \
   && grep -q "kept=470->469" "${TEMP:-/tmp}/task14_3_4_candidate.txt"; then
  echo "cost of the refused farm pair: 2 live rivals per direction and a SHRINK (470 -> 469), which is the refusal in one number"
else
  echo "REFUSAL UNSUPPORTED: the farm candidate no longer costs what Task14_3_Farm_Recovery.md records."
  grep -E "CANDIDATE|cost:|populations" "${TEMP:-/tmp}/task14_3_4_candidate.txt" || true
  exit 1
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
  tools/tests/Task14LobbySystemsAcceptance.cs
# Section A11/A12/F03 judge the broad table against the owner's authorized set, so the authorization comes
# from the shipped record rather than a literal in this script. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

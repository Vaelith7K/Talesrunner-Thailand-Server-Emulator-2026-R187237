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
# (reports/Task14/evidence/Task14_2_shop_wire_census.tsv for the corpus that justified the demands, frozen,
# and ..._post_task14_8.tsv for the register as it stands now), which sections D, E and G read as data.
# Step 0 re-runs the generator and hands both files to tools/check_census_reproduction.js, which compares the
# census as claims: subject/kind/direction/wire/client-name must match exactly and in order, so a hand-edited
# row, a deleted subject or a demand that left the table all fail; measured counts may only grow, since the
# register is append-only; and a subject the census recorded as ZERO rows must still be zero, because that
# silence is the evidence that authorized taking the number. What it no longer compares byte-for-byte are the
# rows/connections/timestamp columns, which moved the first time the Owner opened a client after this pin was
# written — a byte compare there reported a live session as if it were an edited claim. Step 0b demands that
# the frozen one still names the corpus it was measured from. A demand comment that no longer matches its own
# measurements fails here instead of aging quietly.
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
ARTIFACT="reports/Task14/evidence/Task14_2_shop_wire_census_post_task14_8.tsv"
PRE_ARTIFACT="reports/Task14/evidence/Task14_2_shop_wire_census.tsv"
REGISTER="bin/Logs/Agent/opcodes_seen.tsv"
# The post-activation census the 14.2 report cites is kept in the tree untouched; it is what the seven shop
# demands were measured against, and it no longer covers the four 14.8 subjects, which is a coverage fact
# rather than a contradiction. $ARTIFACT is the same generator over the register as it stands now.
PRIOR_ARTIFACT="reports/Task14/evidence/Task14_2_shop_wire_census_post_activation.tsv"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 0: the live census must still reproduce as claims from the retained register"
if [ -f "$REGISTER" ]; then
  node tools/gen_task14_2_shop_census.js "$REGISTER" "$REGEN" >/dev/null
  node tools/check_census_reproduction.js "$ARTIFACT" "$REGEN"
  # The 14.2-era census is judged against the same fresh render with the same rules, in --subset mode: it is
  # allowed to lack subjects that later increments introduced, and nothing else. Every claim it does make must
  # still reproduce, no count may go backwards, and its zero-row rivals must still be silent.
  echo "--- the 14.2-era census, as a subset of the same fresh render"
  node tools/check_census_reproduction.js "$PRIOR_ARTIFACT" "$REGEN" --subset || exit 1
else
  echo "SKIP: $REGISTER is not in the tree; the census in $ARTIFACT is judged as shipped"
fi

# The corpus that justified the seven demands is a second, frozen artifact. It cannot be regenerated from
# today's register — the register only grows — so its identity is pinned by the header the generator
# stamped when it was made. Re-rendering it in place would quietly rewrite the evidence the demand
# comments cite, which is exactly what this block refuses to allow.
echo
echo "=== step 0b: the pre-activation census must still describe the corpus it was generated from"
pre_rows=$(grep -m1 '^# input_rows:' "$PRE_ARTIFACT" | tr -dc '0-9')
pre_conns=$(grep -m1 '^# input_connections:' "$PRE_ARTIFACT" | tr -dc '0-9')
pre_sha=$(grep -m1 '^# input_sha256:' "$PRE_ARTIFACT" | cut -d' ' -f3)
if [ "$pre_rows" = "4031" ] && [ "$pre_conns" = "29" ] && [ "$pre_sha" = "f866aaa7573a64e347b029f5fced7fe7484f2846f50836da96863ec38a1a1d57" ]; then
  echo "frozen: $PRE_ARTIFACT still pins rows=4031 connections=29 sha256=${pre_sha:0:12}..."
else
  echo "PRESERVATION VIOLATION: $PRE_ARTIFACT no longer pins the corpus the demand comments cite."
  echo "expected rows=4031 connections=29 sha256=f866aaa7...; got rows=$pre_rows connections=$pre_conns sha256=${pre_sha:0:12}..."
  echo "It was re-rendered from a newer register. Restore it: git show HEAD:$PRE_ARTIFACT"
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
  tools/tests/Task14ShopPurchaseAcceptance.cs
# A16/A17 and B13 judge the broad table against the owner's authorized set, so the authorization comes
# from the shipped record rather than a literal in this script. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

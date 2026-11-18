#!/usr/bin/env bash
# Task 14.8 — compile and run the item-answer routing acceptance suite (cube open, fashion bookmark,
# experience, player-to-player trade request).
# Usage: bash tools/run_task14_8_acceptance.sh   (from project root; Git Bash on Windows)
#
# Four claims live in this increment and the suite has to be able to fail on each separately: three routing
# demands inherited from the 14.8 item-answer work (the cube answer TX 676 -> 1685, the costume-bookmark answer
# TX 221 -> 737, the experience answer TX 140 -> 1332, and the request-side RX 1648 -> 351) plus the routing the
# BUG-1 trace added this time, TX 993 -> 2040, which puts the warehouse list answer on the wire the R187237
# client itself calls eServer_STORAGE_ITEM_LIST_ACK. Step 1 therefore compiles the real decision-makers — the
# manifest, both resolvers, the profile factory, the broad walk, Conf — and lets the suite ask them what a live
# connection would ask, with the owner's authorization handed in from tools/approved_activation_set.js rather
# than copied into the test.
#
# Two things are refused, and a refusal is the easiest thing in the world to fake. So step 0b re-measures the
# durability request (C->S 166) and demands that it still report NOT A MANIFEST ROW, because the agent has no
# such opcode, and that the pay-page answer the owner's newest session exposed (TX 256 -> 794, DW-024) still
# costs the LIVE NOTICE_MSG_ACK route 1035 -> 256. The second is Shop's, not this system's, and is carried here
# because this increment is the measurement that found it. The same step demands that the five accepted rivals
# each still cost exactly one manifest row — which is what keeps their comments honest as the walk moves — and
# that the fifth of them is still the free-pass notify pair the Owner checkpoint discloses, because that rival,
# unlike the other four, has a live observation. An earlier render of this increment REFUSED the storage-list
# demand for exactly that reason; BUG-1 is what re-argued it, and the separate grep is the record of the
# eviction that was accepted rather than a claim that it is free.
#
# Step 0 re-runs the census generator against the retained register and hands both files to
# tools/check_census_reproduction.js, which compares them as claims rather than as bytes: every row's kind,
# subject and note must be what the shipped generator produces now, an append-only count may only grow, and a
# subject the census recorded as zero rows must still be zero. The owner's captures are a live corpus, so the
# generator's timestamp and its parsed-dump-frame count move between renders, and a digest would report a
# running client session as if it were an edited claim. A count going DOWN is not automatically an edited claim
# either: bin/Logs/Agent/protocol_dump.tsv is rotated by the capture writer while the register is append-only,
# so the generator classifies each kind it emits as append-only, rotating or static and the comparator tolerates
# a shrinking rotating kind only while the # corpus_identity header proves the corpus changed (DW-013 /
# CAPTURE-1). Nothing is tolerated for a register-derived kind, and an artifact that predates the
# classification gets no relaxation at all.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, writes a
# capture, changes a gate, or touches the owner's authorization record. The database is never connected to:
# the exchange handler's `usp_exchangeSystem_Exchange` call is matched as TEXT and reported as a
# pre-existing legacy fact, and nothing in the tree's database/ directory is created, altered or moved by
# this script.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/task14_8_acceptance.exe"
REGEN="${TEMP:-/tmp}/task14_8_census_reproduced.tsv"
ARTIFACT="reports/Task14/evidence/Task14_live_findings_census_post_task14_8.tsv"
REGISTER="bin/Logs/Agent/opcodes_seen.tsv"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 0: the census artifact must still reproduce as claims from the retained register"
# Not a byte-compare, and this increment is the reason why. Two renders six minutes apart agreed on every
# A-demand row but differed on the generator's own volatile fields: generated= moved, and C-note
# dump-frames-parsed went 20,514 -> 21,149 because bin/Logs/Agent/protocol_dump.tsv was being written while
# AgentServer.exe (PID 11340) held a live client session. The corpus is not frozen, so demanding a digest of
# it would turn a running test into a red suite. What is demanded instead, through the shared comparator, is
# that every claim in the artifact — kind, subject and note for every row it holds — is exactly what the shipped
# generator and walk render now, that no append-only count went backwards, that every 0-row claim (the four
# silent displaced rivals among them) is still 0, and that any rotating count that went down is matched to a
# corpus_identity change rather than to an edited claim.
if [ -f "$REGISTER" ]; then
  node tools/gen_task14_live_findings_census.js "$REGISTER" "$REGEN" >/dev/null
  node tools/check_census_reproduction.js "$ARTIFACT" "$REGEN" "rows,connections,first_utc,last_utc" || exit 1
else
  echo "FAIL: $REGISTER is not in the tree, and the census in $ARTIFACT is the only measure of these wires."
  echo "      the register is the owner's live capture record; no tool in this tree can recreate it."
  exit 1
fi

echo
echo "=== step 0b: the five accepted costs and the two refusals must still be what the walk reports"
node tools/explain_broad_mapping_walk.js --displaced > "${TEMP:-/tmp}/task14_8_displaced.txt"
node tools/explain_broad_mapping_walk.js --candidate "RX:166:166" > "${TEMP:-/tmp}/task14_8_durability_candidate.txt"
node tools/explain_broad_mapping_walk.js --candidate "TX:256:794" > "${TEMP:-/tmp}/task14_8_paypage_candidate.txt"
if grep -q "RX demand 1648->351: kept=true cost=1 eServer_STORAGE_GIFT_ITEM_ACK" "${TEMP:-/tmp}/task14_8_displaced.txt" \
   && grep -q "TX demand 676->1685: kept=true cost=1 eServer_COUPLE_CHECK_PROPOSE_INFO_ACK" "${TEMP:-/tmp}/task14_8_displaced.txt" \
   && grep -q "TX demand 221->737: kept=true cost=1 eServer_COUPLE_UPDATE_USER_COUPLE_INFO_ACK" "${TEMP:-/tmp}/task14_8_displaced.txt" \
   && grep -q "TX demand 140->1332: kept=true cost=1 eServer_TALESKNIGHT_REINFORCE_UNIT_ACK" "${TEMP:-/tmp}/task14_8_displaced.txt"; then
  echo "cost of four accepted demands: one silent rival each, and the walk still says so"
else
  echo "COST DRIFT: an accepted demand no longer displaces exactly the rival its comment names."
  grep -E "demand (1648->351|676->1685|221->737|140->1332)" "${TEMP:-/tmp}/task14_8_displaced.txt" || true
  exit 1
fi
# The fifth cost is checked separately and on purpose, because it is the only accepted displacement in this
# increment that takes a rival with LIVE traffic. Seeding TX 993->2040 (the storage list answer onto the client's
# own wire) evicts the free-pass notify pair 200->993, and the 46-connection register, read 2026-11-18T05:40+07,
# holds exactly one mapped row of it (S->C raw 993 from logical 200, on one connection). That is the disclosure
# the Owner checkpoint carries: the warehouse list gets its own wire because the Store path cannot be completed
# without it, and one previously-translated free-pass notify is what it costs. If the walk ever stops naming
# THIS rival, the eviction moved and the disclosure is no longer the one that was written down.
if grep -q "TX demand 993->2040: kept=true cost=1 eServer_FREE_PASS_INSPIRE_NOTIFY(200->993" "${TEMP:-/tmp}/task14_8_displaced.txt"; then
  echo "disclosed displacement kept: TX 993->2040 takes the live FREE_PASS_INSPIRE_NOTIFY route the checkpoint names, and no other"
else
  echo "DISCLOSURE DRIFT: the storage-list demand no longer costs the rival the checkpoint discloses."
  grep -E "demand 993->2040" "${TEMP:-/tmp}/task14_8_displaced.txt" || true
  exit 1
fi
if grep -q "CANDIDATE RX 166->166: NOT A MANIFEST ROW" "${TEMP:-/tmp}/task14_8_durability_candidate.txt"; then
  echo "refusal kept: the durability request (C->S 166) has no manifest row to demand, so answering it would mean inventing a packet"
else
  echo "REFUSAL UNSUPPORTED: raw 166 is no longer absent from the manifest, so the durability refusal needs re-arguing."
  grep -E "CANDIDATE" "${TEMP:-/tmp}/task14_8_durability_candidate.txt" || true
  exit 1
fi
# The second refusal is not an Inventory function — it is the Shop-scope finding DW-024 carries — but this
# increment is what found it, so its cost is measured here rather than left to rot in a register row.
# The owner's 2026-11-17 session added the row that exposed it: eServer_STAT_SYSTEM_PAY_PAGE_RESULT_ACK is
# emitted as logical 256, the TX table has no key 256, so it leaves untranslated onto the wire the client
# calls eServer_NOTICE_MSG_ACK. Demanding the client's own number (TX 256->794) is NOT free: it evicts
# 1035->256, and that rival answers live (register read 2026-11-18T05:40+07: 2 mapped rows on 2 of the 46
# connections). Refused on measurement.
if grep -q "LOST TX eServer_NOTICE_MSG_ACK(1035->256" "${TEMP:-/tmp}/task14_8_paypage_candidate.txt"; then
  echo "refusal kept: the pay-page answer would evict the live NOTICE_MSG_ACK route, so DW-024 stays an Owner decision and no pair was shipped for it"
else
  echo "REFUSAL UNSUPPORTED: seeding TX 256->794 no longer costs the notice pair DW-024 says it costs."
  grep -E "CANDIDATE|cost:|LOST|GAINED|populations" "${TEMP:-/tmp}/task14_8_paypage_candidate.txt" || true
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
  tools/tests/Task14ItemAnswerAcceptance.cs
# A15 and F01/F02 judge the broad table against the owner's authorized set, so the authorization comes from
# the shipped record rather than a literal in this script. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

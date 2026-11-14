#!/usr/bin/env bash
# Task 13 Increment 22 — regenerate the scratch activation dry-run artifact end to end.
#
# SUPERSEDED by tools/run_increment24_scratch_dryrun.sh, and kept byte-stable because the artifact this
# script generated (Task13_Increment22_ScratchActivationDryRun.md) cites it by name. Its step 0 preflight
# demands the dormant state — two empty approval lists and both gates false — so once the owner's
# Increment 24 activation lands it will refuse to run and say why. That refusal is the correct behaviour
# of a historical reproduction instrument: the Increment 22 scenarios describe a proposal about a dormant
# tree, and re-running them against an armed one would print numbers that no longer mean what §2 says.
#
# What the artifact has to carry, and why one tool cannot. MASTER TASK section 7 asks the consolidated
# owner decision packet for the exact candidate mappings, source hashes, a digest and resolver
# validation. Two different instruments own the two halves of that:
#   * the generator half (node) answers "can an operator actually ship this set with the toolchain the
#     project documents?" — it seeds a scratch copy of R187237OpcodeTable.cs, runs
#     tools/gen_r187237_opcode_table.js over it and records whether the pairs carried or were refused;
#   * the compiled half (csc) answers "what do the real resolvers and the real candidate-set digest say
#     about this set?" — it compiles the shipped resolver/register/digest code twice, once against the
#     shipped table and once against the scratch table the node half just produced, and runs both.
# Running them in one script is what makes the second half honest: scratch mode does not translate a
# hand-written list, it translates the file the generator itself wrote.
#
# Steps
#   0  preflight: the shipped approval lists are empty, both translation gates are false, the compiler
#      exists, and neither list contains a pair. If that is not true the scenarios are stale.
#   1  node tools/scratch_activation_dryrun.js -> sections 1-6 of the artifact + the scratch table.
#   2  compile + run the probe against the SHIPPED table (dormancy, guards, digests, source hashes).
#   3  compile + run the same probe against the SCRATCH table (the carried activation resolves).
#   4  prove the shipped table's bytes did not move during any of the above.
#
# Nothing here activates a mapping, populates a production approval list, opens a translation gate,
# grants an activation permission, starts a Client or a Server, opens a socket, sends or captures a
# packet, reads a database, touches Anti-Cheat or stages a credential. The scratch table lives in the
# OS temp directory, is compiled into an exe that is run once and never referenced by AgentServer, and
# the shipped R187237OpcodeTable.cs is opened read-only by every step.
#
# Usage: bash tools/run_increment22_scratch_dryrun.sh
# Env overrides (used by the acceptance suite to run twice into different paths):
#   INC22_ARTIFACT  where the markdown artifact is written
#   INC22_SCRATCH   where the carried scratch table is written
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
TABLE="AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"
ARTIFACT="${INC22_ARTIFACT:-reports/Task12/Task13/Task13_Increment22_ScratchActivationDryRun.md}"
SCRATCH="${INC22_SCRATCH:-${TEMP:-/tmp}/increment22_scratch_table.cs}"
EXE_SHIPPED="${TEMP:-/tmp}/increment22_probe_shipped.exe"
EXE_SCRATCH="${TEMP:-/tmp}/increment22_probe_scratch.exe"
PROBE_LOG_SHIPPED="${TEMP:-/tmp}/increment22_probe_shipped.txt"
PROBE_LOG_SCRATCH="${TEMP:-/tmp}/increment22_probe_scratch.txt"
EMPTY='new List<KeyValuePair<ushort, ushort>>().AsReadOnly()'

# The table the probe compiles: everything except R187237OpcodeTable.cs is the shipped source.
PROBE_SOURCES=(
  AgentServer/AgentServer/Conf.cs
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs
  AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs
  AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs
  tools/tests/ScratchActivationProbe.cs
)

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or edit CSC in this script." >&2
  exit 127
fi

echo "=== step 0: preflight — the tree is in the state the scenarios assume"
BEFORE="$(sha256sum "$TABLE" | cut -d' ' -f1)"
EMPTY_LINES=$(grep -c "= $EMPTY;" "$TABLE" || true)
if [ "$EMPTY_LINES" != "2" ]; then
  echo "PREFLIGHT FAILED: expected 2 empty approval lists in $TABLE, found $EMPTY_LINES." >&2
  echo "An activation exists in the shipped tree; these scratch scenarios would no longer describe it." >&2
  exit 1
fi
grep -q 'EnableRxTranslation = false' AgentServer/AgentServer/Conf.cs
grep -q 'EnableTxTranslation = false' AgentServer/AgentServer/Conf.cs
echo "both approval lists empty, both gates false; shipped table sha256 $BEFORE"
# A transcript left over from an earlier run would otherwise be appended as if it were this one.
rm -f "$PROBE_LOG_SHIPPED" "$PROBE_LOG_SCRATCH" "$SCRATCH"

echo
echo "=== step 1: generator scenarios (scratch copies only) -> $ARTIFACT"
node tools/scratch_activation_dryrun.js --out "$ARTIFACT" --emit-scratch "$SCRATCH" >/dev/null
if [ ! -s "$SCRATCH" ]; then echo "step 1 produced no scratch table" >&2; exit 1; fi
grep -n 'ApprovedRxEntries = new List' "$SCRATCH" | cut -c1-120

run_probe() {
  # $1 = table to compile in, $2 = exe path, $3 = mode, $4 = transcript path
  local table="$1" exe="$2" mode="$3" log="$4"
  local compile
  # A failed compile writes no exe, and the binary left behind by an earlier run would then be executed
  # and reported as if this run had produced it. It is removed first, so "did not compile" is the only
  # way a broken probe can reach the checks below.
  rm -f "$exe"
  compile="$("$CSC" -nologo -target:exe -out:"$exe" "${PROBE_SOURCES[@]}" "$table" 2>&1 | grep -v '^[[:space:]]*$' || true)"
  if [ -n "$compile" ]; then echo "COMPILE OUTPUT ($mode):"; echo "$compile"; fi
  if [ ! -x "$exe" ]; then echo "probe did not compile in $mode mode" >&2; return 1; fi
  if ! "$exe" "$mode" > "$log"; then
    echo "probe ($mode) exited non-zero; transcript:" >&2
    cat "$log" >&2
    return 1
  fi
  if grep -q '^FAIL' "$log"; then
    echo "probe ($mode) reported failures:" >&2
    grep '^FAIL' "$log" >&2
    return 1
  fi
  grep -E 'PROBE \('"$mode"'\) (PASSED|FAILED)' "$log" || tail -1 "$log"
}

echo
echo "=== step 2: compile + run the probe against the SHIPPED table"
run_probe "$TABLE" "$EXE_SHIPPED" shipped "$PROBE_LOG_SHIPPED"

echo
echo "=== step 3: compile + run the same probe against the CARRIED scratch table"
run_probe "$SCRATCH" "$EXE_SCRATCH" scratch "$PROBE_LOG_SCRATCH"

echo
echo "=== step 4: append both probe runs to the artifact, then prove the shipped table did not move"
{
  echo ""
  echo "---"
  echo ""
  echo "## 7. Part B — the same probe compiled twice (verbatim program output)"
  echo ""
  echo "Generated in the same run by \`tools/run_increment22_scratch_dryrun.sh\`. Section E publishes the"
  echo "shipped run's source hashes once, because they describe the tree rather than a scratch copy."
  echo ""
  echo "### 7.1 compiled against the shipped \`R187237OpcodeTable.cs\` (dormant today)"
  echo ""
  echo '```text'
  cat "$PROBE_LOG_SHIPPED"
  echo '```'
  echo ""
  echo "### 7.2 compiled against the scratch table the generator carried in S1 (the proposal, armed)"
  echo ""
  echo '```text'
  cat "$PROBE_LOG_SCRATCH"
  echo '```'
  echo ""
  echo "Both runs print identical \`DIGEST=\` lines: a digest fingerprints the *proposal* (scope +"
  echo "provenance + every member field, order-sensitively), not the state of a table, which is why the"
  echo "same six RX pairs carry the same identity whether or not anybody has approved them yet."
} >> "$ARTIFACT"

AFTER="$(sha256sum "$TABLE" | cut -d' ' -f1)"
if [ "$BEFORE" != "$AFTER" ]; then
  echo "SAFETY VIOLATION: $TABLE changed during this run ($BEFORE -> $AFTER)" >&2
  exit 1
fi
rm -f "$SCRATCH"
echo "shipped table byte-unchanged (sha256 $AFTER); scratch table removed"
wc -c "$ARTIFACT"

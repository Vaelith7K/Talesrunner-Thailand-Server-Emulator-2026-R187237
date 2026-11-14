#!/usr/bin/env bash
# Task 13 Increment 24 — regenerate the scratch activation dry-run artifact end to end.
#
# THIS SCRIPT IS tools/run_increment22_scratch_dryrun.sh moved forward, not a second instrument. The
# Increment 22 copy stays in the tree untouched because reports/Task12/Task13/
# Task13_Increment22_ScratchActivationDryRun.md cites it by name; running it here would mean editing a
# cited tool, and the campaign's citation-integrity suite rightly treats a cited file's bytes as
# evidence. What changed between the two copies is the state the steps assume: Increment 22 asked "is
# the tree dormant?", because every scenario was written against empty lists. Increment 24 asks "is
# this a state the scenarios can describe?", because the owner has since authorized four RX and two TX
# mappings and the tree is going to be armed.
#
# What the artifact has to carry, and why one tool cannot. The authorization's section 2 asks for
# candidate-set identity, resolver validation, fresh digests and source state; MASTER TASK section 7
# asks the packet for the same. Two different instruments own the two halves:
#   * the generator half (node) answers "can an operator actually ship this set with the toolchain the
#     project documents?" — it seeds a scratch copy of R187237OpcodeTable.cs, runs
#     tools/gen_r187237_opcode_table.js over it and records whether the pairs carried or were refused;
#   * the compiled half (csc) answers "what do the real resolvers and the real candidate-set digest say
#     about this set?" — it compiles the shipped resolver/register/digest code twice, once against the
#     shipped table and once against the scratch table the node half just produced, and runs both.
# Running them in one script is what makes the second half honest: scratch mode does not translate a
# hand-written list, it translates the file the generator itself wrote for scenario S9 — the authorized
# set — so the numbers in section 7 are the toolchain's answer about the owner's decision.
#
# Steps
#   0  preflight: tools/approved_activation_set.js can describe this tree (verdict is DORMANT or
#      ARMED_APPROVED, never ARMED_APPROVED_OTHER), the compiler exists, and the shipped table's hash
#      is recorded. An undescribable state stops here rather than producing a plausible artifact.
#   1  node tools/scratch_activation_dryrun.js -> sections 1-6 of the artifact + the scratch table.
#   2  compile + run the probe against the SHIPPED table (guards, digests, source hashes).
#   3  compile + run the same probe against the SCRATCH table (the carried activation resolves).
#   4  prove the shipped table's bytes did not move during any of the above.
#
# Nothing here activates a mapping, populates a production approval list, opens a translation gate,
# grants an activation permission, starts a Client or a Server, opens a socket, sends or captures a
# packet, reads a database, touches Anti-Cheat or stages a credential. The scratch table lives in the
# OS temp directory, is compiled into an exe that is run once and never referenced by AgentServer, and
# the shipped R187237OpcodeTable.cs is opened read-only by every step.
#
# Usage: bash tools/run_increment24_scratch_dryrun.sh
# Env overrides (used by the acceptance suite to run twice into different paths):
#   INC24_ARTIFACT  where the markdown artifact is written
#   INC24_SCRATCH   where the carried scratch table is written
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
TABLE="AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"
ARTIFACT="${INC24_ARTIFACT:-reports/Task12/Task13/Task13_Increment24_ScratchActivationDryRun.md}"
SCRATCH="${INC24_SCRATCH:-${TEMP:-/tmp}/increment24_scratch_table.cs}"
EXE_SHIPPED="${TEMP:-/tmp}/increment24_probe_shipped.exe"
EXE_SCRATCH="${TEMP:-/tmp}/increment24_probe_scratch.exe"
PROBE_LOG_SHIPPED="${TEMP:-/tmp}/increment24_probe_shipped.txt"
PROBE_LOG_SCRATCH="${TEMP:-/tmp}/increment24_probe_scratch.txt"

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

echo "=== step 0: preflight — the tree is in a state these scenarios can describe"
BEFORE="$(sha256sum "$TABLE" | cut -d' ' -f1)"
if ! node tools/approved_activation_set.js; then
  echo "PREFLIGHT FAILED: the shipped approval lists, gates or descriptor permissions are armed with a" >&2
  echo "set the authorization does not describe. Re-read the scenarios against the current decision" >&2
  echo "before trusting an artifact built from them." >&2
  exit 1
fi
echo "shipped table sha256 $BEFORE"
# A transcript left over from an earlier run would otherwise be appended as if it were this one.
rm -f "$PROBE_LOG_SHIPPED" "$PROBE_LOG_SCRATCH" "$SCRATCH"

# The artifact declares the activation state it was generated in, because the same 12 scenarios mean
# different things in a dormant tree and an armed one. If the tree has moved on since — Increment 25
# armed two more pairs — re-rendering here would replace the record of the Increment-24 decision with a
# record of a later one under the old filename. MASTER TASK section 10 forbids that, so refuse and let
# the current state be rendered by the newer runner instead.
NOW_STATE="$(node tools/approved_activation_set.js | head -1 | sed 's/^approved_activation_set: //')"
if [ -f "$ARTIFACT" ]; then
	OUT_STATE="$(sed -nE 's/^\*\*Baseline this run started from: (.+)\.\*\*$/\1/p' "$ARTIFACT" | head -1)"
	if [ -n "$OUT_STATE" ] && [ "$OUT_STATE" != "$NOW_STATE" ]; then
		echo "REFUSING to re-render $ARTIFACT: that record describes the state" >&2
		echo "  \"$OUT_STATE\"" >&2
		echo "but this tree is in the state" >&2
		echo "  \"$NOW_STATE\"" >&2
		echo "The older record is evidence of the decision it was generated under. To capture the current" >&2
		echo "state, run the runner belonging to this increment (tools/run_increment25_scratch_dryrun.sh)." >&2
		exit 1
	fi
fi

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
  echo "Generated in the same run by \`tools/run_increment24_scratch_dryrun.sh\`. Section E publishes the"
  echo "shipped run's source hashes once, because they describe the tree rather than a scratch copy."
  echo ""
  echo "### 7.1 compiled against the shipped \`R187237OpcodeTable.cs\` as it lives in the tree"
  echo ""
  echo '```text'
  cat "$PROBE_LOG_SHIPPED"
  echo '```'
  echo ""
  echo "### 7.2 compiled against the scratch table the generator carried for S9 (the authorized set)"
  echo ""
  echo '```text'
  cat "$PROBE_LOG_SCRATCH"
  echo '```'
  echo ""
  echo "Both runs print identical \`DIGEST=\` lines for the same population label: a digest fingerprints"
  echo "the *proposal* (scope + provenance + every member field, order-sensitively), and the members come"
  echo "from \`LoginPathRegister.cs\`, which is the shipped file in both builds. What a table changes is the"
  echo "resolver half. If the register itself is edited — an \`activationPermission\` is a member field —"
  echo "every digest of a population containing that descriptor moves with it, which is why each block"
  echo "prints \`permitted=k/n\` beside its digest and a report must quote a digest together with that pair."
} >> "$ARTIFACT"

AFTER="$(sha256sum "$TABLE" | cut -d' ' -f1)"
if [ "$BEFORE" != "$AFTER" ]; then
  echo "SAFETY VIOLATION: $TABLE changed during this run ($BEFORE -> $AFTER)" >&2
  exit 1
fi
rm -f "$SCRATCH"
echo "shipped table byte-unchanged (sha256 $AFTER); scratch table removed"
wc -c "$ARTIFACT"

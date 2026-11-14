#!/usr/bin/env bash
# Task 13 Increment 25 — produce, in one run, the evidence for the ten activation validations the
# campaign's own mechanism defines (introduced under "OWNER AUTHORIZATION — LIMITED LOBBY MAPPING /
# INCREMENT 24" section 2, reused here for the live-session authorization), and hand it to
# tools/activation_validate.js, which renders the verdict table.
#
# WHY A RUNNER AT ALL. The ten validations' evidence lives in four different kinds of instrument: the
# repository state (git + a byte read of the shipped files), the generator's behaviour over seeded scratch
# copies (node), what the real resolvers and the real candidate-set digest say about the set (compiled
# C#), and the suites that guard all of it. No single tool can produce all four, and a report that pasted
# numbers from four separate runs could not prove they described the same tree. So this script runs them
# back to back, in one process tree, against one checkout, and passes the results to the validator as
# files. Every digest, PASS line and scenario record in the artifact was therefore produced from the bytes
# that were hashed at step 0 and re-hashed at step 5.
#
# WHAT THE STEPS ARE
#   0  preflight: the authorization module can describe this tree, csc.exe exists, and the hash of every
#      file this run must not move is recorded. An undescribable state stops here.
#   1  the suites the mechanism names — the authorization module, the dry-run instrument, the carryover,
#      replay and reply-side regressions, citation integrity, and (unless --fast) the Increment 25
#      mutation controls. Each one is recorded as {name, exit, footer}; a red suite does NOT stop the
#      run, because the point of the artifact is to show which validation went red and why.
#   2  node tools/scratch_activation_dryrun.js --json -> the scenario record (12 scenarios) AND the
#      scratch table the generator itself carried for S9, which is the file step 3b compiles against.
#   3  compile + run tools/tests/ScratchActivationProbe.cs twice: shipped table (3a) and carried scratch
#      table (3b). The digests, the TX chain guard, the exclusions and the source hashes come from here.
#   4  node tools/activation_validate.js --probe ... --suites ... --record ... --out <artifact>
#   5  re-hash everything from step 0 and fail the run if a single byte moved.
#
# NOTHING HERE ACTIVATES ANYTHING. No shipped file is written: the approval lists, the two translation
# gates and the descriptor permissions keep the bytes they had when this script started, and step 5 is
# the machine proof of that claim, not a sentence about it. The scratch table lives in $TEMP, is compiled
# into an exe that is run once and that nothing in AgentServer references. No client, no server, no
# socket, no packet, no login, no capture, no database, no Anti-Cheat, no credential.
#
# Usage: bash tools/run_increment25_validation.sh [--fast]
#
# The artifact path is INC25_VALIDATION_ARTIFACT and the default is this increment's record. Increment 24
# shipped a BEFORE and an AFTER of the same ten validations because its authorization asked for both;
# Increment 25 activates inside an already-armed tree, so no "before" of this set can be produced any
# more — the bytes it would have to describe were overwritten by the activation this record certifies.
# The before-half is therefore the Increment 24 pair, plus the C05 armed-24-vs-today digest comparison in
# tools/tests/scratch_activation_dryrun_acceptance.js, which is derived from the committed Increment 24
# packet rather than remembered here. Re-running after a further activation goes to its own file:
#   INC25_VALIDATION_ARTIFACT=reports/Task12/Task13/Task13_Increment26_Validation.md bash $0
# Step 0 refuses to overwrite a record whose stored state differs from the tree it is about to describe.
#   --fast  skip the Increment 25 mutation controls (Part 1 of the artifact then records six suites
#           instead of seven, and says so — the suites that did run are listed by name).
# Env overrides (used by tools/tests/activation_validate_acceptance.js):
#   INC25_VALIDATION_ARTIFACT  where the markdown artifact is written
set -euo pipefail
cd "$(dirname "$0")/.."
FAST=0
for arg in "$@"; do
	case "$arg" in
		--fast) FAST=1 ;;
		*) echo "unknown argument: $arg (this script takes only --fast)" >&2; exit 2 ;;
	esac
done

CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
TABLE="AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"
REGISTER="AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs"
CONF="AgentServer/AgentServer/Conf.cs"
CONN="AgentServer/AgentServer.Network.Connection/ClientConnection.cs"
OPCODES="AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs"
GENERATOR="tools/gen_r187237_opcode_table.js"
AUTHORITY="tools/approved_activation_set.js"
DRYRUN="tools/scratch_activation_dryrun.js"
VALIDATOR="tools/activation_validate.js"
CONTROLS="tools/run_increment25_mutation_controls.sh"
DRYRUN_SH="tools/run_increment25_scratch_dryrun.sh"
OUT="${INC25_VALIDATION_ARTIFACT:-reports/Task12/Task13/Task13_Increment25_Validation.md}"
TMP="${TEMP:-/tmp}"
RECORD="$TMP/increment25_validation_record.json"
SUITES="$TMP/increment25_validation_suites.json"
SUITES_JSONL="$SUITES.lines"
SCRATCH="$TMP/increment25_validation_scratch_table.cs"
LOG_SHIPPED="$TMP/increment25_validation_probe_shipped.txt"
LOG_SCRATCH="$TMP/increment25_validation_probe_scratch.txt"
EXE_SHIPPED="$TMP/increment25_validation_probe_shipped.exe"
EXE_SCRATCH="$TMP/increment25_validation_probe_scratch.exe"

# The files whose bytes this run must not change. The first three are what a later activation edits, so
# hashing them here is also what makes this artifact a "before" record; the last four are cited as
# evidence (V8 reads two of them, the probe reads the authority) and must be provably untouched.
GUARDED=("$TABLE" "$REGISTER" "$CONF" "$CONN" "$OPCODES" "$GENERATOR" "$AUTHORITY" "$DRYRUN" "$VALIDATOR")

# Everything the probe compiles except the table it is pointed at. This list has to agree with the one in
# $DRYRUN_SH, which compiles the same probe for the same reasons; step 0 proves they agree instead of
# trusting that whoever edited one remembered the other.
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

sha() { sha256sum "$1" | cut -d' ' -f1; }

if [ ! -x "$CSC" ]; then
	echo "csc.exe not found at: $CSC" >&2
	echo "Install VS Build Tools with the Roslyn compiler, or edit CSC in this script." >&2
	exit 127
fi

echo "=== step 0: preflight — the tree is describable, the probe sources agree, the guard hashes are taken"
if ! STATE_LINE="$(node "$AUTHORITY")"; then
	echo "$STATE_LINE"
	echo "PREFLIGHT FAILED: $AUTHORITY cannot describe this tree, so no validation below would mean anything." >&2
	exit 1
fi
echo "$STATE_LINE"
# This runner deletes $OUT before writing it, and the report has to quote a BEFORE and an AFTER of the same
# ten validations. A record sitting at that path that describes a different activation state from this
# tree is the before-half of such a pair — the one thing a re-run cannot reproduce, because the bytes it
# fingerprinted are gone. So the run stops here instead of destroying it.
NOW_STATE="$(printf '%s\n' "$STATE_LINE" | head -1 | sed -E 's/^approved_activation_set: //')"
if [ -f "$OUT" ]; then
	OUT_STATE="$(sed -nE 's/^- Authorization state read from the shipped bytes: \*\*([A-Z_]+)\*\*(.*)/\1\2/p' "$OUT" | head -1)"
	if [ -n "$OUT_STATE" ] && [ "$OUT_STATE" != "$NOW_STATE" ]; then
		echo "PREFLIGHT FAILED: $OUT is the record of a $OUT_STATE tree and this tree is $NOW_STATE." >&2
		echo "That file is evidence of section 2 and regenerating it here would overwrite it. Re-run pointed at" >&2
		echo "a new path, e.g. INC25_VALIDATION_ARTIFACT=reports/Task12/Task13/Task13_Increment26_Validation.md bash $0" >&2
		exit 1
	fi
fi
OTHER_SOURCES="$(sed -n '/^PROBE_SOURCES=(/,/^)/p' "$DRYRUN_SH" | grep -oE '[A-Za-z0-9_./-]+\.cs' | sort)"
MINE="$(printf '%s\n' "${PROBE_SOURCES[@]}" | sort)"
if [ "$OTHER_SOURCES" != "$MINE" ]; then
	echo "PREFLIGHT FAILED: the probe source list drifted from the one in $DRYRUN_SH:" >&2
	diff <(printf '%s\n' "$MINE") <(printf '%s\n' "$OTHER_SOURCES") >&2 || true
	exit 1
fi
printf 'probe compile list agrees with %s (%d sources + the table under test)\n' "$DRYRUN_SH" "${#PROBE_SOURCES[@]}"
for f in "${GUARDED[@]}"; do
	[ -f "$f" ] || { echo "PREFLIGHT FAILED: guarded input is missing: $f" >&2; exit 1; }
done
BEFORE=()
for f in "${GUARDED[@]}"; do BEFORE+=("$(sha "$f")	$f"); done
printf 'guarded sha256 taken on %d file(s)\n' "${#BEFORE[@]}"
# A transcript left over from an earlier run would otherwise be read as if this run produced it.
rm -f "$RECORD" "$SUITES" "$SUITES_JSONL" "$SCRATCH" "$LOG_SHIPPED" "$LOG_SCRATCH" "$EXE_SHIPPED" "$EXE_SCRATCH" "$OUT"
: > "$SUITES_JSONL"

run_suite() { # <name> <command...> — records the verdict, never stops the run
	local name="$1"; shift
	local log rc=0 footer
	log="$TMP/increment25_validation_suite_$(printf '%s' "$name" | tr -c 'A-Za-z0-9' '_').log"
	"$@" > "$log" 2>&1 || rc=$?
	footer="$(grep -v '^[[:space:]]*$' "$log" | tail -1 | tr -d '\r')"
	NAME="$name" EXIT="$rc" FOOTER="$footer" SUITES_JSONL="$SUITES_JSONL" node -e \
		'const fs=require("fs");fs.appendFileSync(process.env.SUITES_JSONL,JSON.stringify({name:process.env.NAME,exit:Number(process.env.EXIT),footer:process.env.FOOTER})+"\n")'
	if [ "$rc" -eq 0 ]; then
		printf '  green  %-34s %s\n' "$name" "$footer"
	else
		printf '  RED    %-34s exit %s — %s\n' "$name" "$rc" "$footer"
		tail -12 "$log" | sed 's/^/           /'
	fi
}

echo
echo "=== step 1: the suites section 2.4 asks for"
run_suite authorization-module node tools/tests/approved_activation_set_acceptance.js
run_suite dry-run-instrument node tools/tests/scratch_activation_dryrun_acceptance.js
run_suite approval-carryover node tools/tests/opcode_table_approval_carryover_acceptance.js
run_suite lobby-burst-replay node tools/tests/lobby_burst_replay_acceptance.js
run_suite lobby-reply-side node tools/tests/lobby_reply_side_acceptance.js
run_suite citation-integrity node tools/tests/citation_integrity_acceptance.js
if [ "$FAST" = 1 ]; then
	echo "  SKIPPED Increment 25 mutation controls (--fast): this artifact records six suites, not seven"
else
	run_suite mutation-controls bash "$CONTROLS"
fi
S="$SUITES" node -e 'const fs=require("fs");const p=process.env.S;const a=fs.readFileSync(p+".lines","utf8").trim().split("\n").filter(Boolean).map(JSON.parse);fs.writeFileSync(p,JSON.stringify(a,null,1)+"\n");console.log(`  ${a.length} suite verdicts recorded (${a.filter(x=>x.exit===0).length} green) -> ${p}`)'

echo
echo "=== step 2: the 12 generator scenarios, and the scratch table the generator carried for S9"
node "$DRYRUN" --json --emit-scratch "$SCRATCH" > "$RECORD"
node -e '
const fs=require("fs");
const r=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
const s=r.scenarios;
const bad=s.filter(x=>!x.matched);
console.log(`  ${s.length} scenarios: ${s.filter(x=>x.verdict==="carry").length} carried, ${s.filter(x=>x.verdict==="refuse").length} refused, ${bad.length} not matching their own expectation`);
if (bad.length) { console.log("  MISMATCH: "+bad.map(x=>x.id).join(", ")); process.exit(1); }
console.log(`  baseline state ${r.baseline.verdict}`);
' "$RECORD"
if [ ! -s "$SCRATCH" ]; then
	echo "step 2 produced no carried scratch table, so scratch-mode probe compilation has nothing to prove" >&2
	exit 1
fi
grep -n 'ApprovedRxEntries = new List' "$SCRATCH" | cut -c1-140

run_probe() { # <table> <exe> <mode> <log>
	local table="$1" exe="$2" mode="$3" log="$4" compile
	compile="$("$CSC" -nologo -target:exe -out:"$exe" "${PROBE_SOURCES[@]}" "$table" 2>&1 | grep -v '^[[:space:]]*$' || true)"
	if [ -n "$compile" ]; then echo "COMPILE OUTPUT ($mode):"; echo "$compile"; fi
	if [ ! -f "$exe" ]; then echo "probe did not compile in $mode mode" >&2; return 1; fi
	if ! "$exe" "$mode" > "$log"; then
		echo "probe ($mode) exited non-zero; failing lines:" >&2
		grep -E '^FAIL' "$log" | head -20 >&2 || tail -5 "$log" >&2
		return 1
	fi
	if grep -q '^FAIL' "$log"; then
		echo "probe ($mode) printed a FAIL line:" >&2
		grep '^FAIL' "$log" >&2
		return 1
	fi
	grep -E 'ACTIVATION PROBE \('"$mode"'\)' "$log" | tail -1
}

echo
echo "=== step 3a: compile + run the probe against the SHIPPED table"
run_probe "$TABLE" "$EXE_SHIPPED" shipped "$LOG_SHIPPED"
echo "=== step 3b: compile + run the same probe against the CARRIED scratch table"
run_probe "$SCRATCH" "$EXE_SCRATCH" scratch "$LOG_SCRATCH"

echo
echo "=== step 4: the ten validations, rendered from the evidence above"
set +e
node "$VALIDATOR" --probe "$LOG_SHIPPED" --probe-scratch "$LOG_SCRATCH" \
	--suites "$SUITES" --record "$RECORD" --out "$OUT"
VALIDATOR_RC=$?
set -e

echo
echo "=== step 5: prove nothing moved"
AFTER_OK=1
for e in "${BEFORE[@]}"; do
	hash="${e%%	*}"; f="${e#*	}"
	if [ ! -f "$f" ] || [ "$(sha "$f")" != "$hash" ]; then echo "DRIFT: $f" >&2; AFTER_OK=0; fi
done
if [ "$AFTER_OK" -ne 1 ]; then
	echo "REPOSITORY DRIFTED during this run — the validations above are not evidence about a tree that" >&2
	echo "still exists. Nothing here was authorized to change a shipped file; investigate before re-running." >&2
	exit 1
fi
rm -f "$SCRATCH" "$EXE_SHIPPED" "$EXE_SCRATCH"
echo "all ${#BEFORE[@]} guarded files byte-identical; scratch table and probe exes removed"
[ -s "$OUT" ] || { echo "the validator wrote no artifact at $OUT" >&2; exit 1; }
wc -c "$OUT"
exit "$VALIDATOR_RC"

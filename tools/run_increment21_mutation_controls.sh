#!/usr/bin/env bash
# Task 13 Increment 21 — mutation controls for the approval-list carry-over generator and the
# login->lobby activation rehearsal.
#
# A green acceptance run only proves a suite agrees with the files it reads. These controls prove the two
# Increment 21 suites agree with the SHIPPED CODE and the SHIPPED CAPTURE, and they are the evidence that
# the checks bite rather than decorate:
#
#   Part 1 breaks one rule of tools/gen_r187237_opcode_table.js at a time in a scratch copy and requires the
#          carry-over suite to go red. Control G1 is the pre-Increment-21 defect itself — hard-emitting both
#          approval lists empty — because that is the bug this increment fixed, and a suite that stays green
#          while the generator silently discards an activation would be worse than no suite at all. The
#          generator copy runs inside a mirror whose csv/ and Opcodes.cs are byte-copies of the real inputs,
#          so it computes the same 738-row manifest and only the carry-over logic differs.
#   Part 2 breaks one shipped fact under the rehearsal's own authorities — the descriptor register, the
#          capture artifact, Conf, the generated table, the dispatcher text — inside a mirror and requires
#          the rehearsal to go red.
#
# The repository is never modified: mutations land only in a mirror or a scratch copy, every mutated file is
# restored from its own pristine copy after its control, and all inputs are re-hashed at the end; a drifted
# hash fails the run.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry to the
# shipped table or grants an activation permission.
#
# Usage: bash tools/run_increment21_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i21_mutations.$$"
REPO="$WORK/repo"
GENDIR="$WORK/gen"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
CONF=AgentServer/AgentServer/Conf.cs
CSV=csv/archive/R187237/trgame_unpacked_opcode.csv
ENUM="$OP/Opcodes.cs"
REGISTER="$OP/LoginPathRegister.cs"
MANIFEST="$OP/R187237OpcodeTable.cs"
JSUITE=tools/tests/opcode_table_approval_carryover_acceptance.js
CSUITE=tools/tests/LoginLobbyActivationRehearsal.cs
CAPTURE=reports/Task12/evidence/capture_records.tsv
GEN=tools/gen_r187237_opcode_table.js

# Compiled: the shipped code the rehearsal's arithmetic rests on. Text-only: what only a live connection can
# show, read as source by the suite — the dispatcher, whose case labels and handler lines it cites.
COMPILED=("$CONF" "$ENUM" "$OP/ProtocolEvidence.cs" "$OP/ProtocolMappingDescriptor.cs" "$REGISTER"
	"$OP/OpcodeRxResolver.cs" "$OP/OpcodeTxResolver.cs" "$MANIFEST" "$OP/ProtocolProfile.cs" "$OP/BroadTestMappingSet.cs")
TEXT_ONLY=("$CONN")
ALL=("${COMPILED[@]}" "$TEXT_ONLY" "$CSUITE" tools/tests/AuthorizationArgs.cs tools/approved_activation_set.js "$CAPTURE" "$GEN" "$JSUITE")

sha() { sha256sum "$1" | cut -d' ' -f1; }

rm -rf "$WORK"
mkdir -p "$REPO/tools/tests" "$REPO/reports/Task12/evidence" "$REPO/bin" "$GENDIR/tools" "$GENDIR/csv/archive/R187237" \
	"$GENDIR/AgentServer/AgentServer.Structuring.Opcode"
cp -a AgentServer "$REPO/AgentServer"
cp -f "$CAPTURE" "$REPO/$CAPTURE"
cp -f "$CSUITE" "$REPO/$CSUITE"
# Since Increment 24 the rehearsal reads the authorization through the generated AuthorizationArgs header,
# so the mirror has to compile that file too — a controls run that cannot build proves nothing about
# whether its assertions bite.
cp -f tools/tests/AuthorizationArgs.cs "$REPO/tools/tests/AuthorizationArgs.cs"
cp -f tools/approved_activation_set.js "$REPO/tools/approved_activation_set.js"
cp -f "$GEN" "$GENDIR/$GEN"
cp -f "$CSV" "$GENDIR/$CSV"
cp -f "$ENUM" "$GENDIR/$ENUM"
[ -f bin/settings.ini ] && cp -f bin/settings.ini "$REPO/bin/settings.ini"

# The scratch directory is named after this process, and both mirrors are verified before they are trusted:
# a tree left over from an interrupted or concurrent run would otherwise be mutated and read as if it were
# the shipped code, and a baseline that goes green for the wrong reason is worse than one that fails.
for pair in "$CONN:$REPO/$CONN" "$CSUITE:$REPO/$CSUITE" tools/tests/AuthorizationArgs.cs:"$REPO/tools/tests/AuthorizationArgs.cs" \
	tools/approved_activation_set.js:"$REPO/tools/approved_activation_set.js" \
	"$CAPTURE:$REPO/$CAPTURE" "$ENUM:$REPO/$ENUM" \
	"$MANIFEST:$REPO/$MANIFEST" "$GEN:$GENDIR/$GEN" "$CSV:$GENDIR/$CSV" "$ENUM:$GENDIR/$ENUM"; do
	src="${pair%%:*}"; dst="${pair#*:}"
	if ! cmp -s "$src" "$dst"; then
		echo "MIRROR REJECTED: $dst is not an exact copy of $src, so no control result read from it is evidence" >&2
		exit 1
	fi
done

BEFORE=()
for f in "${ALL[@]}" "$CSV" bin/settings.ini; do
	[ -f "$f" ] && BEFORE+=("$(sha "$f")	$f")
done
# Taken once from the untouched mirror and then frozen for every control: the rehearsal compares shipped
# behaviour with the authorization, so re-deriving the flags from a mutated copy would move the yardstick
# along with the thing being measured.
FLAGS="$(cd "$REPO" && node tools/approved_activation_set.js --flags)"
if [ -z "$FLAGS" ]; then
	echo "MIRROR REJECTED: the authorization module produced no flags inside the mirror, so every suite run would fail closed for the wrong reason" >&2
	exit 1
fi

results=()
# A rejected sed program truncates its redirect target, which would read as a mutation that changed the file
# but tested no shipped fact at all. So mutate into a side file, require sed to succeed, to leave content and
# to actually change something, and only then move it into place.
apply_mutation () { # <label> <sed-program> <target-path> -> 0 on a usable mutation
	local label="$1" expr="$2" rel="$3"
	cp -f "$rel" "$rel.orig"
	if ! sed -E "$expr" "$rel.orig" > "$rel.mut" 2>"$WORK/$label.sed.log"; then
		results+=("FAIL $label: sed rejected the program: $(tr '\n' ' ' < "$WORK/$label.sed.log" | cut -c1-120)")
		rm -f "$rel.mut"; return 1
	fi
	if [ ! -s "$rel.mut" ]; then
		results+=("FAIL $label: the mutation left the target empty, so it tested nothing"); rm -f "$rel.mut"; return 1
	fi
	if cmp -s "$rel" "$rel.mut"; then
		results+=("FAIL $label: the mutation changed nothing, so its program matched no shipped text"); rm -f "$rel.mut"; return 1
	fi
	mv -f "$rel.mut" "$rel"
	return 0
}
restore_mutation () { cp -f "$1.orig" "$1"; rm -f "$1.orig"; }

run_js () { # <mutated-target> — the carry-over suite against the mirrored generator copy
	local log="$WORK/js.$1.out"
	I21_GENERATOR="$GENDIR/$GEN" "$NODE" "$JSUITE" > "$log" 2>&1
	local rc=$?
	if [ $rc -ne 0 ] && grep -aq 'SyntaxError\|Cannot find module\|ReferenceError' "$log"; then
		echo "  (the mutated generator broke the harness itself, not an assertion — see $log)" >&2
		return 3
	fi
	return $rc
}

BASE_EXE="$WORK/base.exe"
run_baseline () { # build once, run once, from the mirror root
	local args=() f
	for f in "${COMPILED[@]}"; do args+=("$REPO/$f"); done
	args+=("$REPO/$CSUITE" "$REPO/tools/tests/AuthorizationArgs.cs")
	"$CSC" -nologo -target:exe "-out:$BASE_EXE" "${args[@]}" > "$WORK/build.log" 2>&1 || return 3
	(cd "$REPO" && "$BASE_EXE" $FLAGS) > "$WORK/base.run.log" 2>&1
}
run_cs () { # <label> — rebuild the mirror suite, then run it from the mirror root
	local label="$1" exe="$WORK/$label.exe" args=() f
	for f in "${COMPILED[@]}"; do args+=("$REPO/$f"); done
	args+=("$REPO/$CSUITE" "$REPO/tools/tests/AuthorizationArgs.cs")
	if ! "$CSC" -nologo -target:exe "-out:$exe" "${args[@]}" > "$WORK/$label.build.log" 2>&1; then
		echo "  (the mirror did not compile: see $WORK/$label.build.log)" >&2
		return 3
	fi
	(cd "$REPO" && "$exe" $FLAGS) > "$WORK/$label.run.log" 2>&1
}

expect_red () { # <label> <sed-program> <target> <runner> [what-should-go-red]
	local label="$1" expr="$2" rel="$3" runner="$4" want="${5:-}" rc
	# Declared separately: a `local` list whose later word expands an earlier one of the same statement is
	# evaluated before that name exists, which `set -u` turns into an unbound-variable abort.
	local log="$WORK/$label.run.log"
	if ! apply_mutation "$label" "$expr" "$rel"; then return; fi
	"$runner" "$label" > "$log" 2>&1; rc=$?
	if [ $rc -eq 3 ]; then
		results+=("FAIL $label: the harness itself broke, which proves nothing about the assertion")
	elif [ $rc -eq 0 ]; then
		results+=("FAIL $label: the suite stayed GREEN, so the check it targets is decorative${want:+ ($want)}")
	else
		results+=("ok   $label: suite went red as required${want:+, on $want}")
	fi
	restore_mutation "$rel"
}

echo "=== positive controls: both harnesses green with nothing mutated"
if ! I21_GENERATOR="$GENDIR/$GEN" "$NODE" "$JSUITE" > "$WORK/js.base.log" 2>&1; then
	echo "GENERATOR BASELINE SHOULD HAVE PASSED"; tail -25 "$WORK/js.base.log"; exit 1
fi
echo "carry-over suite against the mirrored generator: $(grep -a 'checks passed' "$WORK/js.base.log")"
if ! run_baseline; then
	rc=$?
	# Two different failures used to print the same sentence here, which sent a reader hunting for a
	# compiler error that did not exist; the return code says which stage actually broke.
	if [ "$rc" = 3 ]; then echo "MIRROR BUILD FAILED"; tail -25 "$WORK/build.log"; else
		echo "REHEARSAL BASELINE SHOULD HAVE PASSED"; tail -25 "$WORK/base.run.log"; fi
	exit 1
fi
echo "rehearsal mirror baseline: green ($(grep -ac '^PASS' "$WORK/base.run.log") PASS lines)"

echo
echo "=== Part 1: the generator's own rules, one at a time"
expect_red "G1-hard-emit-empty-approval-lists" \
	'/ApprovedRxEntries = /s/\$\{rx\.initializer\};/new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/; /ApprovedTxEntries = /s/\$\{tx\.initializer\};/new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/' \
	"$GENDIR/$GEN" run_js "the pre-Increment-21 defect: an activation is discarded silently"
expect_red "G2-never-read-the-existing-target" \
	'/if \(fs\.existsSync\(target\)\)/s/fs\.existsSync\(target\)/false/' \
	"$GENDIR/$GEN" run_js
expect_red "G3-ignore-semantic-problems" \
	'/if \(problems\.length\) throw new CarryOverError/s/problems\.length/false/' \
	"$GENDIR/$GEN" run_js "the ambiguity, chain and domain refusals"
expect_red "G4-drop-the-ushort-domain-check" \
	'/p\.key > 65535/s/.*/if (false) {/' \
	"$GENDIR/$GEN" run_js "the out-of-domain refusals"
expect_red "G5-drop-the-literal-count-check" \
	'/pairs\.length !== declared/s/.*/if (false) {/' \
	"$GENDIR/$GEN" run_js "the unparsable-operand refusal"
expect_red "G6-drop-the-initializer-shape-check" \
	'/\.test\(initializer\)/s/.*/if (false) {/' \
	"$GENDIR/$GEN" run_js "the initializer-shape refusal"
expect_red "G7-drop-the-declaration-boundary-check" \
	'/DECLARATION_SHAPE\.test\(initializer\)/s/.*/if (false) {/' \
	"$GENDIR/$GEN" run_js
expect_red "G8-accept-a-missing-declaration" \
	'/if \(at < 0\)/s/.*/if (false) {/' \
	"$GENDIR/$GEN" run_js "the deleted-declaration refusal"
expect_red "G9-silence-the-absent-target-warning" \
	's/console\.log\("WARNING /console.log("HIDDEN /g' \
	"$GENDIR/$GEN" run_js "the two WARNING lines"
expect_red "G10-read-the-manifest-in-one-orientation-only" \
	'/const inManifest = direction/s/direction === "RX"/true/' \
	"$GENDIR/$GEN" run_js "the TX direction of the manifest lookup"

echo
# R3, R6 and R7 originally broke dormancy text ("activationPermission: false", "the gate closed", "the
# list empty") that the owner's Increment 24 authorization removed from the tree. Each keeps its defect
# class and now breaks the armed state instead: a descriptor that claims permission without asking the
# authorization, a gate closed over lists still armed with it, an approved pair missing from the shipped
# list. A program that matches nothing is reported as a failed control, never as a passed one.
echo "=== Part 2: the shipped facts the rehearsal reads, one at a time"
expect_red "R1-register-858-target-moved" \
	'/Rx\(858, 653,/s/653,/654,/' \
	"$REPO/$REGISTER" run_cs "C07 and the 858 line of D03"
expect_red "R2-register-858-evidence-demoted-to-conflict" \
	'/Rx\(858, 653,/s/EvidenceClass\.SourceVerified/EvidenceClass.Conflict/' \
	"$REPO/$REGISTER" run_cs "C05, D01 and the TX rehearsal that depends on it"
expect_red "R3-register-descriptor-ignores-the-authorization" \
	'/ProtocolDirection.Rx/s/activationPermission: IsOwnerApproved\(ProtocolDirection\.Rx, raw, logical\)/activationPermission: true/' \
	"$REPO/$REGISTER" run_cs "C02 and the descriptor half of G05"
expect_red "R4-capture-stall-shortened" \
	's/05:32:14\.510/05:32:04.610/' \
	"$REPO/$CAPTURE" run_cs "A07, A07b and A10"
expect_red "R5-capture-request-renumbered" \
	's/(^|\t)858(\t|$)/\1900\2/' \
	"$REPO/$CAPTURE" run_cs "A02, A05 and A10"
expect_red "R6-conf-rx-gate-closed-over-armed-lists" \
	's/public static bool EnableRxTranslation = true;/public static bool EnableRxTranslation = false;/' \
	"$REPO/$CONF" run_cs "B02"
expect_red "R7-table-approval-list-loses-an-approved-pair" \
	's/new KeyValuePair<ushort, ushort>\(858, 653\), //' \
	"$REPO/$MANIFEST" run_cs "B01, B03 and G01"
expect_red "R8-dispatcher-label-deleted" \
	'/case Opcodes\.eServer_GetGameOption:/d' \
	"$REPO/$CONN" run_cs "B04, C09 and the 858 line of D03"

echo
echo "=== results"
for r in "${results[@]}"; do echo "$r"; done
FAILED_CONTROLS=$(printf '%s\n' "${results[@]}" | grep -c '^FAIL')

AFTER_OK=1
for e in "${BEFORE[@]}"; do
	hash="${e%%	*}"; f="${e#*	}"
	if [ ! -f "$f" ] || [ "$(sha "$f")" != "$hash" ]; then echo "DRIFT: $f" >&2; AFTER_OK=0; fi
done
rm -rf "$WORK"
if [ "$AFTER_OK" -ne 1 ]; then
	echo "REPOSITORY DRIFTED during the control run — the results above are not evidence" >&2
	exit 1
fi
echo "repository unchanged: ${#BEFORE[@]} tracked input hashes identical after the run"
if [ "${FAILED_CONTROLS:-0}" -ne 0 ]; then
	echo "MUTATION CONTROLS FAILED: $FAILED_CONTROLS of ${#results[@]}"
	exit 1
fi
echo "MUTATION CONTROLS PASSED: ${#results[@]} controls, every one of them able to make its suite red"

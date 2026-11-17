#!/usr/bin/env bash
# Task 13 Increment 22 — mutation controls for the lobby-burst replay register and the scratch
# activation dry-run.
#
# A green acceptance run only proves a suite agrees with the files it reads. These controls prove the two
# Increment 22 suites agree with the SHIPPED INSTRUMENTS, and they are the evidence that each check bites
# rather than decorates. Three kinds of breakage are simulated, in a mirror copy of the tree:
#
#   Part 1  break one rule of tools/gen_lobby_burst_replay.js at a time and require
#           tools/tests/lobby_burst_replay_acceptance.js to go red. P1 and P2 are the two instrument
#           defects this increment actually found and fixed (fall-through attribution and the per-file
#           serializer index), so their controls are reproductions of real bugs, not straw men.
#   Part 2  break one shipped authority the register reads — a dispatcher label, an approval list, a
#           translation gate, a serializer opcode — and require the same suite to go red. A register that
#           still matches after its authority moved is not derived from that authority.
#   Part 3  break one rule of tools/gen_r187237_opcode_table.js (the guard the owner packet leans on) or
#           one guard of tools/scratch_activation_dryrun.js, and require
#           tools/tests/scratch_activation_dryrun_acceptance.js to go red.
#   Part 4  break one claim in a committed Increment 22 artifact, including a claim that agrees with the
#           other instrument, and require the suite that cross-checks it to go red.
#
# SUPERSEDED FOR PART 4 (Increment 24). tools/tests/scratch_activation_dryrun_acceptance.js now reviews
# the INCREMENT 24 artifact and the four-RX/two-TX authorization. Most Part-3 controls (X1-X8) still
# bite, because they mutate the generator and the dry-run tool, which are live instruments; and Y1-Y2
# still bite, because the Increment 24 suite still cross-checks the replay register (C01) and the replay
# tool's TX reply set (C02). What no longer bites is X9, whose anchor text was the preflight's empty-list
# sentence that Increment 24 replaced with an authorization question, and the four controls that mutate
# the Increment 22 dry-run markdown itself (Y3 digest, Y4 source hash, Y5 probe count, Y6 §2 heading):
# that artifact is frozen evidence, not a live authority, so those controls now report "the suite stayed
# GREEN" or "changed nothing" — a true statement about a stale coupling rather than a false one about a
# decorative check. Their replacements, against the Increment 24 artifact and the authorization module,
# are in tools/run_increment24_mutation_controls.sh. Parts 1 and 2 here stay live: the replay register's
# own rules are controlled nowhere else.
#
# The repository is never modified: every mutation lands inside a mirror at $TEMP, every mutated file is
# restored from its own pristine copy after its control, and the real inputs are re-hashed at the end — a
# drifted hash fails the run and invalidates the results above it. The mirror itself is byte-verified
# against the originals before any control runs, because a baseline that goes green for the wrong reason
# is worse than one that fails.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a production translation gate, adds an approval entry
# to the shipped table or grants an activation permission.
#
# Usage: bash tools/run_increment22_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i22_mutations.$$"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
CONF=AgentServer/AgentServer/Conf.cs
MANIFEST="$OP/R187237OpcodeTable.cs"
TABLEGEN=tools/gen_r187237_opcode_table.js
REPLAYGEN=tools/gen_lobby_burst_replay.js
DRYRUNTOOL=tools/scratch_activation_dryrun.js
REPLAYSUITE=tools/tests/lobby_burst_replay_acceptance.js
DRYRUNSUITE=tools/tests/scratch_activation_dryrun_acceptance.js
REPLAY_TSV=reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv
# Task 14.7 re-point: the scratch dry-run packet moved from the Increment 22 filename to Increment 24 and
# then to Increment 25, and the suite (tools/tests/scratch_activation_dryrun_acceptance.js, COMMITTED) has
# read the Increment 25 file all along. The four Part 4 controls below still mutated the 22-named file, so
# they mutated an artifact no check reads — which is exactly why they read GREEN against C04/C05/E04/E02 and
# proved nothing. The path now names the file the suite actually opens, and the read-only prior packet the
# same suite re-derives its growth term from is guarded too.
DRYRUN_MD=reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md
DRYRUN_PRIOR=reports/Task12/Task13/Task13_Increment24_ScratchActivationDryRun.md
CAPTURE=reports/Task12/evidence/capture_records.tsv

# Everything both suites read, and every instrument they drive.
MIRRORED=("$REPLAYGEN" "$DRYRUNTOOL" "$TABLEGEN" "$REPLAYSUITE" "$DRYRUNSUITE" "$REPLAY_TSV" "$DRYRUN_MD" "$DRYRUN_PRIOR")
# The real files the run must leave untouched.
GUARDED=("$MANIFEST" "$OP/LoginPathRegister.cs" "$OP/Opcodes.cs" "$CONN" "$CONF"
	"$REPLAYGEN" "$DRYRUNTOOL" "$TABLEGEN" "$REPLAYSUITE" "$DRYRUNSUITE" "$REPLAY_TSV" "$DRYRUN_MD" "$DRYRUN_PRIOR" "$CAPTURE")

sha() { sha256sum "$1" | cut -d' ' -f1; }

rm -rf "$WORK"
mkdir -p "$REPO"
cp -a AgentServer csv reports tools "$REPO/"

for rel in "${MIRRORED[@]}" "$MANIFEST" "$CONN" "$CONF" "$CAPTURE"; do
	if ! cmp -s "$rel" "$REPO/$rel"; then
		echo "MIRROR REJECTED: $REPO/$rel is not an exact copy of $rel, so no control result read from it is evidence" >&2
		exit 1
	fi
done
echo "mirror verified: ${#MIRRORED[@]} instruments and $((${#GUARDED[@]} - ${#MIRRORED[@]})) authorities are byte-copies"

BEFORE=()
for f in "${GUARDED[@]}"; do
	[ -f "$f" ] && BEFORE+=("$(sha "$f")	$f")
done

results=()
# A rejected sed program truncates its redirect target, which would read as a mutation that changed the
# file but tested no shipped fact at all. So mutate into a side file, require sed to succeed, to leave
# content and to actually change something, and only then move it into place.
apply_mutation () { # <label> <sed-program> <target-path> -> 0 on a usable mutation
	local label="$1" expr="$2" rel="$3"
	cp -f "$rel" "$rel.orig"
	if ! sed -E "$expr" "$rel.orig" > "$rel.mut" 2>"$WORK/$label.sed.log"; then
		results+=("FAIL $label: sed rejected the program: $(tr '\n' ' ' < "$WORK/$label.sed.log" | cut -c1-140)")
		rm -f "$rel.mut" "$rel.orig"; return 1
	fi
	if [ ! -s "$rel.mut" ]; then
		results+=("FAIL $label: the mutation left the target empty, so it tested nothing")
		rm -f "$rel.mut" "$rel.orig"; return 1
	fi
	if cmp -s "$rel" "$rel.mut"; then
		results+=("FAIL $label: the mutation changed nothing, so its program matched no shipped text")
		rm -f "$rel.mut" "$rel.orig"; return 1
	fi
	mv -f "$rel.mut" "$rel"
	return 0
}
restore_mutation () { cp -f "$1.orig" "$1"; rm -f "$1.orig"; }

run_replay () { "$NODE" "$REPO/$REPLAYSUITE" > "$WORK/$1.run.log" 2>&1; }
run_dryrun () { "$NODE" "$REPO/$DRYRUNSUITE" > "$WORK/$1.run.log" 2>&1; }

# A real assertion failure always ends with the "N/M checks passed" summary; a run that dies without it
# broke the harness (a mutated generator that throws takes its suite down with it) and proves nothing.
classify () { # <rc> <log> -> 0 green, 1 red on assertions, 3 harness break
	local rc="$1" log="$2"
	if [ "$rc" -eq 0 ]; then return 0; fi
	if grep -aq 'checks passed' "$log"; then return 1; fi
	return 3
}

expect_red () { # <label> <sed-program> <target> <runner> <check-id> <what-should-go-red>
	local label="$1" expr="$2" rel="$3" runner="$4" want="$5" why="${6:-}" rc
	local log="$WORK/$label.run.log"
	if ! apply_mutation "$label" "$expr" "$rel"; then return; fi
	"$runner" "$label"; rc=$?
	classify "$rc" "$log"; rc=$?
	if [ $rc -eq 3 ]; then
		results+=("FAIL $label: the harness itself broke, which proves nothing about the assertion")
	elif [ $rc -eq 0 ]; then
		results+=("FAIL $label: the suite stayed GREEN, so $want is decorative${why:+ ($why)}")
	elif ! grep -aq "^FAIL  $want " "$log"; then
		results+=("FAIL $label: the suite went red, but not on $want (failed: $(grep -a '^FAIL' "$log" | cut -c7-24 | tr '\n' ' '))")
	else
		results+=("ok   $label: red on $want as required${why:+, which is $why}")
	fi
	restore_mutation "$rel"
}

echo "=== positive controls: both suites green in the mirror with nothing mutated"
if ! "$NODE" "$REPO/$REPLAYSUITE" > "$WORK/base.replay.log" 2>&1; then
	echo "REPLAY BASELINE SHOULD HAVE PASSED IN THE MIRROR"; tail -25 "$WORK/base.replay.log"; exit 1
fi
echo "replay suite in the mirror: $(grep -a 'checks passed' "$WORK/base.replay.log")"
if ! "$NODE" "$REPO/$DRYRUNSUITE" > "$WORK/base.dryrun.log" 2>&1; then
	echo "DRY-RUN BASELINE SHOULD HAVE PASSED IN THE MIRROR"; tail -25 "$WORK/base.dryrun.log"; exit 1
fi
echo "dry-run suite in the mirror: $(grep -a 'checks passed' "$WORK/base.dryrun.log")"

echo
echo "=== Part 1: the replay instrument's own rules, one at a time"
expect_red "P1-share-no-fall-through-bodies" \
	'/const onlySpacing = text =>/s/.*/const onlySpacing = () => false;/' \
	"$REPO/$REPLAYGEN" run_replay E03 \
	"the defect this increment fixed: case eServer_LOG_OUT_REQ losing the PackedLogout reply"
expect_red "P2-serializer-index-over-the-whole-file" \
	's|const body = braceMatch\(.*|const body = src.slice(m.index);|' \
	"$REPO/$REPLAYGEN" run_replay E04 \
	"the other defect fixed here: a packed-ack shim credited with a neighbour class's opcode"
expect_red "P3-stop-reporting-the-tx-bypass" \
	's/if \(!op\.name\) [{]/if (false) {/' \
	"$REPO/$REPLAYGEN" run_replay C06 \
	"the shim's caller-supplied wire, which no TX activation can change"
expect_red "P4-put-divination-in-the-candidate-set" \
	"s|[{] logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' [}]|{ logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' },\\n  { logical: 71, raw: 914, purpose: 'DIVINATION' }|" \
	"$REPO/$REPLAYGEN" run_replay B04 \
	"MASTER TASK section 1's exclusion of 71 -> 914"
expect_red "P5-count-every-direction-not-just-client-to-server" \
	"s/!== 'C->S'/=== 'C->S'/" \
	"$REPO/$REPLAYGEN" run_replay A02 \
	"the register's basis: the wires the client actually sent"
expect_red "P6-judge-today-on-the-raw-basis-ignoring-the-approvals" \
	's/const todayWire = approvedTarget === undefined \? wire : approvedTarget;/const todayWire = wire;/' \
	"$REPO/$REPLAYGEN" run_replay C02 \
	"the basis each row is judged on, which is the whole point of an armed tree"
expect_red "P7-drop-a-reason-code-push" \
	"/reasons\\.push\\('REPLY_TX_UNAPPROVED'\\)/d" \
	"$REPO/$REPLAYGEN" run_replay C08 \
	"a code the header vocabulary still promises"
expect_red "P8-report-a-dormancy-count-nobody-measured" \
	's/liveRx\.length} pair/liveRx.length + 3} pair/' \
	"$REPO/$REPLAYGEN" run_replay D01 \
	"the shipped runtime state the header claims to have read"
expect_red "P9-call-a-reshuffled-wire-an-identity" \
	's/mf\.every\(e => e\.raw === e\.logical\)/mf.every(e => true)/' \
	"$REPO/$REPLAYGEN" run_replay C03 \
	"the answered-today half of the accounting"

echo
echo "=== Part 2: the shipped authorities the register reads, one at a time"
expect_red "A1-dispatcher-label-deleted" \
	'/case Opcodes\.eServer_GAME_OPTION_SET_REQ:/d' \
	"$REPO/$CONN" run_replay E02 \
	"the artifact is stale the moment the dispatcher it describes moves"
expect_red "A2-production-rx-approval-list-drifted-from-the-authorized-set" \
	's/new KeyValuePair<ushort, ushort>\(217, 716\)/new KeyValuePair<ushort, ushort>(217, 717)/' \
	"$REPO/$MANIFEST" run_replay D01 \
	"the approval state the register states in its own header"
expect_red "A3-rx-translation-gate-closed-against-the-authorization" \
	's/public static bool EnableRxTranslation = true;/public static bool EnableRxTranslation = false;/' \
	"$REPO/$CONF" run_replay D02 \
	"the gate state every after_rx_* column assumes"
expect_red "A4-reply-serializer-stamps-another-opcode" \
	's/WriteOP\(Opcodes\.eServer_GET_AVATAR_ACK\)/WriteOP(Opcodes.eServer_GET_AVATAR_FAIL_ACK)/' \
	"$REPO/AgentServer/AgentServer.Packet.Send/GET_AVATAR_ACK.cs" run_replay E02 \
	"the reply the register attributes to the avatar handler"

echo
echo "=== Part 3: the table generator's guards and the dry-run tool's own honesty"
expect_red "X1-generator-ignores-semantic-problems" \
	'/if \(problems\.length\) throw new CarryOverError/s/problems\.length/false/' \
	"$REPO/$TABLEGEN" run_dryrun A03 \
	"the chain refusal that justifies excluding 71 -> 914"
expect_red "X2-generator-drops-the-ushort-domain-rule" \
	's/if \(p\.key > 65535 \|\| p\.value > 65535\) [{]/if (false) {/' \
	"$REPO/$TABLEGEN" run_dryrun A05 \
	"the out-of-domain refusal (S6)"
expect_red "X3-manifest-membership-becomes-a-refusal" \
	's/if \(!inManifest\) notes\.push/if (!inManifest) problems.push/' \
	"$REPO/$TABLEGEN" run_dryrun A04 \
	"the measured fact that 858 -> 653 costs a NOTE and not a refusal"
expect_red "X4-generator-hard-emits-empty-approval-lists" \
	'/ApprovedRxEntries = /s/\$\{rx\.initializer\};/new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/; /ApprovedTxEntries = /s/\$\{tx\.initializer\};/new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/' \
	"$REPO/$TABLEGEN" run_dryrun B01 \
	"the pre-Increment-21 defect: an activation discarded silently"
expect_red "X5-dry-run-coerces-the-verdict-it-records" \
	's/const verdict = run\.status === 0.*/const verdict = "carry";/' \
	"$REPO/$DRYRUNTOOL" run_dryrun A03 \
	"a refusal reported as a carry"
expect_red "X6-dry-run-off-by-one-note-count" \
	's/note_count: noteCount/note_count: noteCount + 1/' \
	"$REPO/$DRYRUNTOOL" run_dryrun A04 \
	"the note counts section 3 publishes"
expect_red "X7-dry-run-stops-scrubbing-machine-relative-paths" \
	"/const targetPathRe = /,/Node\\.js <version>/{s|const targetPathRe = new RegExp.*|const targetPathRe = /NOT_A_PATH_SENTINEL_ZZZ/;|; s|\\.split\\(dir\\)\\.join\\(\"<scratch>\"\\)|.split(dir).join(dir)|; s|\\.split\\(path\\.basename\\(dir\\)\\)\\.join\\(\"<scratch>\"\\)|.split(path.basename(dir)).join(path.basename(dir))|; s|\\.split\\(ROOT\\)\\.join\\(\"<repo>\"\\)|.split(ROOT).join(ROOT)|; s|\\.split\\(rootWithSlashes\\)\\.join\\(\"<repo>\"\\)|.split(rootWithSlashes).join(rootWithSlashes)|}" \
	"$REPO/$DRYRUNTOOL" run_dryrun A06 \
	"the reproducibility every byte-prefix check depends on"
expect_red "X8-dry-run-loses-the-shipped-path-guard" \
	'/refusing to run the generator over the shipped table/d' \
	"$REPO/$DRYRUNTOOL" run_dryrun D01 \
	"the refusal that keeps a scratch scenario off the production table"
expect_red "X9-dry-run-preflight-stops-refusing-a-foreign-armed-tree" \
	'/armed with a set the authorization does not describe/d' \
	"$REPO/$DRYRUNTOOL" run_dryrun D03 \
	"the preflight that refuses a tree armed with a set the authorization does not describe"

echo
echo "=== Part 4: one claim per committed artifact, including the claims that cross instruments"
expect_red "Y1-the-two-instruments-approve-different-sets" \
	"s|[{] logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' [}]|{ logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' },\\n  { logical: 71, raw: 914, purpose: 'DIVINATION' }|" \
	"$REPO/$REPLAYGEN" run_dryrun C02 \
	"the reply set the replay tool resolves against"
expect_red "Y2-the-register-claims-a-different-rx-pair" \
	's|1004->429\tGAME_OPTION_SET_REQ\t429\tYES|1004->430\tGAME_OPTION_SET_REQ\t429\tYES|' \
	"$REPO/$REPLAY_TSV" run_dryrun C01 \
	"the six pairs the dry-run seeds being the six the register replays"
expect_red "Y3-a-published-digest-moved-by-one-nibble" \
	's/DIGEST=78b40acde514/DIGEST=18b40acde514/' \
	"$REPO/$DRYRUN_MD" run_dryrun C05 \
	"the fingerprint the owner packet would quote"
expect_red "Y4-a-published-source-hash-moved" \
	's/^MEAS E01 sha256 3b1bd028/^MEAS E01 sha256 2b1bd028/' \
	"$REPO/$DRYRUN_MD" run_dryrun C06 \
	"the live tree the decision applies to"
expect_red "Y5-a-probe-check-count-inflated" \
	's/PROBE \(shipped\) PASSED \(116 checks\)/PROBE (shipped) PASSED (117 checks)/' \
	"$REPO/$DRYRUN_MD" run_dryrun E05 \
	"the armed run the packet calls boot-safe"
expect_red "Y6-section-2-hand-edited" \
	's/## 2\. The pairs under review/## 2. The pairs under review (touched by hand)/' \
	"$REPO/$DRYRUN_MD" run_dryrun E02 \
	"the committed markdown being the tool's own render"

echo
echo "=== results"
for r in "${results[@]}"; do echo "$r"; done
FAILED_CONTROLS=$(printf '%s\n' "${results[@]}" | grep -c '^FAIL')

AFTER_OK=1
for e in "${BEFORE[@]}"; do
	hash="${e%%	*}"; f="${e#*	}"
	if [ ! -f "$f" ] || [ "$(sha "$f")" != "$hash" ]; then echo "DRIFT: $f" >&2; AFTER_OK=0; fi
done
# The mirror is disposable, but a mutated file left mutated inside it would mean a control ran over
# something other than what its label says, so the mirror's own instruments are re-checked too.
for rel in "${MIRRORED[@]}"; do
	if ! cmp -s "$rel" "$REPO/$rel"; then
		echo "MIRROR DRIFT: $REPO/$rel was not restored after its control" >&2
		AFTER_OK=0
	fi
done
rm -rf "$WORK"
if [ "$AFTER_OK" -ne 1 ]; then
	echo "REPOSITORY DRIFTED during the control run — the results above are not evidence" >&2
	exit 1
fi
echo "repository unchanged: ${#BEFORE[@]} guarded hashes identical after the run"
if [ "${FAILED_CONTROLS:-0}" -ne 0 ]; then
	echo "MUTATION CONTROLS FAILED: $FAILED_CONTROLS of ${#results[@]}"
	exit 1
fi
echo "MUTATION CONTROLS PASSED: ${#results[@]} controls, every one of them able to make its suite red"

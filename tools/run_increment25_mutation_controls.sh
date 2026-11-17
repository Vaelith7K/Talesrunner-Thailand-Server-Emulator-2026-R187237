#!/usr/bin/env bash
# Task 13 Increment 25 — mutation controls for the scratch activation dry-run instrument and for the
# single authorization registry every armed-tree instrument now reads.
#
# THIS SCRIPT IS tools/run_increment24_mutation_controls.sh moved forward, not a second instrument. The
# Increment 24 copy stays in the tree untouched: its Part 4 controls quote the literals THAT packet
# published (the four-RX digest, the 98-check probe count), and those bytes are historical evidence.
# What moved here is which packet is under test and which fingerprints it publishes:
#   DRYRUN_MD -> reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md
#   Y1        -> the authorized RX-set digest this packet quotes now (measured, not remembered)
#   Y2        -> the LoginPathRegister.cs source hash this packet quotes now
#   Y3        -> the scratch probe check count this packet quotes now
#
# WHY THIS SCRIPT EXISTS AT ALL. Increment 24 re-pointed tools/tests/scratch_activation_dryrun_acceptance.js
# from the six-RX proposal to the owner's four-RX/two-TX authorization, and turned its dormancy guards
# into state guards (tools/approved_activation_set.js). A re-point can silently become a loosening, and a
# green run cannot tell the difference — only a broken instrument can. Each control below breaks exactly
# one shipped fact and requires the suite to go red ON THE CHECK THAT OWNS THAT FACT. A control that
# leaves the suite green proves the check was decorative; a control that names the wrong check proves the
# coupling was accidental.
#
#   Part 1  the generator guards the decision packet leans on (tools/gen_r187237_opcode_table.js): the
#           chain refusal, the ushort domain, the NOTE-vs-refusal choice, and verbatim carry-over.
#   Part 2  the dry-run tool's own honesty (tools/scratch_activation_dryrun.js): the verdict it records,
#           the NOTE counts it predicts, the preflight that asks the authorization, the scrubbing the
#           reproducibility depends on, and the guard that keeps a scenario off the production table.
#   Part 3  the AUTHORITIES, not the tools: the authorization module's own sets and verdict, the shipped
#           translation gate, the shipped approval list, and the register whose Rx(...) rows §2 names.
#           An instrument that stays green after its authority moved is not derived from that authority.
#           A6 runs the Increment 22 replay suite for that one fact, because the register's rows are
#           re-derived there (B01); the dry-run suite only proves the artifact fingerprints the file.
#   Part 4  one claim per committed Increment 25 artifact — a digest, a source hash, a probe count, a
#           table cell, a §5/§6 sentence — plus the two claims the dry-run suite borrows from the
#           Increment 22 replay instrument (C01/C02), so the cross-instrument checks are shown to bite.
#
# PRESERVED, NOT REPEATED. tools/run_increment22_mutation_controls.sh keeps the 9 replay-instrument
# rules (P1-P9) and its replay-side authority controls; Parts 3/4 of that script name the Increment 22
# artifact and are marked superseded there. The Increment 24 copy covers the packet that armed the
# first four RX and two TX. Together the scripts cover both instruments.
#
# THE TREE IS ARMED, AND THE CONTROLS SAY SO. The four polarity decisions Increment 24 made when the
# first activation landed carry forward unchanged:
#   A4 flipped polarity — an open gate over the authorized set is now correct, so the control closes a
#      gate over armed lists (red on C04) and a second control, A4b, re-opens a gate over BOTH lists
#      emptied (red on D04, the check that owns the open-gate-over-empty-lists defect class).
#   A5 arms by INSERTION into a populated list, because "replace the empty initializer" now matches
#      nothing; a sed that matches nothing is reported as a failed control, never as a passed one.
#   A3 breaks the ARMED_OTHER branch instead of the DORMANT branch — in an armed tree the dormant branch
#      is dead code and a mutation there is invisible to the live tree. It is judged by the authorization
#      module's own suite, whose D-series classifies synthetic states, because that is the only place
#      this branch is still reachable.
#   Y1 quotes the digest this artifact publishes now (the dormancy-era literal it used to move is gone
#      from it); Y2 matches the source-hash LINE instead of the hash, because this campaign edits the
#      file whose hash that row carries.
# Everything else in this script is state-agnostic by construction.
#
# The repository is never modified: every mutation lands inside a mirror at $TEMP, every mutated file is
# restored from its own pristine copy after its control, and the real inputs are re-hashed at the end — a
# drifted hash fails the run and invalidates the results above it. The mirror is byte-verified against the
# originals before any control runs, because a baseline that goes green for the wrong reason is worse
# than one that fails.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a PRODUCTION translation gate, adds an approval
# entry to the PRODUCTION table or grants an activation permission — the arms in Parts 3 land only on
# mirror copies.
#
# Usage: bash tools/run_increment25_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i25_mutations.$$"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
CONF=AgentServer/AgentServer/Conf.cs
MANIFEST="$OP/R187237OpcodeTable.cs"
REGISTER="$OP/LoginPathRegister.cs"
TABLEGEN=tools/gen_r187237_opcode_table.js
REPLAYGEN=tools/gen_lobby_burst_replay.js
DRYRUNTOOL=tools/scratch_activation_dryrun.js
APPROVAL=tools/approved_activation_set.js
DRYRUNSUITE=tools/tests/scratch_activation_dryrun_acceptance.js
REPLAYSUITE=tools/tests/lobby_burst_replay_acceptance.js
APPROVALSUITE=tools/tests/approved_activation_set_acceptance.js
REPLAY_TSV=reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv
DRYRUN_MD=reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md
CAPTURE=reports/Task12/evidence/capture_records.tsv

# Everything the suites read, and every instrument they drive.
MIRRORED=("$DRYRUNSUITE" "$REPLAYSUITE" "$APPROVALSUITE" "$DRYRUNTOOL" "$TABLEGEN" "$APPROVAL" "$REPLAYGEN" "$REPLAY_TSV" "$DRYRUN_MD")
# The real files the run must leave untouched.
GUARDED=("$MANIFEST" "$REGISTER" "$OP/Opcodes.cs" "$CONN" "$CONF"
	"$DRYRUNSUITE" "$REPLAYSUITE" "$APPROVALSUITE" "$DRYRUNTOOL" "$TABLEGEN" "$APPROVAL" "$REPLAYGEN" "$REPLAY_TSV" "$DRYRUN_MD" "$CAPTURE")

sha() { sha256sum "$1" | cut -d' ' -f1; }

rm -rf "$WORK"
mkdir -p "$REPO"
cp -a AgentServer csv reports tools "$REPO/"

for rel in "${MIRRORED[@]}" "$MANIFEST" "$REGISTER" "$CONN" "$CONF" "$CAPTURE"; do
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

run_dryrun () { "$NODE" "$REPO/$DRYRUNSUITE" > "$WORK/$1.run.log" 2>&1; }
run_replay () { "$NODE" "$REPO/$REPLAYSUITE" > "$WORK/$1.run.log" 2>&1; }
run_approval () { "$NODE" "$REPO/$APPROVALSUITE" > "$WORK/$1.run.log" 2>&1; }

# A real assertion failure always ends with the "N/M checks passed" summary; a run that dies without it
# broke the harness (a mutated tool that throws on start takes its suite down with it) and proves nothing.
classify () { # <rc> <log> -> 0 green, 1 red on assertions, 3 harness break
	local rc="$1" log="$2"
	if [ "$rc" -eq 0 ]; then return 0; fi
	if grep -aq 'checks passed' "$log"; then return 1; fi
	return 3
}

expect_red () { # <label> <sed-program> <target> <check-id> <what-should-go-red> [replay|approval]
	local label="$1" expr="$2" rel="$3" want="$4" why="${5:-}" suite="${6:-}" rc
	local log="$WORK/$label.run.log"
	if ! apply_mutation "$label" "$expr" "$rel"; then return; fi
	case "$suite" in
		replay) run_replay "$label" ;;
		approval) run_approval "$label" ;;
		*) run_dryrun "$label" ;;
	esac
	rc=$?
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

echo "=== positive control: both suites are green in the mirror with nothing mutated"
if ! "$NODE" "$REPO/$DRYRUNSUITE" > "$WORK/base.dryrun.log" 2>&1; then
	echo "BASELINE SHOULD HAVE PASSED IN THE MIRROR"; tail -25 "$WORK/base.dryrun.log"; exit 1
fi
echo "dry-run suite in the mirror: $(grep -a 'checks passed' "$WORK/base.dryrun.log")"
# A6 breaks a fact only the replay suite reads, so that suite's own baseline has to be proven green here
# too — otherwise its red would be an unattributable pre-existing failure rather than this control's.
if ! "$NODE" "$REPO/$REPLAYSUITE" > "$WORK/base.replay.log" 2>&1; then
	echo "REPLAY BASELINE SHOULD HAVE PASSED IN THE MIRROR"; tail -25 "$WORK/base.replay.log"; exit 1
fi
echo "replay suite in the mirror: $(grep -a 'checks passed' "$WORK/base.replay.log")"
# A3 breaks a branch of classify the LIVE armed tree never takes, so it is judged by the authorization
# module's own suite — which therefore needs its own green baseline here, for the same reason A6's does.
if ! "$NODE" "$REPO/$APPROVALSUITE" > "$WORK/base.approval.log" 2>&1; then
	echo "APPROVAL BASELINE SHOULD HAVE PASSED IN THE MIRROR"; tail -25 "$WORK/base.approval.log"; exit 1
fi
echo "authorization suite in the mirror: $(grep -a 'checks passed' "$WORK/base.approval.log")"

echo
echo "=== Part 1: the generator guards the decision packet leans on"
expect_red "G1-generator-ignores-semantic-problems" \
	'/if \(problems\.length\) throw new CarryOverError/s/problems\.length/false/' \
	"$REPO/$TABLEGEN" A03 \
	"the chain and duplicate-key refusals that justify excluding 71 -> 914"
expect_red "G2-generator-drops-the-ushort-domain-rule" \
	's/if \(p\.key > 65535 \|\| p\.value > 65535\) [{]/if (false) {/' \
	"$REPO/$TABLEGEN" A05 \
	"the out-of-domain refusal (S6)"
expect_red "G3-manifest-membership-becomes-a-refusal" \
	's/if \(!inManifest\) notes\.push/if (!inManifest) problems.push/' \
	"$REPO/$TABLEGEN" A04 \
	"the measured fact that 858 -> 653 costs a NOTE and not a refusal, which is the condition the owner attached"
expect_red "G4-generator-hard-emits-empty-rx-list" \
	'/ApprovedRxEntries = /s/\$\{rx\.initializer\};/new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/' \
	"$REPO/$TABLEGEN" B01 \
	"the pre-Increment-21 defect: an approved activation discarded silently"
expect_red "G5-generator-hard-emits-empty-tx-list" \
	'/ApprovedTxEntries = /s/\$\{tx\.initializer\};/new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/' \
	"$REPO/$TABLEGEN" B01 \
	"the same defect on the reply side, which is where the lobby replies live"

echo
echo "=== Part 2: the dry-run tool's own record"
expect_red "T1-tool-coerces-the-verdict-it-records" \
	's/const verdict = run\.status === 0.*/const verdict = "carry";/' \
	"$REPO/$DRYRUNTOOL" A03 \
	"a refusal reported as a carry"
expect_red "T2-tool-reports-a-note-count-it-didnt-see" \
	's/note_count: noteCount/note_count: noteCount + 1/' \
	"$REPO/$DRYRUNTOOL" A04 \
	"the NOTE counts section 3 publishes"
expect_red "T3-tool-carries-a-stale-note-expectation" \
	'/duplicate-key control/,/expect: "refuse"/s/expectNotes: 0,/expectNotes: 1,/' \
	"$REPO/$DRYRUNTOOL" A04 \
	"the expectation the tool declares for itself, which is the defect Increment 24 found in S5 and S6"
expect_red "T4-tool-stops-resolving-the-baseline-expectation" \
	's/sc\.expectNotes === "baseline" \? baselineNotes/sc.expectNotes === "baseline" ? "UNRESOLVED"/' \
	"$REPO/$DRYRUNTOOL" A02 \
	"S0's expected NOTE count being measured against the live tree rather than remembered"
expect_red "T5-tool-stops-scrubbing-machine-relative-paths" \
	"/const targetPathRe = /,/Node\\\\.js <version>/{s|const targetPathRe = new RegExp.*|const targetPathRe = /NOT_A_PATH_SENTINEL_ZZZ/;|; s|\\.split\\(dir\\)\\.join\\(\"<scratch>\"\\)|.split(dir).join(dir)|; s|\\.split\\(path\\.basename\\(dir\\)\\)\\.join\\(\"<scratch>\"\\)|.split(path.basename(dir)).join(path.basename(dir))|; s|\\.split\\(ROOT\\)\\.join\\(\"<repo>\"\\)|.split(ROOT).join(ROOT)|; s|\\.split\\(rootWithSlashes\\)\\.join\\(\"<repo>\"\\)|.split(rootWithSlashes).join(rootWithSlashes)|}" \
	"$REPO/$DRYRUNTOOL" A06 \
	"the reproducibility every byte-prefix check depends on"
expect_red "T6-tool-loses-the-shipped-path-guard" \
	'/refusing to run the generator over the shipped table/d' \
	"$REPO/$DRYRUNTOOL" D01 \
	"the refusal that keeps a scratch scenario off the production table"
expect_red "T7-preflight-stops-asking-the-authorization" \
	's/if \(baselineVerdict\.verdict === "ARMED_OTHER"\) [{]/if (false) {/' \
	"$REPO/$DRYRUNTOOL" D03 \
	"the preflight that refuses to describe a tree armed with a set the authorization does not name"

echo
echo "=== Part 3: the authorities the instruments read"
expect_red "A1-authorization-rx-set-widened-by-a-control" \
	's/[{] key: 1800, value: 1203.*$/&\n\t{ key: 1004, value: 429, name: "CONTROL WIDENING", inManifest: true },/' \
	"$REPO/$APPROVAL" C03 \
	"the authorized set being the proposal minus exactly the two named exclusions"
expect_red "A2-authorization-stops-naming-1004-as-excluded" \
	'/key: 1004, value: 429, name: .eServer_GAME_OPTION_SET_REQ/d' \
	"$REPO/$APPROVAL" C03 \
	"every dropped pair still being named by section 4 rather than merely absent"
expect_red "A3-authorization-verdict-stops-depending-on-findings" \
	"s/findings\\.length \\? 'ARMED_OTHER'/findings.length ? 'ARMED_APPROVED'/" \
	"$REPO/$APPROVAL" D03 \
	"the verdict being a function of the findings rather than of the label the module returns. In an armed tree the live state takes neither branch, so this is judged by the authorization module's own suite, whose D-series classifies synthetic states" approval
expect_red "A4-production-rx-gate-closed-over-armed-lists" \
	's/public static bool EnableRxTranslation = true;/public static bool EnableRxTranslation = false;/' \
	"$REPO/$CONF" C04 \
	"the shipped state being the one the authorization names — a closed gate over the four armed RX pairs is a different tree, and after activation that is the direction this control can still move"
expect_red "A4b-production-gates-open-over-empty-lists" \
	's/Approved(Rx|Tx)Entries = new List<KeyValuePair<ushort, ushort>> \{[^}]*\}\.AsReadOnly\(\);/Approved\1Entries = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();/g' \
	"$REPO/$MANIFEST" D04 \
	"the one configuration that would mean this campaign's own tool ran outside its sandbox: gates on, both lists emptied"
expect_red "A5-production-rx-list-armed-with-an-unapproved-pair" \
	's/\(217, 716\)/(999, 998), new KeyValuePair<ushort, ushort>(217, 716)/' \
	"$REPO/$MANIFEST" C04 \
	"the shipped approval list being a subset of what the authorization describes — inserted, because the list is no longer empty"
# §2's packet column names LoginPathRegister rows, and the dry-run suite only proves the artifact HASHES
# that file (C06). The instrument that re-derives the register's own Rx(...) rows is the replay suite, so
# the register control runs there — naming B01 is the only honest way to say which check owns this fact.
expect_red "A6-register-loses-the-route-the-artifact-cites" \
	'/858, 653, "eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption"/d' \
	"$REPO/$REGISTER" B01 \
	"the six RX claims being descriptors that exist in the register with these exact targets" replay

echo
echo "=== Part 4: one claim per committed artifact"
expect_red "Y1-published-digest-moved-by-one-nibble" \
	's/DIGEST=78b40acd/DIGEST=100bdbac/' \
	"$REPO/$DRYRUN_MD" C05 \
	"the authorized RX-set fingerprint this packet quotes — the armed one, which is what section 2.2 required be measured fresh"
# Y2 moves the published hash of LoginPathRegister.cs matched on its LABEL, not on its digest. The first
# version of this control quoted the eight hex characters the hash began with, and died the moment the
# campaign honestly re-rendered the artifact after editing that file — a stale needle mutates nothing,
# and a sed round-trip over this mixed-CRLF transcript still rewrites bytes, so apply_mutation's "changed
# nothing" guard could not see the decay. The all-zero constant cannot be any file's real hash.
expect_red "Y2-published-source-hash-moved" \
	"s/(MEAS E01 sha256 )[0-9a-f]{64}( +[^ ]*LoginPathRegister\\.cs)/\\1$(printf '0%.0s' {1..64})\\2/" \
	"$REPO/$DRYRUN_MD" C06 \
	"the live tree the decision applies to"
expect_red "Y3-probe-check-count-inflated" \
	's/PROBE \(scratch\) PASSED \(103 checks\)/PROBE (scratch) PASSED (104 checks)/' \
	"$REPO/$DRYRUN_MD" E05 \
	"the armed scratch run the packet calls boot-safe"
expect_red "Y4-section-2-heading-hand-edited" \
	's/## 2\. The pairs under review/## 2. The pairs under review (touched by hand)/' \
	"$REPO/$DRYRUN_MD" E02 \
	"the committed markdown being the tool's own render"
expect_red "Y5-section-2-row-left-unterminated" \
	's/^(\| 858 -> 653 .*) \|$/\1/' \
	"$REPO/$DRYRUN_MD" E04 \
	"the defect class that made section 2 ship a column readers could not see"
expect_red "Y6-section-3-s9-authorization-cell-flipped" \
	'/^\| S9 /s/\*\*yes\*\*/yes/' \
	"$REPO/$DRYRUN_MD" E03 \
	"section 3 restating this run cell by cell, including which set is the authorized one"
expect_red "Y7-verification-level-claim-softened" \
	's/not that R187237 enters the Lobby/not that R187237 reaches the Hall/' \
	"$REPO/$DRYRUN_MD" E06 \
	"the artifact bounding its own claims"
expect_red "Y8-replay-register-claims-a-different-rx-pair" \
	's|1004->429\tGAME_OPTION_SET_REQ\t429\tYES|1004->430\tGAME_OPTION_SET_REQ\t429\tYES|' \
	"$REPO/$REPLAY_TSV" C01 \
	"the inherited proposal the dry-run seeds being the one the register replays"
expect_red "Y9-replay-tool-gains-a-third-tx-reply" \
	"s|[{] logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' [}]|{ logical: 1555, raw: 71, purpose: 'GET_AVATAR_ACK' },\\n  { logical: 71, raw: 914, purpose: 'DIVINATION' }|" \
	"$REPO/$REPLAYGEN" C02 \
	"the reply set the two instruments agree is proposed"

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
echo
echo "guarded hashes identical after the run; controls: $(( ${#results[@]} - FAILED_CONTROLS ))/${#results[@]} ok"
[ "$FAILED_CONTROLS" -eq 0 ] || exit 1

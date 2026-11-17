#!/usr/bin/env bash
# Task 13 Increment 23 — mutation controls for the reply-side register.
#
# A green acceptance run only proves the suite agrees with the files it reads. These controls prove the
# suite agrees with the SHIPPED INSTRUMENT and its authorities, which is the evidence that each check
# bites rather than decorates. Three kinds of breakage are simulated, inside a mirror at $TEMP:
#
#   Part 1  break one rule of tools/gen_lobby_reply_side.js at a time and require
#           tools/tests/lobby_reply_side_acceptance.js to go red on the check that rule feeds. M1 is the
#           instrument defect this increment actually found and fixed — attributing a reply to its
#           constructor instead of its producer — so that control reproduces a real bug, not a straw man.
#   Part 2  break one shipped authority the register reads (the client CSV, the Opcodes enum) and require
#           the same suite to go red. A register that still matches after its authority moved is not
#           derived from that authority.
#   Part 3  hand-edit one cell of the committed artifact and require the reproducibility check to go red:
#           the artifact in the repository has to be the generator's output, not somebody's summary.
#
# The repository is never modified: every mutation lands inside a mirror at $TEMP, every mutated file is
# restored from its own pristine copy after its control, and the real inputs are re-hashed at the end — a
# drifted hash fails the run and invalidates the results above it. The mirror itself is byte-verified
# against the originals before any control runs, because a baseline that goes green for the wrong reason
# is worse than one that fails.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry to the
# shipped table or grants an activation permission.
#
# Usage: bash tools/run_increment23_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i23_mutations.$$"
REPO="$WORK/repo"
GEN=tools/gen_lobby_reply_side.js
SUITE=tools/tests/lobby_reply_side_acceptance.js
ARTIFACT=reports/Task12/Task13/Task13_Increment23_LobbyReplySide.tsv
CSV=csv/trgame_unpacked_opcode.csv
ENUM=AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs
TABLE=AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs
CONF=AgentServer/AgentServer/Conf.cs
REGISTER=AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
CAPTURE=reports/Task12/evidence/capture_records.tsv

MIRRORED=("$GEN" "$SUITE" "$ARTIFACT")
GUARDED=("$TABLE" "$CONF" "$ENUM" "$CSV" "$REGISTER" "$CAPTURE" "$GEN" "$SUITE" "$ARTIFACT"
	reports/Task12/Task13/Task13_Increment22_LobbyBurstReplay.tsv)

sha() { sha256sum "$1" | cut -d' ' -f1; }

rm -rf "$WORK"
mkdir -p "$REPO"
cp -a AgentServer csv reports tools "$REPO/"

for rel in "${MIRRORED[@]}" "${GUARDED[@]}"; do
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
apply_mutation () { # <label> <sed-program> <target> -> 0 on a usable mutation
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

classify () { # <rc> <log> -> 0 green, 1 red on assertions, 3 harness break
	local rc="$1" log="$2"
	if [ "$rc" -eq 0 ]; then return 0; fi
	if grep -aq 'checks passed' "$log"; then return 1; fi
	return 3
}

expect_red () { # <label> <sed-program> <target> <check-id> <why>
	local label="$1" expr="$2" rel="$3" want="$4" why="${5:-}" rc
	local log="$WORK/$label.run.log"
	if ! apply_mutation "$label" "$expr" "$rel"; then return; fi
	"$NODE" "$REPO/$SUITE" > "$log" 2>&1; rc=$?
	classify "$rc" "$log"; rc=$?
	if [ $rc -eq 3 ]; then
		results+=("FAIL $label: the harness itself broke: $(grep -a -m2 -E 'Error|error' "$log" | tr '\n' ' ' | cut -c1-150)")
	elif [ $rc -eq 0 ]; then
		results+=("FAIL $label: the suite stayed GREEN, so $want is decorative${why:+ ($why)}")
	elif ! grep -aqE "^  -> $want" "$log"; then
		results+=("FAIL $label: the suite went red, but not on $want (failed: $(grep -a '^  -> ' "$log" | cut -c7-26 | tr '\n' ' '))")
	else
		results+=("ok   $label: red on $want as required${why:+, which is $why}")
	fi
	restore_mutation "$rel"
}

echo "=== positive control: the suite is green in the mirror with nothing mutated"
if ! "$NODE" "$REPO/$SUITE" > "$WORK/base.log" 2>&1; then
	echo "BASELINE SHOULD HAVE PASSED IN THE MIRROR"; tail -25 "$WORK/base.log"; exit 1
fi
echo "suite in the mirror: $(grep -a 'checks passed' "$WORK/base.log")"

echo
echo "=== Part 1: the reply-side instrument's own rules, one at a time"
expect_red "M1-producer-fallback-site-never-added" \
	's#^    made\.add\(#    if (false) made.add(#' \
	"$REPO/$GEN" D1 \
	"the inline-stamper fallback: a stamp held in a real method of a class nobody constructs is still the producer"
expect_red "M2-row-set-drops-an-observed-wire" \
	's#\[...observed\.keys\(\)\]\.sort#[...observed.keys()].slice(1).sort#' \
	"$REPO/$GEN" A1 \
	"a register that silently drops one observed reply wire"
expect_red "M3-client-reading-uses-the-wrong-direction" \
	's#const pairs = \(byRaw\.get\(raw\)#const pairs = (byLogical.get(raw)#' \
	"$REPO/$GEN" B3 \
	"the client resolves raw->logical; reading the table the other way round is the whole question"
expect_red "M4-candidate-set-gains-a-claimed-pair" \
	's#const CANDIDATE_TX = \[#const CANDIDATE_TX = [{ logical: 9, raw: 557 },#' \
	"$REPO/$GEN" C1 \
	"the claim under review is the register's non-identity Tx pairs, not a set chosen here"
expect_red "M5-emitter-rule-never-fires" \
	's#\(!stamps\.length\) reasons\.push#(false) reasons.push#' \
	"$REPO/$GEN" G2 \
	"the reason-code rules have to stay in step with the vocabulary the header declares"
expect_red "M6-header-reports-a-state-it-did-not-read" \
	's#profile \$\{profile\}#profile R187506#' \
	"$REPO/$GEN" G3 \
	"the header must report the shipped runtime state it actually read"
expect_red "M7-never-built-constructor-counted-as-a-producer-again" \
	's#^    if \(s\.method === s\.cls\) \{ dead\.push#    if (false) { dead.push#' \
	"$REPO/$GEN" D2 \
	"a stamp inside the constructor of a class the tree never builds is a stamp, not a producer site"
expect_red "M8-bare-literal-stampers-not-indexed" \
	's#^    if \(!ops\.size && /:\\s\*NetPacket\\b/\.test\(m\[0\]\)\) \{#    if (!ops.size \&\& false) {#' \
	"$REPO/$GEN" D1 \
	"CashPointAck and the PackedItemCollection family put the number in the opcode slot as a literal; a register that cannot see them calls those wires unproduced"

echo
echo "=== Part 2: one shipped authority at a time — the committed register must go stale, not quietly re-derive"
expect_red "A1-client-csv-name-at-160-moved" \
	's#^160,eRoom_CORUN_MODE_TRIGGER_BOMB_MOTION_EVENT_ACK,#160,eServer_TAMPERED_NAME,#' \
	"$REPO/$CSV" G1 \
	"an authority the register reads moved under it"
expect_red "A2-enum-value-at-557-moved" \
	's#eServer_SHOP_CURRENT_TR = 557#eServer_SHOP_CURRENT_TR = 558#' \
	"$REPO/$ENUM" G1 \
	"server intent is the enum member at that number; moving it moves every row's reading"

echo
echo "=== Part 3: the committed artifact itself"
expect_red "R1-committed-artifact-hand-edited" \
	's/CLIENT_READS_AS_INTENDED/CLIENT_READS_AS_INTENDED_TAMPERED/' \
	"$REPO/$ARTIFACT" G1 \
	"the committed register has to equal a fresh run of the generator, byte for byte"

echo
echo "=== control results"
printf '%s\n' "${results[@]}"
FAILED=${#results[@]}
for r in "${results[@]}"; do
	[[ "$r" == ok\ * ]] && FAILED=$((FAILED - 1))
done
echo "$(( ${#results[@]} - FAILED ))/${#results[@]} mutation controls behaved as required"

for entry in "${BEFORE[@]}"; do
	hash="${entry%%	*}"; rel="${entry#*	}"
	if [ "$(sha "$rel")" != "$hash" ]; then
		echo "SAFETY VIOLATION: $rel changed during the mutation run" >&2
		exit 1
	fi
done
echo "real tree byte-unchanged after all controls"
rm -rf "$WORK"
if [ "$FAILED" -ne 0 ]; then exit 1; fi

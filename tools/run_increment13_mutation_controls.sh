#!/usr/bin/env bash
# Task 13 Increment 13 — mutation controls for the misdispatch hazard register, with Increment 19's depth-2 frame and Increment 20's depth-3 frame.
#
# A green acceptance run only proves the suite agrees with the register. These controls prove the register
# and the suite agree with the SHIPPED CODE: each control copies the compiled authorities, the text-only
# sources, the suite, the generator and the register into a scratch mirror under $TEMP, breaks ONE shipped
# fact or hand-edits one generated cell there, and requires the suite to go red. A control that stays green
# means the assertion it targets is decorative, so this script — not the green run — is the evidence that
# Increment 13's checks bite.
#
# The last group is the inverse: it mutates a shipped authority, re-runs the generator inside the mirror and
# requires the register itself to move. That is what makes the TSV an instrument rather than a transcription,
# including for the two columns a reader might otherwise believe were typed by hand. Increment 19 adds the
# same pair of arguments for the eight depth-2 columns — a handler body mutation must move columns 24-31 and
# nothing less specific than that counts — plus the control that requires the generator to write NO register
# when a delegation target stops resolving to exactly one method body.
#
# Increment 20 extends both halves to the eight depth-3 columns (32-39), and the depth-2 range narrows from
# 24-32 to 24-31 to keep them separable: with reason_codes no longer the last column, a range that ran over
# into depth 3 would let a depth-3 movement satisfy a depth-2 control. The depth-3 group asks one question the
# depth-2 group could not: whether a column can be *pinned*, not just moved. One control adds a database
# reader local named reader to a method three frames below the dispatcher and requires the database column to
# move while the frame column does not, because the shipped frame rule reads the declared parameter type and
# no parameter was added. That is the other half of Section L's L08: the suite proves the register is not
# using the name-keyed rule, and this proves the rule really is what holds the column still.
#
# Increment 24 inserts shipped_rx_basis at column 24, between the permission column and the depth-2 frame, so
# every range below shifts one column right; D-range comment names them in one place again. Its own control is
# the inverse of the depth-3 pinning argument: widen the shipped approval list by one hazard wire and require
# that single basis cell to move while the depth-2 columns byte for byte do not.
#
# The repository is never modified: mutations land only in the mirror, every mutated file is restored from
# its own pristine copy after its control, and all source files are re-hashed at the end; a drifted hash
# fails the run.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, or touches a database. It does open gates, widen approval lists and grant
# descriptor permissions - in the mirror and nowhere else. Since Increment 24 those are the mutations that
# matter, because the shipped state is the authorized one and the only question left is whether the register
# and the suite notice a pair that stepped outside it. The shipped tree stays exactly as it is, and the
# hash guard below is what says so.
#
# Usage: bash tools/run_increment13_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i13_mutations.$$"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
ACKSHIM=AgentServer/AgentServer.Packet/PackedAckMap.cs
LOBBYSHIM=AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs
SHOPH=AgentServer/AgentServer.Packet/ShopHandle.cs
CSHOPH=AgentServer/AgentServer.Packet/CombinationShopHandle.cs
GROOMH=AgentServer/AgentServer.Packet/GameRoomHandle.cs
COUPLEH=AgentServer/AgentServer.Packet/CoupleHandle.cs
REGISTER="$OP/LoginPathRegister.cs"
CONF=AgentServer/AgentServer/Conf.cs
MANIFEST="$OP/R187237OpcodeTable.cs"
ENUM="$OP/Opcodes.cs"
SUITE=tools/tests/MisdispatchHazardAcceptance.cs
AUTHOR=tools/approved_activation_set.js
ARGFILE=tools/tests/AuthorizationArgs.cs
TSV=reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv
GEN=tools/gen_misdispatch_hazard_register.js

# Compiled: the shipped code whose numbers the register's arithmetic rests on. Text-only: what only a live
# connection can show, read as source by both the generator and the suite — including the four *Handle files
# below, which are the depth-2 and depth-3 authorities the controls mutate, so their hashes are guarded
# against drift like every other input. Since Increment 24 the suite asks what the owner authorized, so the
# flags it refuses to run without come from the one module that holds that decision, and the generator reads
# the same module to fill shipped_rx_basis; both therefore have to exist inside the mirror.
COMPILED=("$CONF" "$ENUM" "$OP/OpcodeRxResolver.cs" "$OP/OpcodeTxResolver.cs" "$MANIFEST" "$OP/ProtocolProfile.cs" "$OP/BroadTestMappingSet.cs" "$ARGFILE")
TEXT_ONLY=("$CONN" "$ACKSHIM" "$LOBBYSHIM" "$REGISTER" "$SHOPH" "$CSHOPH" "$GROOMH" "$COUPLEH")
ALL=("${COMPILED[@]}" "${TEXT_ONLY[@]}" "$SUITE" "$AUTHOR" "$TSV" "$GEN")

rm -rf "$WORK"
mkdir -p "$REPO/tools/tests" "$REPO/reports/Task12/Task13" "$REPO/bin"
sha() { sha256sum "$1" | cut -d' ' -f1; }

cp -a AgentServer "$REPO/AgentServer"
cp -f "$TSV" "$REPO/$TSV"
cp -f "$GEN" "$REPO/$GEN"
cp -f "$AUTHOR" "$REPO/$AUTHOR"
cp -f "$ARGFILE" "$REPO/$ARGFILE"
cp -f "$SUITE" "$REPO/$SUITE"
[ -f bin/settings.ini ] && cp -f bin/settings.ini "$REPO/bin/settings.ini"
FLAGS="$(cd "$REPO" && node "$AUTHOR" --flags)"
if [ -z "$FLAGS" ]; then
  echo "MIRROR REJECTED: the authorization module produced no flags inside the mirror, so every suite run would fail closed for the wrong reason" >&2
  exit 1
fi

# The scratch directory is named after this process, and the mirror is still verified before it is trusted:
# a tree left over from an interrupted or concurrent run would otherwise be mutated and read as if it were
# the shipped code, and a baseline that goes green for the wrong reason is worse than one that fails.
if ! cmp -s "$CONN" "$REPO/$CONN" || ! cmp -s "$SUITE" "$REPO/$SUITE" \
   || ! cmp -s "$TSV" "$REPO/$TSV" || ! cmp -s "$GEN" "$REPO/$GEN" \
   || ! cmp -s "$AUTHOR" "$REPO/$AUTHOR" || ! cmp -s "$ARGFILE" "$REPO/$ARGFILE" \
   || ! cmp -s "$ENUM" "$REPO/$ENUM" || ! cmp -s "$MANIFEST" "$REPO/$MANIFEST"; then
  echo "MIRROR REJECTED: $REPO is not an exact copy of this tree, so no control result read from it is evidence" >&2
  exit 1
fi

BEFORE=()
for f in "${ALL[@]}" bin/settings.ini; do
  [ -f "$f" ] && BEFORE+=("$(sha "$f")	$f")
done

compile () { # <out-exe>
  local exe="$1" f
  local args=()
  for f in "${COMPILED[@]}"; do args+=("$REPO/$f"); done
  args+=("$REPO/$SUITE")
  "$CSC" -nologo -target:exe "-out:$exe" "${args[@]}" > "$exe.log" 2>&1
}

if ! compile "$WORK/base.exe"; then
  echo "BASE BUILD FAILED"; head -30 "$WORK/base.exe.log"; exit 1
fi
if ! (cd "$REPO" && "$WORK/base.exe" $FLAGS) > "$WORK/base.run.log" 2>&1; then
  echo "BASELINE (unmutated mirror) SHOULD HAVE PASSED"; tail -20 "$WORK/base.run.log"; exit 1
fi
echo "baseline mirror: green ($(grep -ac '^PASS' "$WORK/base.run.log") checks)"

results=()
# A rejected sed program truncates its redirect target, which would read as a mutation that changed the file
# but tested no shipped fact at all. So mutate into a side file, require sed to succeed and leave content,
# and only then move it into place.
apply_mutation () { # <label> <sed-program> <target-rel-path> -> 0 on a usable mutation
  local label="$1" expr="$2" rel="$3"
  cp -f "$REPO/$rel" "$REPO/$rel.orig"
  if ! sed -E "$expr" "$REPO/$rel.orig" > "$REPO/$rel.mut" 2>"$WORK/$label.sed.log"; then
    results+=("FAIL $label: sed rejected the program: $(tr '\n' ' ' < "$WORK/$label.sed.log" | cut -c1-100)")
    rm -f "$REPO/$rel.mut"
    return 1
  fi
  if [ ! -s "$REPO/$rel.mut" ]; then
    results+=("FAIL $label: the mutation left the target empty, so it tested nothing")
    rm -f "$REPO/$rel.mut"
    return 1
  fi
  mv -f "$REPO/$rel.mut" "$REPO/$rel"
  return 0
}

restore_mutation () { # <target-rel-path>
  local rel="$1"
  cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
}

expect_red () { # <label> <sed-program> <target-rel-path> [id-of-the-assertion-that-must-go-red]
  local label="$1" expr="$2" rel="$3" want="${4:-}"
  local log="$WORK/$label.run.log"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  if ! compile "$WORK/$label.exe"; then
    results+=("FAIL $label: the mutated mirror did not compile")
    head -5 "$WORK/$label.exe.log"
    restore_mutation "$rel"
    return
  fi
  (cd "$REPO" && "$WORK/$label.exe" $FLAGS) > "$log" 2>&1
  restore_mutation "$rel"
  local n
  n=$(grep -ac '^FAIL' "$log")
  if [ "${n:-0}" -eq 0 ]; then
    results+=("FAIL $label: the suite stayed green although a shipped fact was broken")
    tail -4 "$log"
    return
  fi
  # A control that goes red for an unrelated reason proves nothing about the assertion it targets, so the
  # depth-2 controls name the check they are meant to break.
  if [ -n "$want" ] && ! grep -a "^FAIL $want" "$log" > /dev/null; then
    results+=("FAIL $label: the suite went red, but never on $want: $(grep -a '^FAIL' "$log" | head -1 | cut -c1-100)")
    return
  fi
  results+=("OK   $label ($n assertion(s) red${want:+, $want among them}): $(grep -a '^FAIL' "$log" | head -1 | cut -c1-118)")
}

expect_register_moves () { # <label> <sed-program> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
  local out="$WORK/$label.register.tsv"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  if ! "$NODE" "$REPO/$GEN" "$out" > "$WORK/$label.gen.log" 2>&1; then
    results+=("FAIL $label: the generator did not run against the mirror")
    tail -5 "$WORK/$label.gen.log"
    restore_mutation "$rel"
    return
  fi
  restore_mutation "$rel"
  if cmp -s "$REPO/$TSV" "$out"; then
    results+=("FAIL $label: the register did not move although a shipped authority it reads was changed")
    return
  fi
  local before after
  before=$(grep -c -v '^#' "$REPO/$TSV")
  after=$(grep -c -v '^#' "$out")
  results+=("OK   $label: the regenerated register moved (rows $before -> $after, $(cmp -l "$REPO/$TSV" "$out" | wc -l) bytes differ)")
}

# The depth-2 columns state one method body per delegating row, so the generator has to refuse rather than
# pick one when a target stops resolving to exactly one definition. This is the inverse of the controls
# above: a successful run here would be the bug.
expect_generator_refuses () { # <label> <sed-program> <target-rel-path> <phrase the refusal must contain>
  local label="$1" expr="$2" rel="$3" phrase="$4"
  local out="$WORK/$label.register.tsv"
  local log="$WORK/$label.gen.log"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  "$NODE" "$REPO/$GEN" "$out" > "$log" 2>&1
  local code=$?
  restore_mutation "$rel"
  if [ "$code" -eq 0 ]; then
    results+=("FAIL $label: the generator wrote a register although the shipped code no longer resolves one body per target")
    return
  fi
  if [ -f "$out" ]; then
    results+=("FAIL $label: the generator exited $code but still left a register behind")
    return
  fi
  if ! grep -aq "$phrase" "$log"; then
    results+=("FAIL $label: the generator failed (exit $code) without naming the reason: $(tr '\n' ' ' < "$log" | cut -c1-110)")
    return
  fi
  results+=("OK   $label: the generator refused to write (exit $code) and named \"$phrase\"")
}

# The column ranges of the generated register, named in one place: depth 1 owns 1-23, Increment 24's
# shipped_rx_basis is 24, depth 2 owns 25-32, depth 3 owns 33-40 and reason_codes is 41. Before Increment 20
# the depth-2 control compared 24-32 because reason_codes was then the last column, and Increment 24 pushed
# every frame one column right by inserting its basis column after activation_permission. A range that ran
# over into the next depth would let a deeper cell satisfy a shallower control, which is a weaker claim
# wearing a stronger label - so the ranges move with the file, and only together with it.
D1_RANGE=1-23
BASIS_RANGE=24-24
D2_RANGE=25-32
D3_RANGE=33-40
LOW_RANGE=1-32

cell_lines_differ () { # <column-range> <pristine-tsv> <regenerated-tsv> -> differing cell lines
  diff <(grep -v '^#' "$2" | cut -f"$1") <(grep -v '^#' "$3" | cut -f"$1") | grep -ac '^[<>]'
}

# A mutation of a handler body has to move the DEPTH-2 columns specifically. Requiring only that some byte of
# the register changed would let an unrelated tally carry the control, so this compares columns 24-31 of the
# data rows and nothing else.
expect_depth2_moved () { # <label> <sed-program> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
  local out="$WORK/$label.register.tsv"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  if ! "$NODE" "$REPO/$GEN" "$out" > "$WORK/$label.gen.log" 2>&1; then
    results+=("FAIL $label: the generator did not run against the mirror")
    tail -5 "$WORK/$label.gen.log"
    restore_mutation "$rel"
    return
  fi
  restore_mutation "$rel"
  local d
  d=$(cell_lines_differ "$D2_RANGE" "$REPO/$TSV" "$out")
  if [ "${d:-0}" -eq 0 ]; then
    results+=("FAIL $label: columns $D2_RANGE are byte-identical, so the depth-2 frame is not read from that file")
    return
  fi
  results+=("OK   $label: the depth-2 columns moved on their own ($d cell lines differ)")
}

# The same argument one frame deeper: a mutation inside a method that only depth 3 reads has to move the
# depth-3 columns, which are the eight the register gained in Increment 20.
expect_depth3_moved () { # <label> <sed-program> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
  local out="$WORK/$label.register.tsv"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  if ! "$NODE" "$REPO/$GEN" "$out" > "$WORK/$label.gen.log" 2>&1; then
    results+=("FAIL $label: the generator did not run against the mirror")
    tail -5 "$WORK/$label.gen.log"
    restore_mutation "$rel"
    return
  fi
  restore_mutation "$rel"
  local d
  d=$(cell_lines_differ "$D3_RANGE" "$REPO/$TSV" "$out")
  if [ "${d:-0}" -eq 0 ]; then
    results+=("FAIL $label: columns $D3_RANGE are byte-identical, so the depth-3 frame is not read from that file")
    return
  fi
  results+=("OK   $label: the depth-3 columns moved on their own ($d cell lines differ)")
}

# The direction the depth-3 columns had to be proved in: reading one frame deeper must not give the generator
# any power over the frames it already stated. A change that only depth 3 can see has to leave columns 1-31
# byte-identical while moving 32-39, or the new columns are a re-description of the old ones.
expect_depth3_only_moved () { # <label> <sed-program> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
  local out="$WORK/$label.register.tsv"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  if ! "$NODE" "$REPO/$GEN" "$out" > "$WORK/$label.gen.log" 2>&1; then
    results+=("FAIL $label: the generator did not run against the mirror")
    tail -5 "$WORK/$label.gen.log"
    restore_mutation "$rel"
    return
  fi
  restore_mutation "$rel"
  local d l
  d=$(cell_lines_differ "$D3_RANGE" "$REPO/$TSV" "$out")
  l=$(cell_lines_differ "$LOW_RANGE" "$REPO/$TSV" "$out")
  if [ "${d:-0}" -eq 0 ]; then
    results+=("FAIL $label: columns $D3_RANGE are byte-identical, so nothing at depth 3 was read")
    return
  fi
  if [ "${l:-0}" -ne 0 ]; then
    results+=("FAIL $label: columns $LOW_RANGE moved in $l cell(s), so depth 3 reached back into the frames below it")
    return
  fi
  results+=("OK   $label: depth 3 moved its own columns ($d cell lines) and left $LOW_RANGE exactly as they were")
}

# One control asks for the opposite of a movement, which is the sharpest thing an instrument can be made to
# promise: adding a database reader local *named* reader below the dispatcher must move the database column
# and leave the frame column alone, because the shipped frame rule reads the declared parameter type. If the
# generator were keying on the identifier, this control is where it would show.
expect_moved_but_pinned () { # <label> <sed-program> <target-rel-path> <moved-range> <pinned-range> <why>
  local label="$1" expr="$2" rel="$3" move="$4" pin="$5" why="$6"
  local out="$WORK/$label.register.tsv"
  apply_mutation "$label" "$expr" "$rel" || { restore_mutation "$rel"; return; }
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    restore_mutation "$rel"
    return
  fi
  if ! "$NODE" "$REPO/$GEN" "$out" > "$WORK/$label.gen.log" 2>&1; then
    results+=("FAIL $label: the generator did not run against the mirror")
    tail -5 "$WORK/$label.gen.log"
    restore_mutation "$rel"
    return
  fi
  restore_mutation "$rel"
  local d p
  d=$(cell_lines_differ "$move" "$REPO/$TSV" "$out")
  p=$(cell_lines_differ "$pin" "$REPO/$TSV" "$out")
  if [ "${d:-0}" -eq 0 ]; then
    results+=("FAIL $label: columns $move did not move, so the mutation reached nothing the register reads")
    return
  fi
  if [ "${p:-0}" -ne 0 ]; then
    results+=("FAIL $label: columns $pin moved in $p cell(s), so $why")
    return
  fi
  results+=("OK   $label: columns $move moved ($d) while $pin stayed byte-identical, so $why")
}

echo
# --- the census must not be able to drift away from the manifest -----------------------------------
expect_red hazard-made-identity      "s#[ \t]+new Entry\(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 604\)#\t\t\tnew Entry(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 46)#" "$MANIFEST"
expect_red raw-wire-collision-added  "s#[ \t]+new Entry\(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 604\)#\t\t\tnew Entry(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 48, 604)#" "$MANIFEST"
expect_red enum-value-renumbered     "s#[ \t]+eServer_GET_AVATAR_ITEMS_REQ = 80,#\t\teServer_GET_AVATAR_ITEMS_REQ = 810,#" "$ENUM"

echo
# --- the dispatcher must stay the authority for what runs -------------------------------------------
expect_red hijack-case-label-renamed    's#case Opcodes\.eServer_GET_AVATAR_ITEMS_REQ:#case Opcodes.eServer_GET_SERVERSETTING_INFO_ACK:#' "$CONN"
expect_red dispatcher-line-count-drifts '1i // mut: one line added at the top of the dispatcher' "$CONN"
# The pair `case QUICK_JOIN_REQ: / case QUICK_JOIN_EX_REQ: body` is one handler reached by two labels, and the
# register resolves the first label to the body it really runs. Deleting the partner on its own line - so the
# file keeps its 1941 lines and only the fall-through fact changes - must reach the assertions that read it.
expect_red fallthrough-partner-removed  's#^\t\t\t\tcase Opcodes\.eServer_QUICK_JOIN_EX_REQ:#\t\t\t\t// mut: the fall-through partner is gone#' "$CONN"

echo
# --- the pre-login guard is a shipped list, and the register reads it as one -------------------------
expect_red guard-name-dropped  's# num != \(ushort\)Opcodes\.eServer_LIVE_MSG && ##' "$CONN"
expect_red guard-name-added    's#!CurrentAccount.isLogin && num !=#!CurrentAccount.isLogin \&\& num != (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO \&\& num !=#' "$CONN"

echo
# --- the default: shims are counted from their own source, not from a remembered number --------------
expect_red ack-table-key-added   "s#[ \t]+\{ \(ushort\)Opcodes\.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_REQ,\s*\(ushort\)Opcodes\.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_ACK \},#\t\t\t{ (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO, (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO },\n\t\t\t{ (ushort)Opcodes.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_REQ, (ushort)Opcodes.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_ACK },#" "$ACKSHIM"
expect_red ack-special-case-dropped 's#if \(opcode == \(ushort\)Opcodes\.eServer_DOM_INFO_REQ\)#if (false \&\& (opcode == (ushort)Opcodes.eServer_DOM_INFO_REQ)#' "$ACKSHIM"
expect_red lobby-case-added      's#case \(ushort\)Opcodes\.eServer_CHECK_JUDGEMENT_REQ:#case (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO:\n\t\t\tcase (ushort)Opcodes.eServer_CHECK_JUDGEMENT_REQ:#' "$LOBBYSHIM"
expect_red shim-file-line-drifts '1i // mut: one line added at the top of the ack shim' "$ACKSHIM"

echo
# --- descriptors and permission: the register must read the shipped state, not assume it -------------
# Increment 24 inverts three of these. The gate is now open and permission is a predicate rather than a
# literal, so what a reader must not be able to do is move a pair OUTSIDE the authorization: close a gate the
# owner opened, name a wire the owner did not approve, or widen the approval list past the four.
expect_red descriptor-row-dropped  '/Rx\(4, 4, "eServer_LOGIN_FAILED_MISS_MATCH_PROTOCOL_VERSION_ACK"/d' "$REGISTER"
expect_red permission-granted-a-hazard 's#return \(raw == 377 && logical == 815\)#return (raw == 46 \&\& logical == 604) || (raw == 377 \&\& logical == 815)#' "$REGISTER" I09b
expect_red rx-gate-closed          's#public static bool EnableRxTranslation = true;#public static bool EnableRxTranslation = false;#' "$CONF" J01
expect_red tx-gate-closed          's#public static bool EnableTxTranslation = true;#public static bool EnableTxTranslation = false;#' "$CONF" J01
expect_red approval-list-widened   's#new KeyValuePair<ushort, ushort>\(1800, 1203\)#new KeyValuePair<ushort, ushort>(1800, 1203), new KeyValuePair<ushort, ushort>(46, 604)#' "$MANIFEST" E07
expect_red exclusion-authorized    's#new KeyValuePair<ushort, ushort>\(217, 716\)#new KeyValuePair<ushort, ushort>(1004, 429)#' "$MANIFEST" J03

echo
# --- a hand-edited register must not survive a run ---------------------------------------------------
expect_red tsv-hijack-cell-edited     's#eServer_GET_AVATAR_ITEMS_REQ#eServer_GET_NICKNAME_REQ#' "$TSV"
expect_red tsv-reason-code-added      's#\tNONE$#\tTRUE_LOGICAL_NOT_CASED#' "$TSV"
expect_red tsv-row-deleted            '/^46/ { /^46\t/d }' "$TSV"
expect_red tsv-header-tally-edited    's#TRUE_LOGICAL_NOT_CASED=53#TRUE_LOGICAL_NOT_CASED=54#' "$TSV"
expect_red tsv-header-bodystatus-edited 's#60 PARSES it#61 PARSES it#' "$TSV"
expect_red tsv-header-arithmetic-edited 's#735 = 102 identity#735 = 103 identity#' "$TSV"
expect_red tsv-header-coverage-edited 's#0 of them appear#12 of them appear#' "$TSV"
expect_red tsv-header-basis-edited    's#hazard rows: 0 of them resolve#hazard rows: 7 of them resolve#' "$TSV" A14
expect_red tsv-basis-cell-edited      's#\t-\tRAW_TO_SWITCH\t#\t-\tRESOLVED_BEFORE_SWITCH\t#' "$TSV" A13
expect_red tsv-column-header-removed  '/^raw_wire\t/d' "$TSV"

echo
# --- Increment 19's depth-2 frame: one call below the dispatcher, in the handler sources ---------------
# The eight depth-2 columns are the register's claim about code it never runs, so each one is mutated where
# it is read: the signature that names the frame reader, the body that consumes it, the reply it sends, the
# account it touches and the database word it contains. Every control names the check that has to notice.
DUP_TARGET='s#^\t\tpublic static void Handle_ItemDetailInfo\(ClientConnection Client, PacketReader reader, byte last\)$#\t\tpublic static void Handle_ItemDetailInfo(ClientConnection Client, PacketReader reader, byte last) { Client.SendAsync(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK(last)); }\n&#'
expect_red d2-reader-param-renamed       's#Handle_BuyItem\(ClientConnection Client, PacketReader reader, byte last\)#Handle_BuyItem(ClientConnection Client, PacketReader frameBytes, byte last)#' "$SHOPH" K04
expect_red d2-database-word-added        's#(Client\.SendAsync\(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK\(last\)\);)#\1\n\t\t\tMySqlCommand mutCmd = new MySqlCommand();#' "$CSHOPH" K05
expect_red d2-account-write-added        's#(Client\.SendAsync\(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK\(last\)\);)#\1\n\t\t\tClient.CurrentAccount.LastPingTime = 1;#' "$CSHOPH" K05
expect_red d2-reply-added                's#(Client\.SendAsync\(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK\(last\)\);)#\1\n\t\t\tClient.SendAsync(new ShopBuyItemFail_New(last));#' "$CSHOPH" K04
expect_red d2-target-made-ambiguous      "$DUP_TARGET" "$CSHOPH" K01
expect_red tsv-depth2-site-line-edited   's#ShopHandle\.cs:23#ShopHandle.cs:24#' "$TSV" K03
expect_red tsv-depth2-packet-renamed     's#COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK#MutatedAckNoWhereDeclared#' "$TSV" K08
expect_red tsv-depth2-reads-edited       's#ShopHandle\.cs:23\tYES\tPARSES#ShopHandle.cs:23\tYES\tNO#' "$TSV" I04

echo
# --- Increment 20's depth-3 frame: eight columns about code nobody runs ------------------------------
# Each of these hand-edits one depth-3 cell or one depth-3 number in the header and names the Section L
# check that has to notice. The anchors pair a cell with its neighbour (`:326\t1\tNO_READER_PARAM`) because
# NO_READER_PARAM appears 57 times in this register and a bare substitution would edit the depth-2 column
# with it, which tests depth 2 and not the claim being made.
expect_red tsv-depth3-site-edited      's#CoupleHandle\.cs:665\t1\tNO_READER_PARAM#CoupleHandle.cs:666\t1\tNO_READER_PARAM#' "$TSV" L02
expect_red tsv-depth3-frame-edited     's#GameRoomHandle\.cs:326\t1\tNO_READER_PARAM#GameRoomHandle.cs:326\t1\tPARSES#' "$TSV" L07
expect_red tsv-depth3-packet-renamed   's#GET_AVATAR_ITEMS_ACK#MutatedAckNoWhereDeclared#' "$TSV" L10
expect_red tsv-depth3-db-demoted       's#CoupleHandle\.cs:665\t1\tNO_READER_PARAM\tNO\t-\tNONE\tDIRECT#CoupleHandle.cs:665\t1\tNO_READER_PARAM\tNO\t-\tNONE\tNO#' "$TSV" L04
expect_red tsv-depth3-revisit-sum      's#why 18 = 15 \+ 3#why 18 = 16 + 3#' "$TSV" L12
expect_red tsv-depth3-counterfactual   's#would read 10 instead of 9#would read 10 instead of 11#' "$TSV" L12
expect_red tsv-depth3-extra-cell       's#^(46\t.*)#\1\tSPURIOUS_CELL#' "$TSV" A04

echo
# --- and the register itself must move when an authority moves ---------------------------------------
expect_register_moves new-colliding-manifest-entry  "s#[ \t]+new Entry\(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 604\)#\t\t\tnew Entry(\"eServer_SYNTHETIC_HAZARD\", 429, 1801),\n\t\t\tnew Entry(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 604)#" "$MANIFEST"
expect_register_moves case-label-renamed            's#case Opcodes\.eServer_GET_AVATAR_ITEMS_REQ:#case Opcodes.eServer_GET_SERVERSETTING_INFO_ACK:#' "$CONN"
expect_register_moves guard-name-dropped-register   's# num != \(ushort\)Opcodes\.eServer_LIVE_MSG && ##' "$CONN"
expect_register_moves permission-widened-register   's#return \(raw == 377 && logical == 815\)#return (raw == 377 \&\& logical == 815) || (raw == 46 \&\& logical == 604)#' "$REGISTER"
expect_register_moves ack-key-added-register        "s#[ \t]+\{ \(ushort\)Opcodes\.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_REQ,\s*\(ushort\)Opcodes\.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_ACK \},#\t\t\t{ (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO, (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO },\n\t\t\t{ (ushort)Opcodes.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_REQ, (ushort)Opcodes.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_ACK },#" "$ACKSHIM"
expect_register_moves body-delegation-removed       's#^\t\t\t\t\tItemHandle\.Handle_GetAvatarItems\(this, packetReader, b\);#\t\t\t\t\tbreak;#' "$CONN"
expect_register_moves fallthrough-partner-removed-register 's#^\t\t\t\tcase Opcodes\.eServer_QUICK_JOIN_EX_REQ:#\t\t\t\t// mut: the fall-through partner is gone#' "$CONN"
# shipped_rx_basis has to be read, not remembered: approving a hazard wire for real must move that one cell
# and nothing in the frames below it, which is the column's whole claim (the number reaches a handler that
# was never meant to see it *unless* the shipped list resolves it first).
expect_moved_but_pinned approval-list-moves-only-the-basis-column \
  's#new KeyValuePair<ushort, ushort>\(1800, 1203\)#new KeyValuePair<ushort, ushort>(1800, 1203), new KeyValuePair<ushort, ushort>(46, 604)#' \
  "$MANIFEST" "$BASIS_RANGE" "$D2_RANGE" "the basis column is read from the shipped approval list rather than carried over from the last run"

echo
# --- the depth-2 columns specifically, and the one case where the generator must write nothing ---------
expect_depth2_moved d2-signature-rename-moves-register 's#Handle_BuyItem\(ClientConnection Client, PacketReader reader, byte last\)#Handle_BuyItem(ClientConnection Client, PacketReader frameBytes, byte last)#' "$SHOPH"
expect_depth2_moved d2-database-word-moves-register    's#(Client\.SendAsync\(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK\(last\)\);)#\1\n\t\t\tMySqlCommand mutCmd = new MySqlCommand();#' "$CSHOPH"
expect_depth2_moved d2-account-write-moves-register    's#(Client\.SendAsync\(new COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_ACK\(last\)\);)#\1\n\t\t\tClient.CurrentAccount.LastPingTime = 1;#' "$CSHOPH"
expect_generator_refuses d2-ambiguous-target-refused   "$DUP_TARGET" "$CSHOPH" "resolves to 2 definitions"

echo
# --- Increment 20's depth-3 columns, read from the files only depth 3 opens ---------------------------
# TryCreateRoomForQuickJoin (GameRoomHandle.cs:326) is the depth-3 body of row 63 and WeddingSuitForDivorce
# (CoupleHandle.cs:665) is the depth-3 body of row 46; neither is a depth-2 target of any row, so a mutation
# inside one of them is a change the register can only see by reading a frame deeper than Increment 19 did.
# The edits that land on an existing line rather than adding one are deliberate: inserting a line shifts the
# :NNN coordinates below it, and a control that passes because a citation moved is not measuring the rule.
DUP3_TARGET='s#^\t\tprivate static bool TryCreateRoomForQuickJoin\(ClientConnection Client, int roomkindid, byte last\)$#\t\tprivate static bool TryCreateRoomForQuickJoin(ClientConnection Client, int roomkindid, byte last) { return false; }\n\t\tprivate static bool TryCreateRoomForQuickJoin(ClientConnection Client, int roomkindid, byte last)#'
expect_depth3_only_moved d3-reply-added-only-depth3-sees-it \
  's#^\t\t\t\t\tmySqlCommand\.CommandText = "usp_weddingSuitForDivorce";#\t\t\t\t\tClient.SendAsync(new CashPointAck());\n\t\t\t\t\tmySqlCommand.CommandText = "usp_weddingSuitForDivorce";#' "$COUPLEH"
expect_depth3_moved d3-account-write-moves-register \
  's#Log\.Error\("Invalid RoomKind ID:#currentAccount.InGame = true; Log.Error("Invalid RoomKind ID:#' "$GROOMH"
expect_depth3_moved d3-further-call-moves-register \
  's#Log\.Error\("Invalid RoomKind ID:#ItemHandle.getCurrentAvatarInfo(currentAccount, false, last); Log.Error("Invalid RoomKind ID:#' "$GROOMH"
# The frame column is the one claim Increment 20 is actually made of, so it is pinned from both sides: a
# declared PacketReader parameter has to move it, and a local *named* reader that is not a parameter has to
# leave it exactly where it was.
expect_depth3_moved d3-reader-param-added-moves-frame \
  's#^\t\tprivate static bool TryCreateRoomForQuickJoin\(ClientConnection Client, int roomkindid, byte last\)#\t\tprivate static bool TryCreateRoomForQuickJoin(ClientConnection Client, PacketReader reader, int roomkindid, byte last)#' "$GROOMH"
expect_moved_but_pinned d3-reader-named-local-does-not-reach-frame 's#Log\.Error\("Invalid RoomKind ID:#MySqlDataReader reader = new MySqlCommand().ExecuteReader(); reader.Read(); Log.Error("Invalid RoomKind ID:#' \
  "$GROOMH" 39-39 35-35 "the frame rule reads the declared parameter type and not an identifier called reader"
expect_generator_refuses d3-ambiguous-target-refused   "$DUP3_TARGET" "$GROOMH" "resolves to 2 definitions"

echo
echo "=== repository untouched by these controls"
drift=0
for pair in "${BEFORE[@]}"; do
  want=${pair%%$'\t'*}; f=${pair#*$'\t'}
  got=$(sha "$f")
  if [ "$got" = "$want" ]; then echo "  unchanged  $f"; else echo "  DRIFTED    $f"; drift=1; fi
done
[ "$drift" -eq 0 ] || results+=("FAIL guard: a shipped file drifted during the controls")

echo
printf '%s\n' "${results[@]}"
for r in "${results[@]}"; do case "$r" in FAIL*) exit 1;; esac; done
echo "all ${#results[@]} misdispatch-register mutation controls behaved as expected (increments 13, 19, 20 and 24)"

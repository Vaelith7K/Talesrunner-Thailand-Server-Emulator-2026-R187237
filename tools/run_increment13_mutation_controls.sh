#!/usr/bin/env bash
# Task 13 Increment 13 — mutation controls for the misdispatch hazard register.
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
# including for the two columns a reader might otherwise believe were typed by hand.
#
# The repository is never modified: mutations land only in the mirror, every mutated file is restored from
# its own pristine copy after its control, and all source files are re-hashed at the end; a drifted hash
# fails the run.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry or grants an
# activation permission. The mirror is throwaway text; the shipped tree stays exactly as it is.
#
# Usage: bash tools/run_increment13_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i13_mutations"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
ACKSHIM=AgentServer/AgentServer.Packet/PackedAckMap.cs
LOBBYSHIM=AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs
REGISTER="$OP/LoginPathRegister.cs"
CONF=AgentServer/AgentServer/Conf.cs
MANIFEST="$OP/R187237OpcodeTable.cs"
ENUM="$OP/Opcodes.cs"
SUITE=tools/tests/MisdispatchHazardAcceptance.cs
TSV=reports/Task12/Task13/Task13_Increment13_MisdispatchHazardRegister.tsv
GEN=tools/gen_misdispatch_hazard_register.js

# Compiled: the shipped code whose numbers the register's arithmetic rests on. Text-only: what only a live
# connection can show, read as source by both the generator and the suite.
COMPILED=("$CONF" "$ENUM" "$OP/OpcodeRxResolver.cs" "$OP/OpcodeTxResolver.cs" "$MANIFEST" "$OP/ProtocolProfile.cs")
TEXT_ONLY=("$CONN" "$ACKSHIM" "$LOBBYSHIM" "$REGISTER")
ALL=("${COMPILED[@]}" "${TEXT_ONLY[@]}" "$SUITE" "$TSV" "$GEN")

rm -rf "$WORK"
mkdir -p "$REPO/tools/tests" "$REPO/reports/Task12/Task13" "$REPO/bin"
sha() { sha256sum "$1" | cut -d' ' -f1; }

cp -a AgentServer "$REPO/AgentServer"
cp -f "$TSV" "$REPO/$TSV"
cp -f "$GEN" "$REPO/$GEN"
cp -f "$SUITE" "$REPO/$SUITE"
[ -f bin/settings.ini ] && cp -f bin/settings.ini "$REPO/bin/settings.ini"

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
if ! (cd "$REPO" && "$WORK/base.exe") > "$WORK/base.run.log" 2>&1; then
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

expect_red () { # <label> <sed-program> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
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
  (cd "$REPO" && "$WORK/$label.exe") > "$log" 2>&1
  restore_mutation "$rel"
  local n
  n=$(grep -ac '^FAIL' "$log")
  if [ "${n:-0}" -eq 0 ]; then
    results+=("FAIL $label: the suite stayed green although a shipped fact was broken")
    tail -4 "$log"
    return
  fi
  results+=("OK   $label ($n assertion(s) red): $(grep -a '^FAIL' "$log" | head -1 | cut -c1-124)")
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
# --- descriptors and permission: the register must read the shipped literals, not assume them -------
expect_red descriptor-row-dropped  '/Rx\(4, 4, "eServer_LOGIN_FAILED_MISS_MATCH_PROTOCOL_VERSION_ACK"/d' "$REGISTER"
expect_red permission-granted      's#activationPermission: false#activationPermission: true#' "$REGISTER"
expect_red rx-gate-opened          's#public static bool EnableRxTranslation = false;#public static bool EnableRxTranslation = true;#' "$CONF"
expect_red tx-gate-opened          's#public static bool EnableTxTranslation = false;#public static bool EnableTxTranslation = true;#' "$CONF"

echo
# --- a hand-edited register must not survive a run ---------------------------------------------------
expect_red tsv-hijack-cell-edited     's#eServer_GET_AVATAR_ITEMS_REQ#eServer_GET_NICKNAME_REQ#' "$TSV"
expect_red tsv-reason-code-added      's#\tNONE$#\tTRUE_LOGICAL_NOT_CASED#' "$TSV"
expect_red tsv-row-deleted            '/^46/ { /^46\t/d }' "$TSV"
expect_red tsv-header-tally-edited    's#TRUE_LOGICAL_NOT_CASED=53#TRUE_LOGICAL_NOT_CASED=54#' "$TSV"
expect_red tsv-header-bodystatus-edited 's#61 PARSES it#62 PARSES it#' "$TSV"
expect_red tsv-header-arithmetic-edited 's#735 = 101 identity#735 = 102 identity#' "$TSV"
expect_red tsv-header-coverage-edited 's#0 of them appear#12 of them appear#' "$TSV"
expect_red tsv-column-header-removed  '/^raw_wire\t/d' "$TSV"

echo
# --- and the register itself must move when an authority moves ---------------------------------------
expect_register_moves new-colliding-manifest-entry  "s#[ \t]+new Entry\(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 604\)#\t\t\tnew Entry(\"eServer_SYNTHETIC_HAZARD\", 429, 1801),\n\t\t\tnew Entry(\"eServer_MOTION_QUICKSLOT_UPDATE_REQ\", 46, 604)#" "$MANIFEST"
expect_register_moves case-label-renamed            's#case Opcodes\.eServer_GET_AVATAR_ITEMS_REQ:#case Opcodes.eServer_GET_SERVERSETTING_INFO_ACK:#' "$CONN"
expect_register_moves guard-name-dropped-register   's# num != \(ushort\)Opcodes\.eServer_LIVE_MSG && ##' "$CONN"
expect_register_moves permission-flipped-register   's#activationPermission: false#activationPermission: true#' "$REGISTER"
expect_register_moves ack-key-added-register        "s#[ \t]+\{ \(ushort\)Opcodes\.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_REQ,\s*\(ushort\)Opcodes\.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_ACK \},#\t\t\t{ (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO, (ushort)Opcodes.eServer_GET_MEMBERSHIPITEM_INFO },\n\t\t\t{ (ushort)Opcodes.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_REQ, (ushort)Opcodes.eServer_MESSAGE_GET_FRIEND_ADD_COUNT_ACK },#" "$ACKSHIM"
expect_register_moves body-delegation-removed       's#^\t\t\t\t\tItemHandle\.Handle_GetAvatarItems\(this, packetReader, b\);#\t\t\t\t\tbreak;#' "$CONN"
expect_register_moves fallthrough-partner-removed-register 's#^\t\t\t\tcase Opcodes\.eServer_QUICK_JOIN_EX_REQ:#\t\t\t\t// mut: the fall-through partner is gone#' "$CONN"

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
echo "all ${#results[@]} increment-13 mutation controls behaved as expected"

#!/usr/bin/env bash
# Task 13 Increment 11 — mutation controls for the dispatch-basis acceptance suite.
#
# Each control copies the files the suite compiles and the five it reads as text into a scratch mirror
# under $TEMP, breaks ONE shipped fact there, and requires the suite to go red. A control that stays
# green means the assertion it targets is decorative, so this script — not the green run — is the
# evidence that Increment 11's basis checks bite.
#
# The repository is never modified: mutations land only in the mirror, every mutated file is restored
# from its own pristine copy after its control, and all source files are re-hashed at the end; a
# drifted hash fails the run.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry or
# grants an activation permission. The mirror is throwaway text; the shipped tree stays exactly as it is.
#
# Usage: bash tools/run_increment11_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
WORK="${TEMP:-/tmp}/trth13i11_mutations"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
PAM=AgentServer/AgentServer.Packet/PackedAckMap.cs
LOBBY=AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs
EMPTYACK=AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs
REGISTER="$OP/LoginPathRegister.cs"
SUITE=tools/tests/DispatchBasisAcceptance.cs

# The suite compiles the six production files that stand alone and reads five more as text. Text-only
# files never enter the build, so a textual mutation of one is a faithful simulation of an edit to it.
COMPILED=(
  AgentServer/AgentServer/Conf.cs
  "$OP/Opcodes.cs" "$OP/OpcodeRxResolver.cs" "$OP/OpcodeTxResolver.cs"
  "$OP/R187237OpcodeTable.cs" "$OP/ProtocolProfile.cs" "$OP/BroadTestMappingSet.cs"
)
TEXT_ONLY=("$CONN" "$PAM" "$LOBBY" "$EMPTYACK" "$REGISTER")
ALL=("${COMPILED[@]}" "${TEXT_ONLY[@]}" "$SUITE" tools/tests/AuthorizationArgs.cs tools/approved_activation_set.js)

rm -rf "$WORK"
mkdir -p "$REPO/tools/tests"
sha() { sha256sum "$1" | cut -d' ' -f1; }

# The whole AgentServer tree is mirrored because one check (H05) asks the shipped sources themselves
# whether anything calls the gated activation factory; that question must be asked of a tree, not a
# file list the control script happens to remember.
cp -a AgentServer "$REPO/AgentServer"
for f in "${ALL[@]}"; do
  mkdir -p "$REPO/$(dirname "$f")"
  cp -f "$f" "$REPO/$f"
done
[ -f bin/settings.ini ] && cp -f bin/settings.ini "$REPO/bin/settings.ini"

BEFORE=()
for f in "${ALL[@]}" bin/settings.ini; do
  [ -f "$f" ] && BEFORE+=("$(sha "$f")	$f")
done
# The flags are taken once, from the untouched mirror, and frozen for every control: a control is only
# evidence if shipped behaviour diverges from the authorization the owner wrote down, so re-deriving the
# flags from the mutated copy would move the yardstick along with the thing being measured.
FLAGS="$(cd "$REPO" && node tools/approved_activation_set.js --flags)"
if [ -z "$FLAGS" ]; then
  echo "MIRROR REJECTED: the authorization module produced no flags inside the mirror, so every suite run would fail closed for the wrong reason" >&2
  exit 1
fi

compile () { # <out-exe>
  local exe="$1" f
  local args=()
  for f in "${COMPILED[@]}"; do args+=("$REPO/$f"); done
  args+=("$REPO/$SUITE" "$REPO/tools/tests/AuthorizationArgs.cs")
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
expect_red () { # <label> <sed-expr> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
  local log="$WORK/$label.run.log"
  cp -f "$REPO/$rel" "$REPO/$rel.orig"
  sed -E "$expr" "$REPO/$rel.orig" > "$REPO/$rel"
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
    return
  fi
  if ! compile "$WORK/$label.exe"; then
    results+=("FAIL $label: the mutated mirror did not compile")
    head -5 "$WORK/$label.exe.log"
    cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
    return
  fi
  (cd "$REPO" && "$WORK/$label.exe" $FLAGS) > "$log" 2>&1
  cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
  local n
  n=$(grep -ac '^FAIL' "$log")
  if [ "${n:-0}" -eq 0 ]; then
    results+=("FAIL $label: the suite stayed green although shipped behaviour was broken")
    tail -4 "$log"
    return
  fi
  results+=("OK   $label ($n assertion(s) red): $(grep -a '^FAIL' "$log" | head -1 | cut -c1-126)")
}

echo
# --- the defect this increment fixed: the two shims must not drift back onto different bases -------
expect_red ack-shim-moved-back-to-raw   's#PackedAckMap\.TrySendEmptyAck\(this, num#PackedAckMap.TrySendEmptyAck(this, wire#' "$CONN"
expect_red lobby-shim-moved-onto-raw    's#LobbyUnhandledHandle\.TryHandle\(this, num#LobbyUnhandledHandle.TryHandle(this, wire#' "$CONN"
expect_red resolve-step-removed         's#num = Profile\.Rx\.Resolve\(wire, out rxMappingApplied\);#// the boundary resolve is gone#' "$CONN"

echo
# --- the rejected alternative: raw numbers pasted into the dispatcher ------------------------------
expect_red raw-number-case-added        's#^\t\t\t\tdefault:$#\t\t\t\tcase 561:\n\t\t\t\t\tbreak;\n\t\t\t\tdefault:#' "$CONN"
expect_red unhandled-strike-removed     's#DDOS_Filter\(IP, 2\);#// strike removed#' "$CONN"

echo
# --- the naming and documentation that state which basis the shim takes ----------------------------
expect_red map-renamed-to-wires      's#ReqOpcodeToAckOpcode#ReqWireToAckWire#g' "$PAM"
expect_red stub-map-renamed-to-wires 's#AckOpcodeIntCount#AckWireIntCount#g' "$PAM"
expect_red param-renamed-to-wire     's#ClientConnection client, ushort opcode,#ClientConnection client, ushort wire,#' "$PAM"
expect_red comparisons-use-wire      's#if \(opcode ==#if (wire ==#g' "$PAM"
expect_red doc-contract-removed      's#so callers must pass the value AFTER Profile\.Rx\.Resolve, never the client wire\.#so callers pass whatever number they have.#' "$PAM"
expect_red lobby-doc-claim-restored  's#/// Catch-all lobby stubs ported from KR_TR_SRC\.$#/// Catch-all lobby stubs ported from KR_TR_SRC, using Thai wire opcodes (this Agent stores shuffled wire IDs directly in Opcodes).#' "$LOBBY"

echo
# --- the measurements the fix was justified by, which must not be quietly re-broken ----------------
expect_red lobby-numeric-label-dropped 's#case 2209:#// 2209 label dropped#' "$LOBBY"
expect_red frame-sanity-bound-lowered  's#(wire >=) 8192#\1 1024#' "$CONN"
expect_red dead-fork-basis-changed     's#\(wire == 690\)#(num == 690)#' "$CONN"
expect_red tx-chain-guard-removed      's#if \(map\.ContainsKey\(pair\.Value\)\)#if (map.ContainsKey(ushort.MaxValue))#' "$OP/OpcodeTxResolver.cs"

echo
# --- POST-ACTIVATION NOTE (Increment 24) ----------------------------------------------------------
# These three controls were written when the gates were closed and both approval lists empty, so the
# tree they mutated no longer contains that text. The defect class survives the arming unchanged —
# a gate that disagrees with the lists it gates, a shipped list that is not the authorized one, a
# permission claimed by rows the authorization does not name — so each program now breaks the armed
# state instead, and each still has to make its own suite red.
expect_red rx-gate-closed-over-armed-lists 's#public static bool EnableRxTranslation = true;#public static bool EnableRxTranslation = false;#' AgentServer/AgentServer/Conf.cs
expect_red approval-entry-added 's#new KeyValuePair<ushort, ushort>\(217, 716\)#new KeyValuePair<ushort, ushort>(561, 771), new KeyValuePair<ushort, ushort>(217, 716)#' "$OP/R187237OpcodeTable.cs"
expect_red permission-granted-to-every-rx-row 's#activationPermission: IsOwnerApproved\(ProtocolDirection\.Rx, raw, logical\)#activationPermission: true#' "$REGISTER"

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
echo "all ${#results[@]} increment-11 mutation controls behaved as expected"

#!/usr/bin/env bash
# Task 13 Increment 10 — mutation controls for the LIVE_MSG activation acceptance suite.
#
# Each control copies the files the suite compiles (and the two it reads as text) into a scratch
# mirror under $TEMP, breaks ONE shipped fact there, and requires the suite to go red. A control
# that stays green means the assertion it targets is decorative, so this script — not the green run
# — is the evidence that Increment 10's checks actually bite. Since Increment 24 the tree is armed,
# so the controls break the armed state (see the POST-ACTIVATION NOTE below) rather than the
# dormancy this increment originally asserted.
#
# The repository is never modified: mutations land only in the mirror, and every source file the
# controls touch is re-hashed at the end; a drifted hash fails the run.
#
# Nothing here starts a client or a server, sends a packet, performs a login, reads or produces a
# real capture, opens a translation gate, adds an approval entry or grants an activation permission.
# The mirror is throwaway text; the shipped tree stays exactly as it is.
#
# Usage: bash tools/run_increment10_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
WORK="${TEMP:-/tmp}/trth13i10_mutations"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
CONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
SUITE=tools/tests/LiveMsgActivationPacketAcceptance.cs
# Since Increment 24 the suite reads the authorization through the generated AuthorizationArgs header,
# so the mirror has to compile that file too — a controls run that cannot build proves nothing about
# whether its assertions bite.
AUTHARGS=tools/tests/AuthorizationArgs.cs
AUTHOR=tools/approved_activation_set.js

# The suite compiles 16 production files and reads 2 more as text; ClientConnection.cs is only ever
# read, never compiled, which is why a textual mutation of it is a faithful simulation of an edit.
COMPILED=(
  AgentServer/AgentServer/Conf.cs
  "$OP/Opcodes.cs" "$OP/ProtocolEvidence.cs" "$OP/ProtocolMappingDescriptor.cs"
  "$OP/ProtocolNamespaceRegistry.cs" "$OP/ProtocolDomainValidator.cs"
  "$OP/ActivationCandidateSet.cs" "$OP/ActivationSetVeto.cs"
  "$OP/OperatorActivationAuthorization.cs" "$OP/ActivationFactory.cs"
  "$OP/MappingAdmissionCatalog.cs" "$OP/LoginPathRegister.cs"
  "$OP/OpcodeRxResolver.cs" "$OP/OpcodeTxResolver.cs"
  "$OP/R187237OpcodeTable.cs" "$OP/ProtocolProfile.cs" "$OP/BroadTestMappingSet.cs"
)
TEXT_ONLY=("$CONN")

rm -rf "$WORK"
mkdir -p "$REPO/$OP" "$REPO/AgentServer" "$REPO/AgentServer.Network.Connection" "$REPO/tools/tests" "$REPO/bin"
sha() { sha256sum "$1" | cut -d' ' -f1; }

BEFORE=()
mirror () {
  local f
  for f in "${COMPILED[@]}" "${TEXT_ONLY[@]}" "$SUITE" "$AUTHARGS" "$AUTHOR"; do
    mkdir -p "$REPO/$(dirname "$f")"
    cp -f "$f" "$REPO/$f"
  done
  [ -f bin/settings.ini ] && cp -f bin/settings.ini "$REPO/bin/settings.ini"
  for f in "${COMPILED[@]}" "${TEXT_ONLY[@]}" "$SUITE" "$AUTHARGS" "$AUTHOR" bin/settings.ini; do
    [ -f "$f" ] || continue
    BEFORE+=("$(sha "$f")	$f")
  done
}
mirror
# The flags are taken once, from the untouched mirror, and then frozen for every control: the point of a
# control is that shipped behaviour diverges from the authorization the owner wrote down, so re-deriving
# the flags from the mutated copy would move the yardstick along with the thing being measured.
FLAGS="$(cd "$REPO" && node "$AUTHOR" --flags)"
if [ -z "$FLAGS" ]; then
  echo "MIRROR REJECTED: the authorization module produced no flags inside the mirror, so every suite run would fail closed for the wrong reason" >&2
  exit 1
fi

compile () { # <out-exe>
  local exe="$1" f
  local args=()
  for f in "${COMPILED[@]}"; do args+=("$REPO/$f"); done
  args+=("$REPO/$SUITE" "$REPO/$AUTHARGS")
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
  results+=("OK   $label ($n assertion(s) red): $(grep -a '^FAIL' "$log" | head -1 | cut -c1-120)")
}

echo
# --- POST-ACTIVATION NOTE (Increment 24) ---------------------------------------------------------
# Increment 10 wrote its first three controls against a dormant tree: "no LIVE_MSG approval entry",
# "the RX gate closed", "no activation permission". The owner has since armed exactly that state, so
# those programs match nothing and each control would report "the mutation changed nothing".
# Re-pointing keeps the defect class and flips the polarity of the shipped fact: the control now
# breaks the armed state in the direction the suite is supposed to notice — an approved pair that
# disappears, a gate that closes over lists still armed with it, a permission granted to rows the
# authorization does not name. A control whose program matches nothing is reported as a failure.
expect_red live-msg-approval-entry-dropped 's#, new KeyValuePair<ushort, ushort>\(1761, 1129\)##' "$OP/R187237OpcodeTable.cs"
expect_red rx-gate-closed-over-armed-lists 's#public static bool EnableRxTranslation = true;#public static bool EnableRxTranslation = false;#' AgentServer/AgentServer/Conf.cs
expect_red permission-granted-to-every-rx-row 's#activationPermission: IsOwnerApproved\(ProtocolDirection\.Rx, raw, logical\)#activationPermission: true#' "$OP/LoginPathRegister.cs"
expect_red factory-wired-in      's#num = Profile\.Rx\.Resolve\(wire, out rxMappingApplied\);#num = ActivationFactory.Activate(null, null, null).Rx.Resolve(wire);#' "$CONN"

echo
# --- the shipped guard: the exact thing Increment 10 would rely on --------------------------------
expect_red live-msg-removed-from-guard 's# && num != \(ushort\)Opcodes\.eServer_LIVE_MSG##' "$CONN"
expect_red guard-moved-onto-raw-basis  's#num != \(ushort\)Opcodes\.eServer_LIVE_MSG#wire != (ushort)Opcodes.eServer_LIVE_MSG#' "$CONN"
expect_red live-msg-case-deleted       's#case Opcodes\.eServer_LIVE_MSG:#case Opcodes.eServer_LIVE_MSG_RENAMED:#' "$CONN"

echo
# --- the evidence bar and the structural gates ------------------------------------------------------
expect_red name-matched-admitted 's#reason = "name match alone is insufficient";#reason = "name match alone is insufficient"; status = AdmissionStatus.Admitted;#' "$OP/MappingAdmissionCatalog.cs"
expect_red chain-guard-removed   's#if \(map\.ContainsKey\(pair\.Value\)\)#if (map.ContainsKey(ushort.MaxValue))#' "$OP/OpcodeRxResolver.cs"
expect_red chain-veto-bypassed   's#bool accepted = findings\.Count == 0;#bool accepted = !findings.Any(f => f.Category == ActivationFindingCategory.Evidence);#' "$OP/ActivationSetVeto.cs"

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
echo "all ${#results[@]} increment-10 mutation controls behaved as expected"

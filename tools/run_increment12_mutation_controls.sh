#!/usr/bin/env bash
# Task 13 Increment 12 — mutation controls for the operator-surface acceptance suite.
#
# Each control copies the files the suite compiles, the files it reads as text, its register and its
# authorities into a scratch mirror under $TEMP, breaks ONE shipped fact there, and requires the suite to
# go red. A control that stays green means the assertion it targets is decorative, so this script — not
# the green run — is the evidence that Increment 12's surface-truth checks bite.
#
# The last control is different: it adds a NEW false "wire <n>" comment and re-runs the census generator
# inside the mirror, requiring the register to move. That is the proof that the register is an instrument
# and not a transcription.
#
# The repository is never modified: mutations land only in the mirror, every mutated file is restored from
# its own pristine copy after its control, and all source files are re-hashed at the end; a drifted hash
# fails the run.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, reads or
# produces a real capture, touches a database, opens a translation gate, adds an approval entry or grants
# an activation permission. The mirror is throwaway text; the shipped tree stays exactly as it is.
#
# Usage: bash tools/run_increment12_mutation_controls.sh   (from project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
NODE="${NODE:-node}"
WORK="${TEMP:-/tmp}/trth13i12_mutations"
REPO="$WORK/repo"
OP=AgentServer/AgentServer.Structuring.Opcode
FORM=AgentServer/AgentServer/Form1.cs
LOBBY=AgentServer/AgentServer.Packet/LobbyHandle.cs
ACK=AgentServer/AgentServer.Packet.Send/GameOptionGetAck.cs
REAPER=AgentServer/AgentServer/SocketCheck.cs
COMMUNITY=CommunityAgentServer/CommunityAgentServer/Program.cs
REGISTER="$OP/LoginPathRegister.cs"
CONF=AgentServer/AgentServer/Conf.cs
MANIFEST="$OP/R187237OpcodeTable.cs"
SUITE=tools/tests/OperatorSurfaceAcceptance.cs
TSV=reports/Task12/Task13/Task13_Increment12_WireClaimCensus.tsv
CSV=csv/trgame_unpacked_opcode.csv

# Compiled: the shipped code that decides a basis or holds a setting. Text-only: what a form or a live
# connection can only show as source.
COMPILED=("$CONF" "$OP/Opcodes.cs" "$OP/OpcodeRxResolver.cs" "$OP/OpcodeTxResolver.cs" "$MANIFEST" "$OP/ProtocolProfile.cs" "$OP/BroadTestMappingSet.cs")
TEXT_ONLY=("$FORM" "$LOBBY" "$ACK" "$REAPER" "$REGISTER" "$COMMUNITY")
ALL=("${COMPILED[@]}" "${TEXT_ONLY[@]}" "$SUITE" "$CSV" "$TSV" tools/gen_wire_claim_census.js tools/tests/AuthorizationArgs.cs tools/approved_activation_set.js)

rm -rf "$WORK"
mkdir -p "$REPO/tools/tests" "$REPO/reports/Task12/Task13" "$REPO/csv" "$REPO/bin"
sha() { sha256sum "$1" | cut -d' ' -f1; }

cp -a AgentServer "$REPO/AgentServer"
cp -a CommunityAgentServer "$REPO/CommunityAgentServer"
cp -f "$CSV" "$REPO/$CSV"
cp -f "$TSV" "$REPO/$TSV"
cp -f tools/gen_wire_claim_census.js "$REPO/tools/gen_wire_claim_census.js"
cp -f "$SUITE" "$REPO/$SUITE"
# Since Increment 24 the suite reads the authorization through the generated AuthorizationArgs header,
# so the mirror has to carry and compile it — a controls run that cannot build proves nothing.
cp -f tools/tests/AuthorizationArgs.cs "$REPO/tools/tests/AuthorizationArgs.cs"
cp -f tools/approved_activation_set.js "$REPO/tools/approved_activation_set.js"
[ -f bin/settings.ini ] && cp -f bin/settings.ini "$REPO/bin/settings.ini"

BEFORE=()
for f in "${ALL[@]}" bin/settings.ini; do
  [ -f "$f" ] && BEFORE+=("$(sha "$f")	$f")
done
# Taken once from the untouched mirror and then frozen: a control is evidence only if shipped behaviour
# diverges from the authorization the owner wrote down, so re-deriving the flags from the mutated copy
# would move the yardstick along with the thing being measured.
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
expect_red () { # <label> <sed-program> <target-rel-path>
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
    results+=("FAIL $label: the suite stayed green although a shipped surface fact was broken")
    tail -4 "$log"
    return
  fi
  results+=("OK   $label ($n assertion(s) red): $(grep -a '^FAIL' "$log" | head -1 | cut -c1-120)")
}

expect_census_moves () { # <label> <sed-program> <target-rel-path>
  local label="$1" expr="$2" rel="$3"
  local out="$WORK/$label.census.tsv"
  cp -f "$REPO/$rel" "$REPO/$rel.orig"
  sed -E "$expr" "$REPO/$rel.orig" > "$REPO/$rel"
  if cmp -s "$REPO/$rel.orig" "$REPO/$rel"; then
    results+=("FAIL $label: the mutation changed nothing, so it tested nothing")
    cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
    return
  fi
  if ! "$NODE" "$REPO/tools/gen_wire_claim_census.js" "$out" > "$WORK/$label.gen.log" 2>&1; then
    results+=("FAIL $label: the generator did not run against the mirror")
    tail -5 "$WORK/$label.gen.log"
    cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
    return
  fi
  cp -f "$REPO/$rel.orig" "$REPO/$rel"; rm -f "$REPO/$rel.orig"
  local before after
  before=$(grep -c -v '^#' "$REPO/$TSV")
  after=$(grep -c -v '^#' "$out")
  if [ "$before" = "$after" ] && cmp -s "$REPO/$TSV" "$out"; then
    results+=("FAIL $label: the register did not move although a new wire claim was written into a source")
    return
  fi
  results+=("OK   $label: the regenerated register moved (rows $before -> $after), so the census is an instrument")
}

echo
# --- the false build claim must not be able to come back -------------------------------------------
expect_red title-claims-a-build-in-boot 's#^\t\t\t\tText = "TR SERVER : AgentServer";#\t\t\t\tText = "TR SERVER : AgentServer R186632";#' "$FORM"
expect_red label-claims-a-build-in-boot 's#^\t\t\t\ttitleLabel\.Text = "TR SERVER : AgentServer";#\t\t\t\ttitleLabel.Text = "TR SERVER : AgentServer R186632";#' "$FORM"
expect_red title-claims-a-build-in-designer 's#this\.Text = "TR SERVER : AgentServer";#this.Text = "TR SERVER : AgentServer R186632";#' "$FORM"
expect_red label-claims-a-build-in-designer 's#this\.titleLabel\.Text = "TR SERVER : AgentServer";#this.titleLabel.Text = "TR SERVER : AgentServer R187506";#' "$FORM"
expect_red build-name-reappears-in-a-comment 's#private bool Boot[(]#private bool Boot() // this server speaks R186632#' "$FORM"

echo
# --- the derived title must stay derived -----------------------------------------------------------
expect_red profile-hardcoded-in-title   's# \+ Conf\.ClientProfileId \+ # + "R187237" + #' "$FORM"
expect_red rx-ternary-inverted          's#\(Conf\.EnableRxTranslation \? "on" : "off"\)#\(Conf.EnableRxTranslation ? "off" : "on"\)#' "$FORM"
expect_red tx-fact-dropped-from-title   's# \+ "[^"]*tx:" \+ [(]Conf\.EnableTxTranslation \? "on" : "off"[)]##' "$FORM"
expect_red title-never-applied          's#ApplyServerTitle\(\);#;// the call that applies the title is gone#' "$FORM"
expect_red title-applied-before-config  's#^\t\t\tif [(]!Boot[()][)]#\t\t\tApplyServerTitle();\n\t\t\tif (!Boot())#' "$FORM"

echo
# --- the no-op reaper method must not come back ----------------------------------------------------
expect_red dead-reaper-method-and-call-both-return 's#^\t\t\tApplyServerTitle\(\);#\t\t\tSocketTimeoutCheck();#; s#private void ApplyServerTitle.*#private void SocketTimeoutCheck()\n\t\t{\n\t\t}#' "$FORM"
expect_red helper-body-emptied 's#private void ApplyServerTitle[(][)] .*#private void ApplyServerTitle() { }#' "$FORM"

echo
# --- the reaper that does exist must stay gated, configurable and observable -----------------------
expect_red reaper-registration-ungated 's#if \(Conf\.EnableTimedOutCheck\)#if (true)#' "$FORM"
expect_red reaper-threshold-baked      's#Conf\.TimedOutCheckTime#5000#' "$REAPER"
expect_red reaper-ini-read-dropped     's#Conf\.TimedOutCheckTime = Convert\.ToInt32.*#// the ini read of the threshold is gone#' "$FORM"
expect_red reaper-ini-read-guarded     's#Conf\.EnableTimedOutCheck = Convert\.ToBoolean#Conf.EnableTimedOutCheck = iniData["Server"].ContainsKey("EnableTimedOutCheck") \&\& Convert.ToBoolean#' "$FORM"
expect_red log-drops-reaper-facts      's# EnableTimedOutCheck=[{]3[}] TimedOutCheckTime=[{]4[}]##' "$FORM"
expect_red log-arguments-out-of-order  's#Conf\.EnableRxTranslation, Conf\.EnableTxTranslation, Conf\.EnableTimedOutCheck#Conf.EnableTxTranslation, Conf.EnableRxTranslation, Conf.EnableTimedOutCheck#' "$FORM"

echo
# --- the GAME_OPTION GET_ACK claim must stay on the right basis ------------------------------------
expect_red getack-log-claims-wire780  's#ack=logical815#ack=wire780#' "$LOBBY"
expect_red getack-comment-loses-basis 's#\(logical 815 =#(815 =#' "$LOBBY"
expect_red getack-comment-loses-blk6  's#R186632-era and unverified for R187237 [(]BLK-6[)]#verified for R187237#' "$LOBBY"
expect_red getack-stamps-the-raw-wire 's#ns\.WriteOP\(Opcodes\.eServer_GAME_OPTION_GET_ACK\);#ns.WriteOP((Opcodes)377);#' "$ACK"

echo
# --- POST-ACTIVATION NOTE (Increment 24) --------------------------------------------------------
# The three controls above used to break dormancy ("gate closed", "TX list empty", "no permission").
# That text no longer exists in an armed tree, so each one now breaks the armed state in the direction
# the suite is supposed to notice instead: a gate disagreeing with the lists it gates, an approved pair
# missing from the shipped list, permissions claimed by rows the authorization does not name.
# --- the register must stay generated, and the dormancy must stay dormancy -------------------------
expect_red census-claims-figure-hand-edited 's#claims=31#claims=99#' "$TSV"
expect_red census-verdict-word-hand-edited  's#MISMATCH#HAND_EDITED#g' "$TSV"
expect_census_moves new-false-wire-claim-added 's#^using LocalCommons.Network;#// Wire 1398 is the GAME_OPTION GET_ACK.\nusing LocalCommons.Network;#' "$ACK"
expect_red rx-gate-closed-over-armed-lists 's#public static bool EnableRxTranslation = true;#public static bool EnableRxTranslation = false;#' "$CONF"
expect_red approval-entry-dropped-from-tx-list 's#new KeyValuePair<ushort, ushort>\(815, 377\), ##' "$MANIFEST"
expect_red permission-granted-to-every-tx-row 's#activationPermission: IsOwnerApproved\(ProtocolDirection\.Tx, raw, logical\)#activationPermission: true#' "$REGISTER"
expect_red form-line-count-drifts 's#^\t\tprivate bool Boot[(]#\n\t\tprivate bool Boot(#' "$FORM"
expect_red lobby-line-count-drifts '/new GameOptionPayload[(][)];/d' "$LOBBY"
expect_red sibling-reaper-blinded 's#private static void SocketTimeoutCheck()#private static void SocketTimeoutCheckUnused()#' "$COMMUNITY"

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
echo "all ${#results[@]} increment-12 mutation controls behaved as expected"

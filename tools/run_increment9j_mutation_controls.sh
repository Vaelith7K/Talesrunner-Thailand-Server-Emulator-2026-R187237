#!/usr/bin/env bash
# Task 12 Increment 9J — mutation controls for the sensitive-capture redaction.
#
# Every control runs the 9J acceptance suites against a DELIBERATELY BROKEN COPY of one shipped
# file, held in $TEMP, and requires the suite to go red. A control that stays green proves the
# assertion it targets is decorative, so this script is the evidence that the 9J checks are
# load-bearing.
#
# The repository is never modified: each mutated copy is written under $TEMP, and every file the
# controls touch is re-hashed at the end — a drifted hash fails the run. Nothing here starts a
# client or a server, sends a packet, performs a login, reads or produces a real capture, or opens
# a translation gate.
#
# Usage: bash tools/run_increment9j_mutation_controls.sh   (from the project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
WORK="${TEMP:-/tmp}/trth12i9j_mutations"
MUT="$WORK/mut"
rm -rf "$WORK"
mkdir -p "$MUT"
cp -f packages/NetMsg.dll "$WORK/NetMsg.dll"
sha() { sha1sum "$1" | cut -d' ' -f1; }

DUMP=AgentServer/AgentServer.Network/ProtocolDump.cs
POLICY=AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs
LOGINHANDLE=AgentServer/AgentServer.Packet/LoginHandle.cs
CLIENTCONN=AgentServer/AgentServer.Network.Connection/ClientConnection.cs
ICONN=AgentServer/LocalCommons.Network/IConnection.cs
ACK=AgentServer/AgentServer.Packet.Send/LOGIN_AUTH_ACK_THAI.cs
INTAKE=tools/capture_intake.js
# The sibling files section J reads as text: any of them drifting would change what the inventory
# check proves, so they are hashed too.
SIB=()
for f in RelayServer/RelayServer.Network/UdpIntercept.cs \
         RelayServer/RelayServer.Network.Connection/ClientConnection.cs \
         RelayServer/RelayServer/RawUdpHost.cs \
         RelayServer/RelayServer/UdpHoneypot.cs \
         RelayServer/RelayServer.Network.Packet/UDPHandle.cs \
         CommunityAgentServer/CommunityAgentServer.Network/CmIntercept.cs \
         CommunityAgentServer/CommunityAgentServer.Network.C/ClientConnection.cs \
         CommunityAgentServer/CommunityAgentServer.Packet/CommonHandle.cs \
         LoadBalanceServer/LoadBalanceServer.Network.Conn/ClientConnection.cs \
         RoomServer/RoomServer/AgentServer.cs \
         RoomServer/LocalCommons.Network/IConnection.cs \
         LocalCommons/LocalCommons.Network/IConnection2.cs; do
  SIB+=("$f")
done
BEFORE=()
for f in "$DUMP" "$POLICY" "$LOGINHANDLE" "$CLIENTCONN" "$ICONN" "$ACK" "$INTAKE" "${SIB[@]}"; do
  BEFORE+=("$(sha "$f")	$f")
done

# The same production sources the 9J acceptance suite compiles.
prod_sources () {
  printf '%s\n' \
    AgentServer/AgentServer/Conf.cs \
    AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs \
    AgentServer/AgentServer.Network/ProtocolDump.cs \
    AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
    AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs \
    AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs \
    AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs \
    AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs \
    AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs \
    AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs \
    AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs \
    AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs \
    AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
    AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
    AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
    AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
    AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs
}

build_csc_args () { # <replacement-abs> <replaced-rel> <out-exe>
  local rep="$1" rel="$2" exe="$3"
  printf '%s' "-nologo -target:exe -out:$exe -r:packages/NetMsg.dll "
  if [ -n "$rep" ]; then printf '%s ' "$rep"; fi
  while read -r f; do
    [ "$f" = "$rel" ] && continue
    printf '%s ' "$f"
  done < <(prod_sources)
  printf '%s' "tools/tests/CaptureRedactionAcceptance.cs tools/tests/AuthorizationArgs.cs"
}

compile () { # <exe> [replacement-abs replaced-rel]
  local exe="$1" rep="${2:-}" rel="${3:-}"
  local args=()
  [ -n "$rep" ] && args+=("$rep")
  while read -r f; do
    [ "$f" = "$rel" ] && continue
    args+=("$f")
  done < <(prod_sources)
  args+=(tools/tests/CaptureRedactionAcceptance.cs tools/tests/AuthorizationArgs.cs)
  "$CSC" -nologo -target:exe "-out:$exe" -r:packages/NetMsg.dll "${args[@]}" > "$exe.build.log" 2>&1
}

results=()
# expect_red <label> <command...>  — the command must fail, and its log must contain FAIL lines
expect_red () {
  local label="$1" log="$2" exe="$3"
  shift 3
  if "$@" > "$log" 2>&1; then
    results+=("FAIL $label: the suite stayed green although the shipped code was broken")
    return
  fi
  local n
  n=$(grep -ac '^FAIL' "$log")
  if [ "${n:-0}" -eq 0 ]; then
    results+=("FAIL $label: the run stopped but not one assertion went red (exit may be a crash)")
    tail -3 "$log"
    return
  fi
  results+=("OK   $label: $n assertion(s) went red")
  grep -a '^FAIL' "$log" | head -3
}

# The unmutated build: reused by every scan-only control, so those controls differ from production
# only in the one file the suite reads as text.
if ! compile "$WORK/base.exe"; then
  echo "BASE BUILD FAILED"; head -20 "$WORK/base.exe.build.log"; exit 1
fi
# The suite asks the owner's authorization before it will judge anything, so the flags come from the one
# module that holds that decision and are frozen for the whole run. Without them the suite refuses to
# run, which makes every control look red — the worst possible outcome for a controls script, because it
# reports 23 passing controls while proving nothing. So the unmutated suite has to be green first.
FLAGS="$(node tools/approved_activation_set.js --flags)"
if [ -z "$FLAGS" ]; then
  echo "PREFLIGHT FAILED: the authorization module produced no flags, so every control below would go red for the wrong reason" >&2
  exit 1
fi
if ! "$WORK/base.exe" $FLAGS > "$WORK/base.run.log" 2>&1; then
  echo "BASELINE (unmutated shipped sources) SHOULD HAVE PASSED"; tail -20 "$WORK/base.run.log"; exit 1
fi
echo "baseline: the unmutated 9J suite is green ($(grep -ac '^PASS' "$WORK/base.run.log") PASS lines) with the authorization flags supplied"

for id in fullbody_overrides_redaction verbose_overrides_redaction redaction_keyed_on_name_only \
          unclassifiable_dropped tx_skips_redaction single_basis_classification inner_bytes_leak \
          policy_redacts_nothing loginhandle_raw_logging_returns loginhandle_account_and_candidates_return \
          clientconnection_auth_hex_returns clientconnection_catchall_ungated \
          iconnection_buffer_dump_returns auth_ack_account_returns \
          relay_intercept_hex_returns cm_intercept_hex_returns sibling_framing_hex_returns \
          relay_unknown_packet_hex_returns lb_hashcheck_blob_returns byte_dump_site_added_elsewhere \
          intake_publishes_payload intake_infers_missing_state intake_redacted_counts_as_captured; do
  echo
  echo "=== $id"
  meta=$(node tools/tests/capture_redaction_mutations.js "$id" "$PWD" "$MUT") || {
    results+=("FAIL $id: the mutation could not be applied")
    echo "$meta"
    continue
  }
  out=$(printf '%s\n' "$meta" | sed -n 's/^OUT=//p')
  rel=$(printf '%s\n' "$meta" | sed -n 's/^FILE=//p')
  envname=$(printf '%s\n' "$meta" | sed -n 's/^ENV=//p')
  compiles=$(printf '%s\n' "$meta" | sed -n 's/^COMPILE=//p')
  intake=$(printf '%s\n' "$meta" | sed -n 's/^INTAKE=//p')

  if [ "$intake" = "yes" ]; then
    expect_red "$id" "$WORK/$id.run.log" x env "CAPTURE_INTAKE_TOOL=$out" node tools/tests/capture_redaction_intake_acceptance.js
  elif [ "$compiles" = "yes" ]; then
    if ! compile "$WORK/$id.exe" "$out" "$rel"; then
      results+=("FAIL $id: the mutated source did not compile")
      head -5 "$WORK/$id.exe.build.log"
      continue
    fi
    expect_red "$id" "$WORK/$id.run.log" x "$WORK/$id.exe" $FLAGS
  else
    expect_red "$id" "$WORK/$id.run.log" x env "$envname=$out" "$WORK/base.exe" $FLAGS
  fi
done

echo
echo "=== repository untouched by these controls"
drift=0
for pair in "${BEFORE[@]}"; do
  want=${pair%%$'\t'*}; f=${pair#*$'\t'}
  got=$(sha "$f")
  if [ "$got" = "$want" ]; then echo "  unchanged  $f"; else echo "  DRIFTED    $f ($want -> $got)"; drift=1; fi
done
[ "$drift" -eq 0 ] || results+=("FAIL guard: a shipped file drifted during the controls")

echo
printf '%s\n' "${results[@]}"
for r in "${results[@]}"; do case "$r" in FAIL*) exit 1;; esac; done
echo "all ${#results[@]} increment-9J mutation controls behaved as expected"

#!/usr/bin/env bash
# Task 12 Increment 9I — mutation controls.
#
# Every control compiles or runs the 9I acceptance suites against a DELIBERATELY BROKEN COPY of one
# shipped file, held in $TEMP, and requires the suite to go red. A control that still passes proves
# nothing, so this is the part of the evidence that says the 9I assertions are load-bearing.
#
# The repository is never modified: the script re-hashes every file it copies before finishing and
# fails if any of them moved. Nothing here starts a client or a server, sends a packet, performs a
# login, produces a real capture or opens a translation gate.
#
# Usage: bash tools/run_increment9i_mutation_controls.sh   (from the project root; Git Bash)
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
WORK="${TEMP:-/tmp}/trth12i9i_mutations"
rm -rf "$WORK"
mkdir -p "$WORK"
cp -f packages/NetMsg.dll "$WORK/NetMsg.dll"

DUMP=AgentServer/AgentServer.Network/ProtocolDump.cs
INTAKE=tools/capture_intake.js
REGISTER=AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
sha() { sha1sum "$1" | cut -d' ' -f1; }
BEFORE_DUMP=$(sha "$DUMP")
BEFORE_INTAKE=$(sha "$INTAKE")
BEFORE_REGISTER=$(sha "$REGISTER")

# The same production sources the 9I acceptance suite compiles, so a control mutates one file and
# inherits everything else unchanged.
prod_sources () {
  printf '%s\n' \
    AgentServer/AgentServer/Conf.cs \
    AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs \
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

results=()
# The suite asks the owner's authorization before it will judge anything, so the flags come from the one
# module that holds that decision and are frozen for the whole run: a control is evidence only if shipped
# behaviour diverges from the authorization, and re-deriving the flags from a mutated copy would move the
# yardstick along with the thing being measured.
FLAGS="$(node tools/approved_activation_set.js --flags)"
if [ -z "$FLAGS" ]; then
  echo "PREFLIGHT FAILED: the authorization module produced no flags, so every control below would go red for the wrong reason" >&2
  exit 1
fi
# control_csharp <label> <dump copy> — the copy is either shipped or mutated; both need the same build
compile_csharp () { # <out-exe> <dump copy>
  local exe="$1" src="$2"
  local args=(-nologo -target:exe "-out:$exe" -r:packages/NetMsg.dll "$src"
    tools/tests/CaptureProvenanceAcceptance.cs tools/tests/AuthorizationArgs.cs)
  while read -r f; do args+=("$f"); done < <(prod_sources | grep -v "ProtocolDump.cs")
  "$CSC" "${args[@]}" > "$exe.build.log" 2>&1
}
# A controls run is only evidence if the very same suite is green with nothing mutated; otherwise every
# control "goes red" for a reason that has nothing to do with the mutation, and the run proves nothing.
if ! compile_csharp "$WORK/base.exe" "$DUMP"; then
  echo "BASE BUILD FAILED"; head -20 "$WORK/base.exe.build.log"; exit 1
fi
if ! "$WORK/base.exe" $FLAGS > "$WORK/base.run.log" 2>&1; then
  echo "BASELINE (unmutated shipped sources) SHOULD HAVE PASSED"; tail -20 "$WORK/base.run.log"; exit 1
fi
echo "baseline: the unmutated 9I suite is green ($(grep -ac '^PASS' "$WORK/base.run.log") PASS lines) with the authorization flags supplied"

# control_csharp <label> <mutated dump copy> <expect>
control_csharp() {
  local label="$1" src="$2" exe="$WORK/$1.exe"
  if ! compile_csharp "$exe" "$src"; then
    results+=("FAIL $label: the mutated source did not compile")
    head -3 "$exe.build.log"
    return
  fi
  if "$exe" $FLAGS > "$exe.run.log" 2>&1; then
    results+=("FAIL $label: the suite stayed green although the instrument was broken")
    return
  fi
  local n
  n=$(grep -ac '^FAIL' "$exe.run.log")
  results+=("OK   $label: $n assertions went red")
  grep -a '^FAIL' "$exe.run.log" | head -3
}

echo "=== M1 mapping_applied re-derived from (wire != logical) instead of the resolver's answer"
cp "$DUMP" "$WORK/m1_dump.cs"
sed 's|string mapping = mappingApplied == null.*|string mapping = (wire != logical) ? "yes" : "no";|' \
  "$WORK/m1_dump.cs" > "$WORK/m1_dump_mut.cs"
grep -q 'string mapping = (wire != logical)' "$WORK/m1_dump_mut.cs" || echo "  (sed did not apply)"
control_csharp m1 "$WORK/m1_dump_mut.cs"

echo
echo "=== M2 connection-blind dedup key (the defect that hid the second connection)"
cp "$DUMP" "$WORK/m2_dump.cs"
sed 's|bool newKey = SeenKeys.Add(dir.*|bool newKey = SeenKeys.Add(dir + "\\t" + wire + "\\t" + logical);|' \
  "$WORK/m2_dump.cs" > "$WORK/m2_dump_mut.cs"
grep -q 'SeenKeys.Add(dir + "\\t" + wire + "\\t" + logical);' "$WORK/m2_dump_mut.cs" || echo "  (sed did not apply)"
control_csharp m2 "$WORK/m2_dump_mut.cs"

echo
echo "=== M3 timestamp_utc emitted without the UTC marker"
cp "$DUMP" "$WORK/m3_dump.cs"
sed "s|\"yyyy-MM-dd'T'HH:mm:ss.fff'Z'\"|\"yyyy-MM-dd'T'HH:mm:ss.fff\"|" "$WORK/m3_dump.cs" > "$WORK/m3_dump_mut.cs"
grep -q "HH:mm:ss.fff\"" "$WORK/m3_dump_mut.cs" || echo "  (sed did not apply)"
control_csharp m3 "$WORK/m3_dump_mut.cs"

echo
echo "=== M4 the intake back-fills a connection id onto v1/v2 rows"
sed 's|if (!hasColumns) return;|if (!hasColumns) { rec.connection_id = "inferred_legacy"; return; }|' \
  "$INTAKE" > "$WORK/m4_intake.js"
grep -q 'inferred_legacy' "$WORK/m4_intake.js" || echo "  (sed did not apply)"
if CAPTURE_INTAKE_TOOL="$WORK/m4_intake.js" node tools/tests/capture_provenance_intake_acceptance.js \
    > "$WORK/m4.run.log" 2>&1; then
  results+=("FAIL m4: the intake suite stayed green although legacy rows were given invented provenance")
else
  results+=("OK   m4: $(grep -c '^FAIL' "$WORK/m4.run.log") intake checks went red")
  grep '^FAIL' "$WORK/m4.run.log" | head -3
fi

echo
echo "=== M5 the intake re-derives mapping_applied from the two opcode columns"
sed 's|rec.mapping_applied = normBoolTri(get(f, .mapping_applied.));|rec.mapping_applied = normNum(get(f, "raw_opcode")) === normNum(get(f, "logical_opcode")) ? "false" : "true";|' \
  "$INTAKE" > "$WORK/m5_intake.js"
grep -q 'normNum(get(f, "raw_opcode")) === normNum' "$WORK/m5_intake.js" || echo "  (sed did not apply)"
if CAPTURE_INTAKE_TOOL="$WORK/m5_intake.js" node tools/tests/capture_provenance_intake_acceptance.js \
    > "$WORK/m5.run.log" 2>&1; then
  results+=("FAIL m5: the intake suite stayed green although mapping_applied was recomputed")
else
  results+=("OK   m5: $(grep -c '^FAIL' "$WORK/m5.run.log") intake checks went red")
  grep '^FAIL' "$WORK/m5.run.log" | head -3
fi

echo
echo "=== M6 the register still carrying the pre-9I citation coordinates"
# This control used to read `git show HEAD:$REGISTER` and assume HEAD was the pre-9I file. That premise died
# the moment 9I's own citation repair was committed: the register at HEAD then equalled the working copy, so
# the suite had nothing stale to find and the control turned green forever. It is pinned to the revision the
# repair landed on instead (7ed05c6 moved the ClientConnection coordinates this register cites), and both
# premises the old version assumed are now checked: the shipped register must be green first, and the copy
# under test must actually differ from it.
STALE_REV=3c5c542
if ! git show "$STALE_REV:$REGISTER" > "$WORK/m6_register.cs" 2>"$WORK/m6.rev.log"; then
  results+=("FAIL m6: revision $STALE_REV does not yield a register: $(tr '\n' ' ' < "$WORK/m6.rev.log")")
elif cmp -s "$WORK/m6_register.cs" "$REGISTER"; then
  results+=("FAIL m6: $STALE_REV's register equals the shipped one, so the pin tests nothing")
elif node tools/tests/citation_integrity_acceptance.js > "$WORK/m6_shipped.log" 2>&1; then
  CITATION_REGISTER="$WORK/m6_register.cs" node tools/tests/citation_integrity_acceptance.js \
      > "$WORK/m6.run.log" 2>&1
  m6n=$(grep -c '^  FAIL' "$WORK/m6.run.log")
  if [ "${m6n:-0}" -eq 0 ]; then
    results+=("FAIL m6: citation integrity stayed green against $STALE_REV's coordinates")
    tail -4 "$WORK/m6.run.log"
  else
    results+=("OK   m6: $m6n citation checks went red on the stale coordinates (shipped register green first)")
    grep '^  FAIL' "$WORK/m6.run.log" | head -3
  fi
else
  results+=("FAIL m6: citation integrity is red on the SHIPPED register, so a red stale run proves nothing")
  grep '^  FAIL' "$WORK/m6_shipped.log" | head -3
fi

echo
echo "=== repository untouched by these controls"
for pair in "DUMP=$BEFORE_DUMP" "INTAKE=$BEFORE_INTAKE" "REGISTER=$BEFORE_REGISTER"; do
  name=${pair%%=*}; want=${pair#*=}
  case "$name" in DUMP) got=$(sha "$DUMP");; INTAKE) got=$(sha "$INTAKE");; REGISTER) got=$(sha "$REGISTER");; esac
  if [ "$got" = "$want" ]; then echo "  unchanged  $name"; else echo "  DRIFTED    $name ($want -> $got)"; results+=("FAIL guard: $name drifted"); fi
done

echo
printf '%s\n' "${results[@]}"
for r in "${results[@]}"; do case "$r" in FAIL*) exit 1;; esac; done
echo "all ${#results[@]} increment-9I mutation controls behaved as expected"

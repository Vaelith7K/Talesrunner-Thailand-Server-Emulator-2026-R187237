#!/usr/bin/env bash
# Task 14.8-D — compile and run the equipment slot-integrity suite, re-render its evidence, and prove the guard bites.
# Usage: bash tools/run_task14_8d_equip_slot_acceptance.sh   (from project root; Git Bash on Windows)
#
# The Owner's newest session reported that a Costume item's value is applied to an Avatar slot. Scope of this
# suite is what can be measured without a client, a socket or a database: the source of the two stores at the
# DB boundary, the identity the equip answer reports, and the geometry of the SaveCharSetting frames the Owner
# actually sent, whose tail bytes the shipped reader walks out of alignment.
#
# Sections A, B, C, D, E and G read AgentServer sources, the database starter dump and the shipped warning
# logs as TEXT only. Section F is different: it compiles the shipped store types out of AgentServer/TRCommon
# into this same executable and calls them, so the Owner's ten equipment cases are answered by production
# code rather than by a model of it. Those twelve files are the dependency closure of
# TRCommon.AvatarInfo / AdvancedAvatarInfo / NetCommonFunc; the -unsafe switch is what the shipped project
# already compiles them with, because the three overlay arrays use fixed buffers.
#
# FOUR STEPS, BECAUSE THE FIX IS SIX LINES THAT REFUSE TO DO SOMETHING.
#   step 0 re-renders reports/Task14/evidence/Task14_8d_savecharsetting_*.tsv from bin/Logs/Agent into $TEMP and
#          compares them to the published files as claims, not bytes -- the capture is a live sink whose rows
#          move between rotating files, so a digest would report the Owner's next test session as tampering.
#   step 1 runs the suite and the guard checker against the real tree.
#   step 2 builds three mutated copies of MyRoomHandle.cs in $TEMP -- the inherited clamp restored, the guard
#          deleted, the warning kept but the return dropped -- and demands each one go red on the check that
#          names it. A refusal is the easiest change in a codebase to undo by accident, so the undo is measured.
#   step 3 re-counts reports/Development_Priority/Deferred_Work_Register.md from its own table. This increment
#          wrote four new rows into that register by hand, and hand-edited Markdown tables break silently: one
#          row here got split across three lines and lost its Status, another quoted a C# `||` and shifted every
#          column after Reason. The register is the record of what is still blocked, so its tally is measured.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, writes a capture,
# edits a source file, changes a gate, or connects to a database. The database half is read as TEXT only.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/task14_8d_equip_slot.exe"
T=AgentServer/TRCommon
EVIDENCE="reports/Task14/evidence"
REGEN="${TEMP:-/tmp}/task14_8d_evidence_regen"
MUT="${TEMP:-/tmp}/task14_8d_mutants"

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi

echo "=== step 0: the SaveCharSetting evidence must still re-render as the same claims"
for f in Task14_8d_savecharsetting_boots_measured.tsv Task14_8d_savecharsetting_frames_measured.tsv; do
  if [ ! -f "$EVIDENCE/$f" ]; then
    echo "FAIL: $EVIDENCE/$f is missing; it is the frozen record of the boots and frames this increment rests on." >&2
    exit 1
  fi
done
rm -rf "$REGEN"
node tools/gen_task14_8d_evidence.js "$REGEN"
node tools/check_task14_8d_evidence.js "$EVIDENCE" "$REGEN" || exit 1

echo
echo "=== step 1a: the shipped guard must be fail-closed in the real tree"
node tools/check_task14_8d_guard.js || exit 1

echo
echo "=== step 1b: compile and run the equipment slot-integrity suite"
"$CSC" -nologo -target:exe -unsafe -nowarn:0660,0661 -out:"$OUT" \
  tools/tests/Task14EquipSlotIntegrity.cs \
  "$T/AvatarInfo.cs" "$T/AdvancedAvatarInfo.cs" "$T/NetCommonFunc.cs" "$T/cpk_type.cs" \
  "$T/ITEM_POSITION.cs" "$T/ITEM_POSITION_GACC.cs" "$T/ITEM_POSITION_EF.cs" \
  "$T/eFuncItemPosition.cs" "$T/eAvatarWearStateBit.cs" "$T/AvatarEquipmentStatus.cs" \
  "$T/ItemPartArry.cs" "$T/GameAccArry.cs" "$T/EFItemArry.cs"
"$OUT" "$(pwd -W 2>/dev/null || pwd)"

echo
echo "=== step 2: three ways a developer 'fixes' a refusing reader, each must trip the check that names it"
rm -rf "$MUT"
for g in G1 G2 G3; do
  node tools/mutate_task14_8d_guard.js "$MUT/$g" "$g" >/dev/null
  out="$(node tools/check_task14_8d_guard.js "--tree=$MUT/$g" 2>&1)" && rc=0 || rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "MUTATION CONTROL WEAK: $g did not fail the guard checker - the checks do not see that edit." >&2
    echo "$out" >&2
    exit 1
  fi
  case "$g" in
  G1) want='DG3' ;;
  G2) want='DG1' ;;
  G3) want='DG2' ;;
  esac
  if ! printf '%s\n' "$out" | grep -q "^FAIL $want"; then
    echo "MUTATION CONTROL MISDIAGNOSED: $g failed, but not through the check that names it (wanted $want)." >&2
    printf '%s\n' "$out" >&2
    exit 1
  fi
  printf 'control %s: %s\n' "$g" "$(printf '%s\n' "$out" | grep -m1 "^FAIL $want" | cut -c1-150)"
done

echo
echo "=== step 3: the register this increment updated must still be able to count itself"
node tools/check_deferred_register_shape.js || exit 1

echo
echo "RESULT PASS task14_8d equip slot integrity"

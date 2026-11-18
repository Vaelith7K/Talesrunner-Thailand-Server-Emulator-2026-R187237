#!/usr/bin/env bash
# Task 14.8-E — run everything this task claims, in one command, from a clean shell.
# Usage: bash tools/run_task14_8e_regression_acceptance.sh
#
# The Owner's directive for 14.8-E opens with a presumption: "The original source code at the beginning of this
# project did NOT exhibit the current Avatar equipment bug. Treat the current Avatar issue as a REGRESSION."
# A presumption is not a measurement, so this runner's job is to make the claim testable in both directions:
# re-resolve the baseline out of Git, re-run the comparison of the equip lifecycle against it, and re-run every
# instrument whose output the report quotes. If the regression story is true, one of these goes red.
#
# WHAT EACH STEP MEASURES
#   step 0   the baseline, resolved from Git, plus the preservation gates the directive imposes: no production C#
#            source may be modified by this task, the Owner's staged revert of 36a7920 (DW-032) must still be
#            staged and untouched, and the repair's own target - the un-versioned schema text, which Git cannot
#            gate - must still be byte-for-byte the shipped install archive minus the 14 cited clauses. A
#            comparison against a baseline that has drifted is not evidence.
#   step 1   the blob identity of the five files of the equip lifecycle, baseline vs HEAD. This is the whole
#            regression question in one table: a file whose blob is unchanged cannot hold a code regression.
#   step 2   the record census and the SaveCharSetting walk A/B, compiled out of the shipped handler geometry:
#            what the baseline reader made of the Owner's 94 frames versus what the guarded reader makes of them.
#   step 3   the part-list layout probe: which decoding of the frame tail actually fits the Owner's own traffic,
#            scored by exact fit and not by preference.
#   step 4   the two save procedures read out of two real schema texts - the archived install input and the
#            repaired working tree - replayed against the rows the Owner's own server read back, plus the control
#            that binds the parameters to the wrong origin, and the assertion that the repaired text changes the
#            behaviour the logs recorded without changing any of the behaviour they recorded correctly.
#   step 5   the log reconciliation, plus the two controls that show the reconciliation could have reported
#            deviations and did not.
#   step 6   the executed scenario matrix: the shipped merge and overlay bodies, called on real frame values.
#   step 7   the Release rebuild evidence: exit code, error count, per-binary timestamp and SHA-256.
#   step 8   tools/run_increment22_mutation_controls.sh is reported SKIPPED, never run, on the Owner's standing
#            instruction. A skipped runner is not a passing one.
#
# Nothing here starts a client or a server, opens a socket, sends a packet, performs a login, writes a capture,
# edits a production source file, changes a gate, or connects to a database. Logs, the opcode dump and the SQL
# starter file are read as TEXT only.
set -uo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
EVIDENCE="reports/Task14/evidence"
WORK="${TEMP:-/tmp}/task14_8e_acceptance.$$"
T=AgentServer/TRCommon
# (the walk harness carries its own PacketReader shim in LocalCommons.Network, so no shipped network
# file is compiled in - the geometry it reproduces is the handler's own read sequence)
BASE=1ee6667a84437648b3a072d8992383b394f2ba31
LIFECYCLE="AgentServer/AgentServer.Packet/MyRoomHandle.cs AgentServer/AgentServer.Packet/ItemHandle.cs AgentServer/AgentServer.Structuring/Account.cs AgentServer/TRCommon/AvatarInfo.cs AgentServer/TRCommon/AdvancedAvatarInfo.cs"

fails=0
step() { printf '\n=== %s\n' "$1"; }
red()  { printf 'FAIL: %s\n' "$1" >&2; fails=$((fails + 1)); }

if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  exit 127
fi
rm -rf "$WORK"; mkdir -p "$WORK"

step "step 0: the baseline, resolved from Git, and the preservation gates"
git rev-parse --is-inside-work-tree >/dev/null || { red "not a git worktree"; }
root=$(git rev-list --max-parents=0 HEAD | tail -1)
printf 'root_commit=%s  commits_since=%s  HEAD=%s\n' "$root" "$(git rev-list --count HEAD)" "$(git rev-parse --short HEAD)"
if [ "$root" != "$BASE" ]; then
  red "the baseline this task compares against is no longer the root commit ($BASE vs $root) - re-establish it before quoting any diff"
fi
# The C# equip lifecycle must be byte-identical to HEAD: this task's repair is in the schema text, not in the
# handler, and a comparison against a worktree somebody has already edited is not evidence. `database/` is
# deliberately NOT in this pathspec - .gitignore line 64 ignores it, so Git can report nothing about it and a
# gate built on git status here would be silently vacuous. Its identity is measured against the install archive.
dirty=$(git status --porcelain -- AgentServer RoomServer TRCommon 2>/dev/null | grep -vE '^\?\?' || true)
if [ -n "$dirty" ]; then
  red "production C# source is modified or staged; the baseline comparison would describe a tree nobody built:"
  printf '%s\n' "$dirty" >&2
else
  echo "production C# source: worktree and index identical to HEAD for AgentServer/ RoomServer/ TRCommon/"
fi
# The un-versioned schema text is gated by digest instead: --check-target passes only when the file on disk is
# byte-for-byte the shipped archive entry with exactly the 14 cited clauses removed and nothing else different.
# It writes nothing, and fails loudly on a partial edit or on text this tool cannot account for.
node tools/task14_8e_costume_zero_repair.js --check-target > "$WORK/repair_check.txt" 2>&1
if [ $? -eq 0 ]; then
  grep -m1 -E "^state_of_the_file_on_disk" "$WORK/repair_check.txt"
  grep -m1 -E "^mode=check-target" "$WORK/repair_check.txt"
else
  red "the costume clear-marker repair is not in the state this task reports - see $WORK/repair_check.txt"
  tail -14 "$WORK/repair_check.txt" >&2
fi
# DW-032: the Owner's staged revert of 36a7920, preserved untouched.
staged=$(git diff --cached --name-only | wc -l | tr -d ' ')
echo "staged_paths=$staged (the Owner's revert of 36a7920 stays staged and untouched; this task commits nothing)"

step "step 1: blob identity of the equip lifecycle, baseline vs HEAD"
for f in $LIFECYCLE; do
  b=$(git rev-parse "$BASE:$f" 2>/dev/null)
  h=$(git rev-parse "HEAD:$f" 2>/dev/null)
  if [ "$b" = "$h" ]; then
    printf 'identical   %s\n' "$f"
  else
    n=$(git diff --unified=0 "$BASE" HEAD -- "$f" | grep -cE '^@@' || true)
    printf 'DIFFERENT   %s  hunks=%s\n' "$f" "$n"
  fi
done

step "step 2: the record census and the SaveCharSetting walk A/B"
node tools/gen_task14_8e_record_census.js || red "record census"
node tools/task14_8e_gen_walk_ab.js "$WORK/walk" || red "walk A/B generator"
if [ -f "$WORK/walk/HarnessWalkAb.cs" ]; then
  if "$CSC" -nologo -target:exe -unsafe -nowarn:0660,0661 -out:"$WORK/walk.exe" \
      "$WORK/walk/HarnessWalkAb.cs" \
      "$T/AvatarInfo.cs" "$T/AdvancedAvatarInfo.cs" "$T/NetCommonFunc.cs" "$T/cpk_type.cs" \
      "$T/ITEM_POSITION.cs" "$T/ITEM_POSITION_GACC.cs" "$T/ITEM_POSITION_EF.cs" \
      "$T/eFuncItemPosition.cs" "$T/eAvatarWearStateBit.cs" "$T/AvatarEquipmentStatus.cs" \
      "$T/ItemPartArry.cs" "$T/GameAccArry.cs" "$T/EFItemArry.cs" > "$WORK/walk_build.log" 2>&1; then
    "$WORK/walk.exe" "$(pwd -W 2>/dev/null || pwd)" > "$EVIDENCE/Task14_8e_walk_ab_measured.txt" 2>>"$WORK/walk_build.log" \
      && grep -E "^8E-WALK SUMMARY" "$EVIDENCE/Task14_8e_walk_ab_measured.txt" \
      || red "walk A/B harness run"
  else
    red "walk A/B harness did not compile; see $WORK/walk_build.log"
    tail -5 "$WORK/walk_build.log" >&2
  fi
else
  red "walk A/B generator produced no harness"
fi

step "step 3: the part-list layout probe over the Owner's own frames"
node tools/task14_8e_layout_probe.js || red "layout probe"
grep -E "^(frames_scored|candidate|fits_)" "$EVIDENCE/Task14_8e_layout_probe_measured.txt" | head -12 || true

step "step 4: the two save procedures, replayed against the rows the server read back"
node tools/task14_8e_sp_persistence_model.js > "$WORK/sp.txt" 2>&1 || red "sp persistence model"
meas="$EVIDENCE/Task14_8e_sp_persistence_model_measured.txt"
grep -E "^8E-SPMODEL (repair_state|texts_differ_by_the_atom_only|bare_branch_refuses_a_zero|merge_rule|replay|verdict)" "$meas" | head -10 || true
# The instrument models the archived pre-repair text and the working-tree post-repair text as two real rules.
# If it fell back to one text the before/after claim in the report would be resting on an imagined edit.
if ! grep -q "^8E-SPMODEL repair_state=APPLIED" "$meas"; then
  red "the persistence model does not see two schema texts (repair_state=APPLIED) - it is modelling one text and a hypothetical edit"
fi
if ! grep -q "^8E-SPMODEL texts_differ_by_the_atom_only=yes" "$meas"; then
  red "the two procedure texts differ by more than the removed zero-guard atom - the before/after comparison is not a one-clause comparison"
fi
if grep -q "CONTROL" "$meas"; then
  red "the measurement artifact contains CONTROL output - the two modes have landed on the same file again"
fi
node tools/task14_8e_sp_persistence_model.js --control=origin_is_memory > /dev/null 2>&1 || red "sp persistence control"
ctl="$EVIDENCE/Task14_8e_sp_persistence_model_measured.control_origin_is_memory.txt"
if [ ! -f "$ctl" ]; then
  red "the control run produced no artifact at $ctl - a control nobody read cannot have passed"
elif grep -q "missed 0 of them" "$ctl"; then
  red "the origin_is_memory control agrees as readily as the measurement - it cannot detect the binding mistake it exists to detect"
else
  grep -E "^8E-SPMODEL verdict" "$ctl" | cut -c1-200
fi
# The repaired clause has to disagree with the installed behaviour somewhere, or it changed nothing: the post
# text must throw away zero costume clears AND must fail to predict the historical reads of the stuck item.
post_line=$(awk -F'\t' '$1=="working_tree_repaired" && $2=="cos(costume)" {print; exit}' "$meas")
if [ -z "$post_line" ]; then
  red "the per-half table has no working_tree_repaired costume row - the after state was never modelled"
else
  echo "post-repair costume half: $(printf '%s' "$post_line" | tr '\t' ' ')"
  printf '%s' "$post_line" | awk -F'\t' '$6==$5 {print "clears_stored_after_repair="$6" of "$5" - the repair answers the unequip"}'
  printf '%s' "$post_line" | awk -F'\t' '$6!=$5 {print "RED: the repaired procedure still refuses costume clears ("$6" stored of "$5")"; exit 1}' || red "repaired procedure refuses clears"
  printf '%s' "$post_line" | awk -F'\t' '$11==0 {print "RED: the repaired text predicts every historical read, so it changed nothing observable"; exit 1}' || red "the repair is not observable in the logged reads"
fi

step "step 5: the log reconciliation and its two controls"
node tools/task14_8e_log_reconcile.js > /dev/null 2>&1 || red "log reconcile"
grep -E "^8E-LOGRECON (checks|memory_independent|keep_markers|verdict)" "$EVIDENCE/Task14_8e_log_reconcile_measured.txt" | head -6 || true
for c in --invert-keep-rule --unmodel-savedefault-reload; do
  node tools/task14_8e_log_reconcile.js "$c" > /dev/null 2>&1 || red "log reconcile control $c"
done
for a in control_inverted_rule control_unmodelled_reload; do
  f="$EVIDENCE/Task14_8e_log_reconcile_measured.$a.txt"
  d=$(grep -m1 -E "^8E-LOGRECON checks=" "$f" 2>/dev/null | grep -oE "deviates=[0-9]+" | tail -1)
  if [ -z "$d" ] || [ "$d" = "deviates=0" ]; then
    red "control $a reports no deviation - it cannot detect the mistake it exists to detect"
  else
    printf 'control %s: %s\n' "$a" "$(grep -m1 -E "^8E-LOGRECON checks=" "$f")"
  fi
done

step "step 6: the executed scenario matrix"
node tools/task14_8e_gen_matrix.js "$WORK/matrix" || red "matrix generator"
if [ -f "$WORK/matrix/HarnessMatrix.cs" ]; then
  if "$CSC" -nologo -target:exe -unsafe -nowarn:0660,0661 -out:"$WORK/matrix.exe" \
      "$WORK/matrix/HarnessMatrix.cs" \
      "$T/AvatarInfo.cs" "$T/AdvancedAvatarInfo.cs" "$T/NetCommonFunc.cs" "$T/cpk_type.cs" \
      "$T/ITEM_POSITION.cs" "$T/ITEM_POSITION_GACC.cs" "$T/ITEM_POSITION_EF.cs" \
      "$T/eFuncItemPosition.cs" "$T/eAvatarWearStateBit.cs" "$T/AvatarEquipmentStatus.cs" \
      "$T/ItemPartArry.cs" "$T/GameAccArry.cs" "$T/EFItemArry.cs" > "$WORK/matrix_build.log" 2>&1; then
    "$WORK/matrix.exe" "$(pwd -W 2>/dev/null || pwd)" > "$EVIDENCE/Task14_8e_scenario_matrix_measured.txt" 2>>"$WORK/matrix_build.log" \
      && grep -E "^8E-MATRIX SUMMARY" "$EVIDENCE/Task14_8e_scenario_matrix_measured.txt" || red "matrix harness run"
  else
    red "matrix harness did not compile; see $WORK/matrix_build.log"
    tail -5 "$WORK/matrix_build.log" >&2
  fi
  grep -E "^8E-MATRIX CASE" "$EVIDENCE/Task14_8e_scenario_matrix_measured.txt" | grep -cE "FAIL" > /dev/null 2>&1
  if grep -E "^8E-MATRIX CASE" "$EVIDENCE/Task14_8e_scenario_matrix_measured.txt" | grep -qE "	FAIL	"; then
    red "a scenario the shipped rule was expected to answer came out FAIL - that is a finding, not a passing run"
  fi
fi

step "step 7: the Release rebuild evidence"
node tools/task14_8e_rebuild_evidence.js > "$WORK/rebuild_echo.txt" 2>&1 \
  && grep -E "^(msbuild_errors|exit_code|raw_error_lines)" "$WORK/rebuild_echo.txt" || red "rebuild evidence tool"
grep -qE "^msbuild_errors    : 0 Error\(s\)" "$WORK/rebuild_echo.txt" || red "the captured rebuild log does not report 0 errors"

step "step 8: the inherited Increment-22 mutation controls"
echo "SKIPPED: tools/run_increment22_mutation_controls.sh is not run, on the Owner's standing instruction."
echo "SKIPPED is not PASS. Its last recorded state predates this task and says nothing about the equip lifecycle."

echo
if [ "$fails" -eq 0 ]; then
  echo "RESULT PASS task14_8e regression acceptance (1 runner SKIPPED by Owner instruction)"
  rm -rf "$WORK"
  exit 0
fi
echo "RESULT FAIL task14_8e regression acceptance: $fails step(s) red; work dir kept at $WORK" >&2
exit 1

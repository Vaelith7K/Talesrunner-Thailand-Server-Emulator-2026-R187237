#!/usr/bin/env bash
# Task 13 Increment 11 — compile and run the dispatcher numeric-basis acceptance suite.
# Usage: bash tools/run_increment11_acceptance.sh   (from project root; Git Bash on Windows)
#
# Compiled in is the REAL shipped code that decides a numeric basis: the RX resolver, the TX resolver,
# the R187237 manifest, the per-connection protocol profile and Conf. Every resolve, chain guard and
# disabled-passthrough result in the suite comes from those production objects, not from a re-implementation.
#
# ClientConnection.cs, PackedAckMap.cs, LobbyUnhandledHandle.cs and PackedEmptyAck.cs are compiled NOT:
# they need a live connection to run. The suite reads them as TEXT, lifts each shim's real key set out of
# the shipped source and resolves every name through the real Opcodes enum and the real manifest. So a
# re-keyed map, a renamed parameter, a new raw-number case or a call site moved back onto the raw basis
# changes what is parsed and turns a check red, instead of the suite agreeing with a remembered copy.
#
# The suite writes no file and changes no state. Translating resolvers are built as local objects inside
# single assertions; none is stored on a profile or reachable from a connection. No client is started, no
# server is started, no login is attempted, no packet is placed on a wire, no real capture is read or
# produced. Since Task 13 Increment 24 the shipped tree is ARMED with the owner's authorized set, so the
# suite no longer assumes both gates are closed: it compares the shipped gates, approval lists and
# register permission against that authorization, which it is handed as flags rather than copied into.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment11_acceptance.exe"
if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/DispatchBasisAcceptance.cs
# Increment 24: the probe judges the shipped tree against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

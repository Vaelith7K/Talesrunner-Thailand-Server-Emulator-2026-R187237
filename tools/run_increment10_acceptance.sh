#!/usr/bin/env bash
# Task 13 Increment 10 — compile and run the LIVE_MSG activation acceptance suite.
# Usage: bash tools/run_increment10_acceptance.sh   (from project root; Git Bash on Windows)
#
# What it compiles in is the REAL shipped code under test — the RX/TX resolvers, the exact candidate
# set, the DG-03 whole-set veto, the admission catalog, the gated activation factory, the evidence
# register, the R187237 manifest, the per-connection protocol profile and Conf — so every assertion
# runs against production behaviour rather than a re-description of it.
#
# ClientConnection.cs is compiled NOT. The suite reads it as text and lifts the live pre-login
# allowlist out of the shipped guard expression, then resolves each name through the real Opcodes
# enum. That is the only honest way to test a guard that lives behind a socket: the assertion fails
# if the guard changes, and nothing here needs a listening port.
#
# The suite writes no file and changes no state. Since Task 13 Increment 24 the shipped tree is ARMED
# with the owner's authorized set, so the suite no longer proves dormancy: it proves the shipped state
# equals that authorization and that nothing excluded by name moved. Translating resolvers are built as
# local objects to show what a mapping would do; none of them is stored on a profile or reachable from a
# connection, and the authorization itself is handed to the probe as flags rather than copied into it.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment10_acceptance.exe"
if [ ! -x "$CSC" ]; then
  echo "csc.exe not found at: $CSC" >&2
  echo "Install VS Build Tools with the Roslyn compiler, or point CSC at the real path." >&2
  exit 127
fi
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs \
  AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs \
  AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs \
  AgentServer/AgentServer.Structuring.Opcode/OperatorActivationAuthorization.cs \
  AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs \
  AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs \
  AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/LiveMsgActivationPacketAcceptance.cs
# Increment 24: the probe judges the shipped tree against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

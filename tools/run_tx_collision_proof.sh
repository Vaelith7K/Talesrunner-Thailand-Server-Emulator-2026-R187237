#!/usr/bin/env bash
# Task 12 Increment 5 — compile and run the TX collision proof (cases A/B/C).
# Usage: bash tools/run_tx_collision_proof.sh   (from project root; Git Bash on Windows)
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/tx_collision_proof.exe"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/eGuildProtocol.cs \
  AgentServer/AgentServer.Structuring.Opcode/eMyRoomProtocol.cs \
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
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/TxCollisionProof.cs
# Increment 24: the probe judges the shipped approval lists against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

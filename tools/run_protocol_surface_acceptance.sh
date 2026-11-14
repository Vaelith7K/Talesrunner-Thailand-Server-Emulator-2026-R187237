#!/usr/bin/env bash
# Task 12 Increment 6 — compile and run the protocol-surface acceptance suite
# (Room / Akka serializer / LBS / Community / Relay isolation + evidence bar).
# Usage: bash tools/run_protocol_surface_acceptance.sh   (from project root; Git Bash on Windows)
# Data provenance: workspace source files, csv/trgame_unpacked_opcode.csv,
# packages/NetMsg.dll and bin/bin/Akka.dll (shipped binaries, read-only reflection).
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/protocol_surface_acceptance.exe"
# NetMsg.dll must sit next to the test exe: the suite reflects over the shipped message types.
cp -f packages/NetMsg.dll "$(dirname "$OUT")/NetMsg.dll"
"$CSC" -nologo -target:exe -out:"$OUT" \
  -r:packages/NetMsg.dll \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/eGuildProtocol.cs \
  AgentServer/AgentServer.Structuring.Opcode/eMyRoomProtocol.cs \
  AgentServer/AgentServer.Structuring.Opcode/eCommunityProtocol.cs \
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
  AgentServer/TRCommon.Protocol/eRoomAgentProtocol.cs \
  RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs \
  RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs \
  CommunityAgentServer/CommunityAgentServer.Structuring.Opcode/eCommunityAgentOpcode.cs \
  LoadBalanceServer/LoadBalanceServer.Structuring.Opcode/LBSOpcodes.cs \
  RelayServer/RelayServer.Structuring.Opcode/Opcodes.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/ProtocolSurfaceAcceptance.cs
# Increment 24: section 8 judges the shipped tree against the owner's authorization, and that
# authorization is handed to the probe rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

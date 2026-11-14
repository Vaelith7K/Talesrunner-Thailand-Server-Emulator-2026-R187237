#!/usr/bin/env bash
# Task 12 Increment 7 — compile and run the Room-alignment + capture-readiness acceptance suite.
# Usage: bash tools/run_increment7_acceptance.sh   (from project root; Git Bash on Windows)
#
# The suite compiles the REAL shipped sources (Agent enum copy, Room enum copy, both RoomOpcodes
# copies, eRoomAgentProtocol, NetPacket/PacketWriter writer, Conf, ProtocolDump, resolvers, the
# R187237 manifest and the offline register) into one test module, so every assertion runs against
# production code paths rather than a copy of them. NetMsg.dll is copied next to the exe for the
# RMProtocol reflection case.
# No server is started, no login is attempted, and the probe itself opens nothing: it reads the gates
# and approval lists the owner already authorized (Task 13 Increment 24) and fails closed if that
# authorization does not reach it as flags.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment7_acceptance.exe"
cp -f packages/NetMsg.dll "$(dirname "$OUT")/NetMsg.dll"
"$CSC" -nologo -target:exe -out:"$OUT" \
  -r:packages/NetMsg.dll \
  AgentServer/AgentServer/Conf.cs \
  AgentServer/AgentServer.Network/CaptureRedactionPolicy.cs \
  AgentServer/AgentServer.Network/ProtocolDump.cs \
  AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs \
  AgentServer/AgentServer.Structuring.Opcode/RoomOpcodes.cs \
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
  RoomServer/LocalCommons.Network/PacketWriter.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/Increment7RoomAlignmentAndCaptureReadiness.cs
# Increment 24: §3/§9/§12 judge the shipped tree against the owner's authorization, and that
# authorization is handed to the probe rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

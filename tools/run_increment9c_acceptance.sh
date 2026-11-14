#!/usr/bin/env bash
# Task 12 Increment 9C — compile and run the namespace-registry + width/domain acceptance suite.
# Usage: bash tools/run_increment9c_acceptance.sh   (from project root; Git Bash on Windows)
#
# Step 1 re-emits the registry digest from the ONE authoritative definition (the C# registry rows)
# so the suite can compare the compiled registry against what the offline tools parse.
# Step 2 compiles the real shipped sources — both enum copies, the inter-server envelope enum, the
# inner client enums, NetMsg.dll for RMProtocol, the writer, Conf, the resolvers, the manifest and
# the register — so every assertion runs against production code, not a copy of it.
# No server is started, no login is attempted, no translation gate is opened.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment9c_acceptance.exe"
node tools/namespace_registry.js --emit reports/Task12/evidence/namespace_registry_digest.tsv >/dev/null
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
  AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs \
  AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs \
  AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs \
  AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs \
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
  CommunityAgentServer/CommunityAgentServer.Structuring.Opcode/eCommunityAgentOpcode.cs \
  LoadBalanceServer/LoadBalanceServer.Structuring.Opcode/LBSOpcodes.cs \
  tools/tests/AuthorizationArgs.cs \
  tools/tests/NamespaceRegistryDomainAcceptance.cs
# Increment 24: the suite judges the armed tree against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

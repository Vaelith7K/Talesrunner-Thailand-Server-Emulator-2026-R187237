#!/usr/bin/env bash
# Task 12 Increment 9I — compile and run the capture-provenance acceptance suite.
# Usage: bash tools/run_increment9i_acceptance.sh   (from project root; Git Bash on Windows)
#
# The suite compiles the REAL shipped instrument (ProtocolDump), the REAL RX/TX resolvers, the REAL
# Conf defaults, the R187237 manifest and the offline register into one test module, so every
# assertion runs against production code paths rather than a copy of them. The rows it judges are
# the rows ProtocolDump itself writes into a temp working directory.
# No client is started, no server is started, no login is attempted, no real capture is produced and
# no translation gate is opened: the only resolvers holding entries are built inside this test
# process from hard-coded pairs.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment9i_acceptance.exe"
cp -f packages/NetMsg.dll "$(dirname "$OUT")/NetMsg.dll"
"$CSC" -nologo -target:exe -out:"$OUT" \
  -r:packages/NetMsg.dll \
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
  tools/tests/CaptureProvenanceAcceptance.cs
"$OUT"

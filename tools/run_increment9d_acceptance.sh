#!/usr/bin/env bash
# Task 12 Increment 9D — compile and run the DG-03 exact-activation-set whole-set veto acceptance suite.
# Usage: bash tools/run_increment9d_acceptance.sh   (from project root; Git Bash on Windows)
#
# Compiles the real shipped sources (the 9C registry + domain validator, the admission catalog, the new
# activation-set snapshot and veto, the register, the manifest, BOTH unmodified resolvers, ProtocolProfile
# and Conf) so every assertion runs against production code. The resolver constructors are exercised
# test-locally with enabled:true to prove the shared contract matches the real activation boundary;
# Conf and the approval lists are only read, never written.
# No server is started, no client is started, no login is attempted, no translation gate is opened.
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment9d_acceptance.exe"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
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
  tools/tests/AuthorizationArgs.cs \
  tools/tests/ActivationSetVetoAcceptance.cs
# Increment 24: the suite judges the armed tree against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)
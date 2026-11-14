#!/usr/bin/env bash
# Task 12 Increment 9E — compile and run the DORMANT gated activation factory acceptance suite.
# Usage: bash tools/run_increment9e_acceptance.sh   (from project root; Git Bash on Windows)
#
# Compiles the real shipped sources (9C registry + domain validator, 9D snapshot + veto + catalog, the new
# authorization and factory, the register, the manifest, BOTH unmodified resolvers, ProtocolProfile and Conf)
# plus the offline test. The factory is exercised with isolated test-only fixtures; Conf, the approval lists
# and the manifest are only read. Section F also scans the production sources to prove the factory has no
# live call site. No server, no client, no login, no packet, no database, no production activation.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "$#" -gt 1 ]; then
  printf 'Usage: bash tools/run_increment9e_acceptance.sh [acceptance|mutations]\n' >&2
  exit 2
fi
case "${1:-acceptance}" in
  acceptance) ;;
  mutations) exec node tools/tests/activation_factory_mutations.js ;;
  *)
    printf 'Usage: bash tools/run_increment9e_acceptance.sh [acceptance|mutations]\n' >&2
    exit 2
    ;;
esac
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/increment9e_acceptance.exe"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer/Conf.cs \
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
  tools/tests/ActivationFactoryAcceptance.cs
# Increment 24: the suite judges the armed tree against the owner's authorization, and the
# authorization is handed to it rather than copied into it. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)
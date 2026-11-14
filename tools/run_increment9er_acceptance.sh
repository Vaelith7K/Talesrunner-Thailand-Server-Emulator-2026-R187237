#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
MODE="${1:-core}"
if [ "$#" -gt 1 ]; then
  printf 'Usage: bash tools/run_increment9er_acceptance.sh [core|draft-binding]\n' >&2
  exit 2
fi
SOURCES=(
  AgentServer/AgentServer/Conf.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolEvidence.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolDomainValidator.cs
  AgentServer/AgentServer.Structuring.Opcode/ActivationCandidateSet.cs
  AgentServer/AgentServer.Structuring.Opcode/ActivationSetVeto.cs
  AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs
  AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs
  AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs
  tools/tests/AuthorizationArgs.cs
)
case "$MODE" in
  core)
    SOURCES+=(tools/tests/CanonicalIdentityAcceptance.cs)
    ;;
  draft-binding)
    # This explicit mode requires the retained draft; it never substitutes a mock or silently skips it.
    SOURCES+=(
      AgentServer/AgentServer.Structuring.Opcode/OperatorActivationAuthorization.cs
      AgentServer/AgentServer.Structuring.Opcode/ActivationFactory.cs
      tools/tests/CanonicalIdentityDraftBindingAcceptance.cs
    )
    ;;
  *)
    printf 'Unknown mode: %s (expected core or draft-binding)\n' "$MODE" >&2
    exit 2
    ;;
esac
OUT="${TEMP:-/tmp}/increment9er_${MODE}.exe"
"$CSC" -nologo -target:exe -out:"$OUT" "${SOURCES[@]}"
# Increment 24: the probes judge the armed tree against the owner's authorization, and the
# authorization is handed to them rather than copied in. Absent flags fail the run closed.
"$OUT" $(node tools/approved_activation_set.js --flags)

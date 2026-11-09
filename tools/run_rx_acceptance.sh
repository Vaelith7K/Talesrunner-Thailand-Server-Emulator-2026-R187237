#!/usr/bin/env bash
# Task 12-A.6 — compile and run the headless RX + TX resolver acceptance cases.
# Usage: bash tools/run_rx_acceptance.sh   (from project root; Git Bash on Windows)
set -euo pipefail
cd "$(dirname "$0")/.."
CSC="/c/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe"
OUT="${TEMP:-/tmp}/rx_acceptance.exe"
"$CSC" -nologo -target:exe -out:"$OUT" \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs \
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs \
  AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs \
  tools/tests/RxResolverAcceptance.cs
"$OUT"
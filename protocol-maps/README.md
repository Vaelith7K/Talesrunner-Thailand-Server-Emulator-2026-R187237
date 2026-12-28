# Client Protocol Mapping Manifests

Each Client has its own directory and six independent map files:
- agent_rx_broad.tsv: Client wire to Agent logical.
- agent_tx_broad.tsv: Agent logical to Client wire.
- agent_rx_approved.tsv: narrow RX authorization.
- agent_tx_approved.tsv: narrow TX authorization.
- room_rx.tsv: Room inner wire to Room logical.
- room_tx.tsv: Room logical to Room inner wire.

All files use a tab-separated header: source_opcode, target_opcode, name. RX and TX are independent assets; runtime never derives one direction by inverting the other. Counts may differ.

Runtime selects exactly one ClientProfileId directory. Missing/malformed files, duplicate source keys, or identity rows in Agent maps fail closed. No cross-profile fallback exists. Maps are cached for the process lifetime; restart AgentServer and RoomServer after changes. Unknown Agent opcodes remain unchanged; unknown Room opcodes follow the existing fail-closed dispatch path. A map entry is not proof of handler or payload support.

| Client | Agent RX broad | Agent TX broad | Agent RX approved | Agent TX approved | Room RX | Room TX |
|---|---:|---:|---:|---:|---:|---:|
| R187237 | 635 | 636 | 10 | 14 | 260 | 260 |
| R188607 | 725 | 725 | 1 | 1 | 260 | 260 |

Future Client pre-patch workflow:
1. Preserve its opcode CSV and binary provenance in a version-specific evidence path.
2. Create a version-specific Agent opcode table from exact name matches against intended Server logical enums. Keep unresolved names unmapped; do not guess aliases.
3. Create the Room translator only from exact eRoom_* matches and evidence-backed aliases. Header-only Room maps are allowed before Room contracts are known.
4. Add a source tuple to PROFILES in tools/gen_client_opcode_maps.js.
5. Run node tools/gen_client_opcode_maps.js <ClientId>; six files are written to protocol-maps/<ClientId>/.
6. Run tools/tests/client_opcode_profile_mapping_isolation_acceptance.js and inspect RX/TX independently.
7. Wildcard project Content items package future files automatically. Handler, parser, serializer, DB, build and Live Client gates remain separate.

TR_CLIENT_MAPS_ROOT can point to an offline map root. Production defaults to protocol-maps beside each executable.

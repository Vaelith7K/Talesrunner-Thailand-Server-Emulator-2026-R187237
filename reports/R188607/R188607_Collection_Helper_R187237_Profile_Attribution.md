# Collection Helper Mission — R187237 vs R188607 Capture Attribution

Date: 2026-12-14

## Purpose

This report refines the earlier provenance correction. The retained Collection Helper capture's opcode pair is not merely an unknown historical mapping: it matches the current **R187237** opcode profile exactly. It does not match the current **R188607** profile.

## Evidence from the retained capture

The retained `intercept.txt` contains these adjacent rows at approximately 22:04:04:

- C->S raw 1485 -> logical 1747, `map=yes`, labelled `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ`, 3-byte body `CD-05-01`.
- S->C raw 742 -> logical 1976, `map=yes`, labelled `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK`, 6-byte body `E6-02-00-00-00-00`.

The raw names and values are internally consistent with the R187237 profile in the current checkout.

## Exact profile comparison in the current checkout

| Evidence | R187237 profile | R188607 profile |
|---|---:|---:|
| Collection Helper request wire -> logical | 1485 -> 1747 | 615 -> 1747 |
| Collection Helper ACK logical -> wire | 1976 -> 742 | 1976 -> 312 |
| Wire-name TSV raw 1485 | Collection Helper request | Room option modify item mode |
| Wire-name TSV raw 742 | Collection Helper ACK | Resettable competition party join request |

Sources in this checkout:

- `AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs` contains `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ: 1485 -> 1747` and `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK: 742 -> 1976`.
- `tools/trgame_client_opcodes.tsv` labels raw 1485 and 742 as the two Collection Helper opcodes.
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` contains request 615 -> 1747 and ACK 312 -> 1976.
- `tools/trgame_client_opcodes_R188607.tsv` labels raw 1485 and 742 with unrelated R188607 names.

This is an exact match for the historical capture's opcode numbers and raw-name labels on the R187237 profile. The pair is therefore not evidence of a namespace collision.

## Runtime logging behavior

The current `ClientConnection` snapshots `ClientProfileId`, RX/TX translation gates, and broad-mapping selection into an immutable `ProtocolProfile` when each connection is constructed.

The current `ProtocolDump` implementation:
- writes `map=yes/no` from the resolver's supplied boolean;
- gets raw names from a separate profile-selected wire-name TSV;
- gets logical names from the AgentServer `Opcodes` enum.

Consequently, the retained capture is consistent with a process using the R187237 profile and its corresponding resolver/name table. The capture alone does not identify the exact executable hash or source commit.

## Separate boot-log evidence — do not conflate sessions

A retained boot-log excerpt created on 2026-12-12 at 22:25 reports:

- `wireNameTable=...\\tools\\trgame_client_opcodes.tsv rows=2450`
- `ClientProfileId=R187237`
- `EnableRxTranslation=true`
- `EnableTxTranslation=true`
- `EnableBroadSystemMappings=true`
- broad mapping counts `rx:634/tx:635`
- `ServerBuild=2026-12-12 22:05`

This corroborates that an R187237-profile runtime was in use in a later session. Its timestamp does **not** match the retained 2026-12-10 22:04 capture, so it must not be represented as that capture's boot log or exact provenance.

## Revised conclusion

1. The historical 1485 -> 1747 and 1976 -> 742 pair is the R187237 Collection Helper mapping.
2. The retained raw-name labels also match the R187237 wire-name table.
3. The current R188607 profile intentionally uses a different pair: 615 -> 1747 and 1976 -> 312.
4. The previous hypothesis of a mixed namespace is unsupported and should be withdrawn for this capture.
5. The capture must be classified as **R187237-profile evidence**, unless a matching session manifest or boot log proves otherwise. It must not be used as direct runtime proof of the R188607 mapping.
6. Exact executable hash, source commit, settings file, and same-session boot log for the 2026-12-10 capture remain unverified.

## Implementation decision

- Do not add raw 1485 or raw 742 to the R188607 opcode table.
- Do not alter the R187237 table; it already expresses the captured pair.
- Keep R188607's 615/312 mapping as a separate profile-specific candidate.
- Before using the historical capture to implement or validate R188607 Collection Helper, obtain a fresh R188607-profile capture with its boot log, exact settings file, source HEAD, and executable hash archived together.
- Keep the Client dispatcher's static raw-ID analysis separate from AgentServer's logical-opcode resolver analysis. They are different layers and must be reconciled only with profile-specific evidence.

No production source changes, build, or runtime test are included in this report.

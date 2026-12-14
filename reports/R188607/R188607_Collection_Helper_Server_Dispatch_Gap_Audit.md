# R188607 Collection Helper Mission — Server Dispatch Gap Audit

Date: 2026-12-14
Branch: work/r187237-room-inner-opcode-compat

## Scope

Audit the current R188607 protocol profile and AgentServer receive/send source for Collection Helper Mission. This is a source audit only. No production source changes, build, or runtime test were performed.

## Confirmed R188607 profile mapping

`R188607OpcodeTable.cs` contains:

- Request: raw wire 615 -> logical `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` (1747).
- ACK: logical `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK` (1976) -> raw wire 312.

`R188607BroadTestMappingSet` is selected by `ProtocolProfile.Create(..., broadSystemMappings: true)` when profile ID is R188607. RX and TX resolver implementations translate only when their respective Enabled gates are true. This confirms the intended table path, not the deployed server's runtime settings.

## Confirmed AgentServer receive gap

`Opcodes.cs` declares logical opcode 1747 with the Collection Helper Request name.

The receive switch in `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` handles the normal Collection Mission request:

`eServer_COLLECTION_MISSION_GET_USER_MISSION_REQ` (logical 1083) -> `Mission.Handle_CollectionMissionInfo`.

The same switch has no case for:

`eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` (logical 1747).

Therefore, if R188607 raw 615 is translated to 1747 and reaches this switch, there is currently no Collection Helper-specific request handler. Do not route it to the normal Collection Mission handler: they are distinct protocol families and have distinct client resources.

## Confirmed response gap

`Opcodes.cs` declares logical ACK 1976, but the current AgentServer source search found no Collection Helper ACK serializer or send path. The existing `CollectionMissionInfo_ACK` writes logical 365 (normal Collection Mission ACK), not 1976.

The R188607 TX table can translate logical 1976 to raw 312, but mapping alone does not create or send a response.

## Client resource evidence

The R188607 research repository contains:

- `script/mission/levelmission/essencollectionhelpermissioninfo.txt`: categories 1–4 and mission IDs 23692–23794.
- `script/content/collectionhelperstring.data`: Thai UI strings for successful exchange, available exchange, confirmation, and failure.

These resources establish the client-facing feature and its mission-ID catalogue, but they do not define the request/ACK packet layout, player progress model, claim/reward semantics, or DB schema.

## Implementation blockers

Before implementing the handler and serializer, obtain authoritative wire-layout evidence for the R188607 client:

1. A fresh R188607 capture showing raw 615 request bytes and raw 312 ACK bytes, with boot log/profile settings and executable SHA archived together.
2. Static client parser/callback evidence for ACK 1976: field reads, count/stride, nested records, and success/failure conditions.
3. Request construction evidence: exact fields and their widths, especially whether the request carries a category, a mission ID, or a list selector.
4. Progress and reward semantics from client callsites/resources and the relevant DB schema/procedures.

The earlier raw 1485/742 capture is R187237-profile evidence and must not be used as R188607 packet-layout proof.

## Decision

- Keep R188607 mapping 615 -> 1747 and 1976 -> 312 unchanged.
- Do not add an unverified receive handler, empty ACK, or guessed serializer.
- Do not reuse `Handle_CollectionMissionInfo` or `CollectionMissionInfo_ACK`.
- Next work should recover/inspect the R188607 executable and establish the actual request/ACK layouts, then implement the feature as a separate Collection Helper subsystem with persistence only after the data model is proven.

## Verification status

- Static source audit: complete for the files listed above.
- R188607 client binary disassembly in this execution: not performed; the previously uploaded executable is not mounted in the current runtime.
- Build: not run.
- Runtime/client test: not run.

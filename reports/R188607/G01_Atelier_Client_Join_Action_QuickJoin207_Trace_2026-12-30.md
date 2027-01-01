# G01 — R188607 Atelier Join action → QuickJoin raw207 packet trace (2026-12-30)

## Scope and exact Client identity

- Target Client: R188607.
- Executable: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- This is the hash already used by the previous R188607 native trace. Other uploaded EXE variants have different hashes and were not mixed into this analysis.
- Addresses below are VA values in this exact unpacked image. This report distinguishes the numbered Join action, RandomJoin, TeamJoin and GroupJoin. It does not relabel any of them as Competition PartyJoin.

## 1. Numbered Atelier Join_1..Join_10 actions emit QuickJoin raw207

The dispatcher at `0x140D4F630` compares the action-name prefix `Join_` (five bytes) at `0x140D4F76F` against RDATA `0x141E8A588`. On match it calls `0x140D51ED0` at `0x140D4F78B` to resolve the numbered resource row.

The returned row is then consumed as follows:

| Resource-row offset | Use observed in the dispatcher |
|---|---|
| +0x20 | MapNum; copied to the DWORD argument/field serialized by raw207 |
| +0x24 | RoomKindID; copied to the DWORD argument/field serialized by raw207 |
| +0x30 | Small type value; converted into the third one-byte field code 4/5/6/3 |
| +0x34 | Used in adjacent UI/state helper calls, not copied directly as one of the raw207 fields below |
| +0x38 | Used in a UI/state update before packet assembly |
| +0x3C | Copied as the second byte of the three-byte segment in the raw207 request |

At `0x140D4FA80–0x140D4FA9F`, the code copies MapNum and RoomKindID from +0x20/+0x24 and extracts the +0x30/+0x3C values. At `0x140D4FAC9–0x140D4FAF8`, it maps +0x30 as 0→4, 1→5, 2→6, 3→3; other values retain default code 4. It then calls `0x140D530A0` at `0x140D4FB07` with the row MapNum and RoomKindID; the returned DWORD is carried into the packet, but the helper's semantic meaning is not established.

The dispatcher calls common builder `0x140739F50` at `0x140D4FB31`. That builder writes the raw opcode WORD `0x00CF` (decimal 207) at `0x14073A165`, then writes:

| Packet field order after opcode | Width | Value source |
|---|---:|---|
| 1 | 4 bytes | Resource row +0x24: RoomKindID |
| 2 | 1 byte | Constant 2 |
| 3 | 1 byte | Resource row +0x3C |
| 4 | 1 byte | Derived code from resource row +0x30 (4/5/6/3) |
| 5 | 4 bytes | Resource row +0x20: MapNum |
| 6 | 4 bytes | Return value of helper `0x140D530A0` (semantics unresolved) |

The builder then passes the frame to `0x1406E8F90` at `0x14073A29B`. The R188607 opcode table maps wire raw207 to `eServer_QUICK_JOIN_REQ`.

This is not an inferred mapping from labels: the same path resolves the exact `Join_1`…`Join_10` control names present in `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` and calls the raw207 builder. Its RoomKindID/MapNum values are read from the current Atelier `atelier_roominfo.txt` row.

## 2. Server parser cross-check

Current emulator source `AgentServer/AgentServer.Packet/GameRoomHandle.cs` (`Handle_RandomEnterRoom`) reads the QuickJoin request in the matching order:

1. `ReadLEInt32()` → RoomKindID.
2. Three `ReadByte()` calls.
3. `ReadLEInt32()` → MapNum.
4. `ReadLEInt32()` → trailing DWORD.

The server currently ignores the three bytes and trailing DWORD, but its reader layout aligns with the six post-opcode Client fields above. The row's RoomKindID and MapNum are therefore directly cross-checked against the server parse positions. Do not name the three byte fields or the final DWORD beyond the values statically visible above.

## 3. RandomJoin_ is a second raw207 path

The `RandomJoin_` prefix is compared at `0x140D4FCEA` against RDATA `0x141E8A558`. This path creates/registers a `TeamJoin_{}` action object via the virtual function at vtable offset +0x150, stores it in object field +0xC8, and calls `0x140D50740` at `0x140D4FE97`.

`0x140D50740` reads RoomKindID from the action object +0x08, MapNum from +0x04, and a mode byte from +0x10, then calls the same `0x140739F50` packet builder at `0x140D50911`. For this path, the packet arguments show constant byte 2, constant second byte 0, a derived mode code in the third byte, MapNum, and a final DWORD 0. It is still QuickJoin raw207, not Competition PartyJoin raw220.

## 4. TeamJoin_ and GroupJoin_ are separate callback/state paths

- The `TeamJoin_` prefix is compared at `0x140D4FB59` against RDATA `0x141E8A548`. It obtains a callback/action object from the virtual function at vtable offset +0x150 and stores it in +0xC8. The branch proceeds through its own action/state setup. No direct call to raw207 builder `0x140739F50` was found inside this branch.
- The `GroupJoin_` prefix is compared at `0x140D4FEBB` against RDATA `0x141E8A650`. It creates a `TeamJoin_{}` action object using the same vtable slot +0x150, stores it in +0xC8, then calls `0x14150DE80` at `0x140D50102` with values from that object. The inspected target function performs UI/text/state operations; no direct call to raw207 builder or direct opcode write is visible in this branch.
- These findings do not prove that the virtual callbacks could never cause a later network operation elsewhere. They do prove that neither branch directly serializes raw207 in the inspected dispatcher block. Keep their eventual downstream action consumers open.

## 5. Correction to earlier address attribution: no SelectJoin at 0x140D51AA2

The prior report statement that `SelectJoin` at `0x140D51AA2` registered a generic action was inaccurate and is superseded.

At `0x140D51AA2`, the Client loads RDATA `0x141E8A5F0`, the literal `RandomJoin_{}` (length 13). At `0x140D51B3B`, it loads `0x141E8A600`, `GroupJoin_{}` (length 12). The exact executable was scanned for printable ASCII and UTF-16 strings; no literal `SelectJoin` was found. This bounded negative string search is not proof that no equivalent dynamically generated action exists, but it invalidates the previous attribution of the 0x140D51AA2 address to that literal.

No known Client action in this trace has yet been linked to Competition Event PartyJoin raw220. The server-side raw220 handler and the Client raw220 ACK parser are separate existing evidence, but they do not provide the missing outgoing request callsite/body.

## 6. Internal kind-to-code lookup 0x1405CE050 is not a raw220 sender

The helper at `0x1405CE050` reads a 32-bit kind at [argument+0x04] and returns a mapped code; kind 0x0C returns the numeric value `0xDC` (220). It is tempting to call this a raw opcode mapping, but its callers show that this return value is consumed as a field/code in higher-level protocol builders, not written as the outer raw opcode 220.

- Caller `0x1403CF439` passes the mapped value into `0x14070BB30`, whose serialization writes outer WORD `0x0409` (decimal 1033), then a DWORD mapped value, a DWORD argument, and a byte.
- Caller `0x1405CECDC` passes the mapped value to `0x14070B6A0` (outer WORD `0x0536`), `0x14070B7B0` (outer WORD `0x00E7`), and `0x14070B970` (outer WORD `0x01AB`).
- Thus, the kind=12→0xDC branch is an internal protocol code/field in these callers. These call paths do not establish that the Client emits the top-level raw220 `eServer_COMPETITION_EVENT_PARTY_JOIN_REQ` packet.

The raw220 Client sender and body remain unidentified. Do not use this lookup as evidence of the Atelier PartyJoin request; continue from the GroupJoin_/TeamJoin_ callback consumers or other confirmed event-action roots.
## 7. Capture boundary

The uploaded capture files were checked against the R188607 opcode table:

- `protocol_dump.tsv`: 7,506 rows; all recorded phases are login/prelogin; no raw207 or raw220 row.
- `protocol_dump(1).tsv`: 322 rows; login/prelogin; no raw207 or raw220 row.
- `trgame-loopback-20s.pcapng`: 527 frames; the inspected capture is ACK-only and contains no usable application payload for these actions.

These files do not include a completed Atelier Join/PartyJoin interaction. Their lack of raw207/raw220 records is only a capture-coverage limitation, not proof that either opcode is never emitted.

## 8. Current proof boundary and next steps

**Confirmed by static Client analysis:**
- The exact R188607 image hash.
- Numbered Atelier `Join_1`…`Join_10` controls use the `Join_` dispatcher branch and common raw207 QuickJoin builder.
- The raw207 fields RoomKindID and MapNum come directly from the selected resource row.
- Server QuickJoin reader order agrees with the Client field order.
- `RandomJoin_` independently uses the same raw207 builder.
- `TeamJoin_` and `GroupJoin_` are separate action/state paths; no direct raw207 serialization was observed inside those branches.
- The previous attribution of 0x140D51AA2 to SelectJoin is wrong; it references `RandomJoin_{}`.

**Still unknown:**
- Semantic names for the three compact option bytes and trailing DWORD beyond the directly visible constants/source expressions.
- Full semantic role of helper `0x140D530A0` and its DWORD result.
- Eventual virtual callback behavior after TeamJoin_/GroupJoin_ action registration.
- Actual outgoing Client raw220 PartyJoin builder and whether its request body is empty or populated.
- Which current DB membership adapter or seed is intended for personal EventType34 points.

**Next:** finish the downstream consumer of the TeamJoin_/GroupJoin_ virtual callbacks only where it enters the G01 Atelier flow; separately continue raw220 sender discovery through exact callers of the generic opcode mapper without assuming its meaning. Execute the already-added read-only RoomKind diagnostic before proposing any RoomKind metadata/capacity seed. Preserve personal scoring; no PartyType149, subparty/team, or reward seeds are justified.

No C# production code, database rows, stored procedures, opcode maps or Client files were changed in this checkpoint. No build or live Client test was run.


## 2026-12-30 follow-up — kind 0xDC versus outer raw opcode

The kind mapper result is not itself the top-level raw opcode in the two direct callers examined. `0x1403CF439` flows into builder `0x14070BB30` which writes outer opcode `0x0409`; `0x1405CECDC` flows into builders writing outer `0x0536`, `0x00E7`, and `0x01AB`. Numeric equality with raw220 is therefore coincidental at this proof layer; the raw220 PartyJoin sender remains unresolved.

# Task56 — R187237 GuildMatch ActionNotify Conditional Body Reconstruction

**Repository:** Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237  
**Branch:** work/r187237-room-inner-opcode-compat  
**Client input:** `/mnt/data/trgame_unpacked.exe`  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**ImageBase:** `0x140000000`

## Executive finding

The R187237 client routes both outer server wire opcode **1208** (`eServer_GUILDMATCH_ACTION_NOTIFY`) and room-inner wire opcode **848** (`eRoom_GUILDMATCH_MATCH_ACTION_NOTIFY`) to the same parser at **VA 0x140723DB0**.

This parser does not consume only the CSV descriptor `b2 b1`. It reads:

1. Int16 status
2. The complete GuildMatch party-info structure via reader VA `0x14074D1B0`
3. One-byte master flag
4. An additional Int32 only when status equals 1

The existing RoomServer serializers align with these conditional branches:

- `GetRivalGuildInfo` emits status, full party-info body, master flag, and trailing Int32 81. It is used on the status==1 acceptance path.
- `InvitingForGuildMatch` emits status, full party-info body, and master flag, with no trailing Int32. It is used by the non-1 invitation/response path.

No serializer change is justified by this finding. The purpose of this report is to record the independently reconstructed client contract and prevent a false “CSV b2 b1 means two fields only” interpretation.

## 1. Binary identity

The attached binary was read directly from the current conversation upload.

- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+
- ImageBase: `0x140000000`

## 2. Dispatcher proof

The client outer dispatcher begins at VA `0x14064D2D0`. Its relative jump table is based at VA `0x14066D164`. After converting the table VA to the PE raw file offset (the `.text` section raw/virtual delta is `0xC00`), the following entries resolve:

| Raw wire | Namespace name | Jump-table raw offset | Case VA |
|---:|---|---:|---:|
| 1208 | `eServer_GUILDMATCH_ACTION_NOTIFY` | `0x66D83C` | `0x14066792D` |
| 848 | `eRoom_GUILDMATCH_MATCH_ACTION_NOTIFY` | `0x66D29C` | `0x14066792D` |

Both cases call parser VA `0x140723DB0`.

The raw opcode values are distinct namespaces. The same destination is a direct jump-table observation, not a name-based assumption.

## 3. Parser VA 0x140723DB0

The relevant instructions perform these reads:

- `ReadLEInt16` (2 bytes) into the status field.
- Call `0x14074D1B0` to populate the party-info structure.
- `ReadByte` (1 byte) for the master flag.
- Compare status with 1.
- If status is 1, read one additional Int32.
- Invoke the consumer through the manager vtable at offset `+0x1CA0`, passing status, the trailing Int32, the master flag, and the parsed structure.

The shared party-info body reader is the same helper used by the MyPartyInfo ACK parser. Its field order is documented in Task55.

## 4. Consumer cross-check

The callback path logs `onRecvGuildMatchActionNotify`. The consumer function begins at VA `0x1415237E0`.

It receives status, master flag, and the parsed party-info structure. The function branches on status==1 and the master flag before updating the GuildMatch room UI. This is consistent with the conditional trailing Int32 in the network parser.

## 5. Server serializer parity

### Outer status==1 path

`RoomServer/RoomServer.Packet.Send/GetRivalGuildInfo.cs` writes:

1. Outer opcode `eServer_GUILDMATCH_ACTION_NOTIFY`
2. Int16 status
3. Constant Int32 2
4. Master nickname (UInt16 length + bytes)
5. GuildMatchRoomID (Int32)
6. Constant Int32 1
7. Room name (UInt16 length + bytes)
8. Guild number (Int32)
9. Guild name (UInt16 length + bytes)
10. Constant Int32 0
11. Room ID (Int32)
12. Constant Int32 1
13. Constant Int32 0
14. Int16 -1
15. Int16 0
16. Guild level (Int16)
17. Int32 0
18. Int32 -1
19. Master flag (Byte)
20. RoomKind value 81 (Int32)

This matches the parser's status==1 branch: status, full party structure, master flag, trailing Int32.

### Inner non-1 path

`RoomServer/RoomServer.Packet.Send/InvitingForGuildMatch.cs` writes:

1. Inner opcode `eRoom_GUILDMATCH_MATCH_ACTION_NOTIFY`
2. Int16 status
3. The same party-info structure
4. Master flag (Byte)

It does not append the trailing Int32. The current call site uses this serializer only in the `num != 1` branch, which matches the client parser's conditional read.

The two serializers intentionally differ in the two Int16 fields immediately before Guild level:

- Outer acceptance: `-1, 0`
- Inner non-1 notification: `0, 1`

These values are preserved. Their UI semantics are not inferred here.

## 6. Distinguish the three GuildMatch messages

Do not conflate:

- `eRoom_GUILDMATCH_MATCH_ACTION_REQ` — inner request wire 1266; server handler responds with inner ACK 1688.
- `eRoom_GUILDMATCH_MATCH_ACTION_NOTIFY` — inner notification wire 848; shared ActionNotify parser.
- `eServer_GUILDMATCH_MATCH_ACTION_REQ` — outer request wire 1469; routes to AgentServer's ChooseGuildForMatch path and is still fail-closed pending exact client request-body reconstruction.

The successful outer Match Action request (1469) remains the important unclosed gate for end-to-end Guild selection. The fact that the ActionNotify response is understood does not authorize enabling request 1469.

## 7. Current implementation boundary

No Source code or opcode mapping was changed for this task. The existing `GetRivalGuildInfo` and `InvitingForGuildMatch` serializers match the client parser's conditional layout.

Still outstanding:

1. Recover the exact outbound body for outer request wire 1469 from the client sender path.
2. Validate its status and GuildMatchRoomID semantics against the client UI state.
3. Only then decide whether the current AgentServer request parser and RoomServer `RM_ChooseGuildForMatch` forwarding path can be enabled.
4. Run Windows MSBuild and runtime acceptance; neither is claimed by this report.

## 8. Validation boundary

This report is based on direct PE inspection and bounded x64 disassembly of the dispatcher, parser, shared body reader, and consumer. It is not a live Client test and is not a Windows Server Build result.


## 9. Additional distinction — inner Match Action request wire 1266

The client sender for room-inner request wire 1266 was also inspected to avoid conflating it with outer request wire 1469.

- Sender helper VA: `0x14068F2D0`
- It writes outer packed-room wire opcode `1885`
- It writes inner wire opcode `1266`
- It writes a 16-bit status value
- It writes one 64-bit value from its `r8` argument

Callsite VA `0x141099090` invokes this helper with status `3` and the 64-bit value loaded from `[rbx+0x30]`.

The current RoomServer handler `Handle_ProcessInviteForGuildMatch` reads the Int16 status and then reads only the low Int32 before looking up a GuildMatch room. The high Int32 of the client-written 64-bit value is not semantically identified by the current evidence. It is not safe to assume it is padding or zero.

This does **not** establish the body of outer request wire 1469. That request remains a separate fail-closed gate. No change was made to the 1266 handler because the meaning of the upper 32 bits has not been established.


## 10. Outer TX mapping gate

The name-matched outer manifest identifies:

- `eServer_GUILDMATCH_ACTION_NOTIFY`: raw wire 1208, legacy logical 1511
- `eServer_GUILDMATCH_MY_PARTYINFO_ACK`: raw wire 1233, legacy logical 952

Neither logical-to-wire pair is present in `ApprovedTxEntries`:

- `1511 -> 1208`
- `952 -> 1233`

The normal compatibility-test configuration has broad system mappings enabled by default, so both outer notifications can be translated in that mode. In narrow approved mode, these two packets remain untranslated unless their pairs are explicitly approved. This is a deployment gate, not evidence that either body serializer is wrong.

The inner room notifications (848 and 669) use `R187237RoomOpcodeTranslator` and do not depend on the outer TX approval list.


## 11. Server-side follow-up — validate inner Match Action request 1266

The client helper emits packed outer 1885 / inner 1266 for nonzero statuses before the separate raw 1469 request. The inner request body is Int16 status + Int64 PartyID sourced from Network Manager +0x9450.

After the ACK1991 reservation lifecycle was implemented, the server has a canonical PartyID format for its RoomKind79 rooms: high DWORD 1 and low DWORD equal to the reserved GuildMatchRoomID. AgentServer now validates inner 1266 before forwarding it to RoomServer:

- Exact body width must be 10 bytes.
- Status must be 1–3 (status 0 does not use this inner packet path).
- PartyID high DWORD must be 1 and low DWORD positive/in range.
- The low DWORD must match the current RoomKind79 room mirror's GuildMatchRoomID, and the mirror's GuildNum must match the account's guild.
- The current room mirror must belong to the account's current RoomServer. The mirror is authoritative; the asynchronous account mirror field is not an additional gate.

Invalid or stale PartyIDs are withheld. Valid requests are forwarded unchanged to the existing RoomServer handler, which retains its legacy status response behavior. The handler milestone is metadata-only; no PartyID body bytes are copied into the event detail.

This validation uses the newly established server-issued PartyID lifecycle; it does not reinterpret the unrelated caller-supplied PartyID in outer Raw1469.

# Task57 — R187237 GuildMatch Outer Match Action Request 1469 Body Reconstruction

**Repository:** Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237  
**Branch:** work/r187237-room-inner-opcode-compat  
**Client input:** `/mnt/data/trgame_unpacked.exe`  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**ImageBase:** `0x140000000`

## Executive finding

The previously fail-closed outer request **1469** (`eServer_GUILDMATCH_MATCH_ACTION_REQ`) now has a directly recovered client sender and body layout:

| Body offset | Width | Client value |
|---:|---:|---|
| 0 | 2 bytes | Int16 status |
| 2 | 8 bytes | Int64 PartyID |

The client writes exactly **10 body bytes** before the frame's trailing sequence byte. This is **not** the legacy server parser's Int16 status + Int32 GuildMatchRoomID contract.

The 64-bit value is explicitly labelled `PartyID` at the relevant caller's diagnostic string (`CANCEL : PartyID[%ld]`). This establishes the field's client-side identity label, but it does not yet prove how PartyID maps to the server's `GuildMatchRoomID`, room ID, party object, or any database key.

**Safety decision:** raw 1469 remains fail-closed. Do not route it to `GuildMatchHandle.Handle_ChooseGuildForMatch`, which currently reads Int16 + Int32.

## 1. Binary identity and address conversion

The inspected client is the attached unpacked binary:

- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- AMD64 / PE32+
- ImageBase: `0x140000000`

The .text VA-to-file mapping used for the disassembly is:

`fileOffset = RVA - 0xC00`

The sender and callsite addresses below are VAs, not file offsets.

## 2. Shared sender helper

The client helper begins at **VA `0x14068F2D0`** and occupies the runtime-function range:

- Begin: `0x14068F2D0`
- End: `0x14068F868`

This helper has two distinct packet-construction paths. The first path writes packed-room outer opcode 1885, inner opcode 1266, an Int16 status, and an 8-byte value sourced from the network manager's `[rsi+0x9450]`. That is the separate inner request previously documented in Task56.

The second path is the newly relevant outer request 1469:

- At `0x14068F5E1`, the helper initializes a second packet buffer.
- At `0x14068F606`, it writes outer opcode `0x05BD` (1469).
- At `0x14068F635`, it writes the original status argument from `r14w` (the helper saved the incoming `edx` at function entry).
- At `0x14068F65F`, it writes the original 64-bit argument from `r15` (the helper saved incoming `r8` at function entry).
- At `0x14068F676`, it submits the constructed packet through the common network send helper `0x1406705A0`.

The writes are width-explicit in the instructions: 2 bytes for the status and 8 bytes for the second value. There is no Int32 truncation in this sender path.

The outer 1469 construction is conditional inside the shared helper: it is skipped when the local string value compared at `0x14068F50F` equals the literal `false`; otherwise this second packet is built and submitted. This condition does not change the body layout when the packet is sent.

## 3. GuildMatch callsite and PartyID label

A concrete caller exists at **VA `0x141099090`**, in its own runtime-function range `0x141099090–0x1410990E8`.

The caller performs these checks and operations:

1. Checks the current room-kind field against `0x4F` (79).
2. Requires the object field at `[rbx+0x70]` to be nonzero.
3. Loads the qword at `[rbx+0x30]`.
4. Passes that qword to a diagnostic call using the string at VA `0x141D70B28`: `CANCEL : PartyID[%ld]`.
5. Loads the same qword into `r8`, sets `edx = 3`, and tail-jumps to helper `0x14068F2D0`.

Therefore this callsite sends status **3** and the same 64-bit value it labels as **PartyID**. The log string is a client binary string, not a name inferred from the legacy server.

The caller's RoomKind 79 guard also ties this sender path to the GuildMatch waiting-room context. It does not, by itself, prove that PartyID equals `GuildMatchRoomID`.

## 4. Important separation from inner request 1266

The same helper emits two different requests in different buffer-building blocks:

- Inner packed-room request: outer 1885 + inner 1266 + Int16 status + Int64 value sourced from `[rsi+0x9450]`.
- Outer Match Action request: outer 1469 + Int16 status + Int64 PartyID passed in `r8`.

These are not the same request and their 64-bit values are sourced differently. The earlier Task56 finding about the 1266 request's upper 32 bits remains unresolved; Task57 does not reinterpret that field as PartyID.

## 5. Server-side mismatch confirmed

The existing legacy AgentServer handler is:

`GuildMatchHandle.Handle_ChooseGuildForMatch`

It reads:

1. Int16 status
2. Int32 `guildmatchroomid`

That is a 6-byte body parser. The client sender for raw 1469 writes a 10-byte body and labels its second field PartyID. Reusing the legacy handler would consume only the low 32 bits and silently discard the upper 32 bits. It would also assign a semantic name (`GuildMatchRoomID`) not established by the client evidence.

No such truncation or semantic alias is accepted.

## 6. Source change in this task

Updated `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`:

- The raw 1469 gate remains in `Handle_UnmappedStageRequest`.
- Its source comment now records the verified Int16 + Int64 PartyID body and explicitly states why the legacy Int32 mapping is not approved.
- The warning and protocol trace now report the recovered body shape and the remaining PartyID-to-server-entity mapping blocker.
- No request body is logged, and no raw 1469 handler or opcode mapping was enabled.

No RoomServer serializer, database schema, party model, or room state transition was changed.

## 7. Remaining work before enabling 1469

1. Trace where the 64-bit PartyID at `[rbx+0x30]` is created, assigned, and consumed in the client.
2. Determine whether it identifies a GuildMatch party, a party record, or another client-side object; do not assume it is a room ID.
3. Recover the status enum meanings for all reachable caller values (the identified GuildMatch callsite passes 3).
4. Inspect the server's GuildMatch party/room creation model and decide whether an explicit 64-bit PartyID model or lookup is required.
5. Only after that, implement a dedicated R187237 parser/handler and a verified mapping to the RoomServer state transition.

## 8. Validation boundary

This finding is based on direct disassembly of the attached client binary, the sender's register/field-width writes, the RoomKind 79 caller, and the PartyID diagnostic string. It is not a live Client test.

The source change and report were committed to the working branch. No C# build, Node test execution, GitHub Actions success, or live client acceptance is claimed.


## 12. Server implementation update — validated PartyID resolution

The later ACK1991 lifecycle work provides a constrained server-side identity source for GuildMatch rooms created by this AgentServer:

- ACK1991 serializes the canonical PartyID as high DWORD 1 plus the reserved GuildMatchRoomID low DWORD.
- MyPartyInfo uses the same high-DWORD/low-DWORD composition.
- The AgentServer room mirror retains GuildMatchRoomID, RoomKindID, and RoomServerID.

Raw 1469 is now routed to a dedicated R187237 handler. It does **not** reuse the legacy 2+4-byte client parser and does not blindly truncate an arbitrary Int64. The handler:

1. Requires exactly 10 body bytes (Int16 status + Int64 PartyID).
2. Accepts only the observed status range 0–3.
3. Requires PartyID high DWORD 1 and a positive low DWORD that fits the server room-key range.
4. Requires the caller to be in its own valid RoomKind79 mirror and to have a valid guild and RoomServer identity.
5. Resolves the low DWORD to exactly one RoomKind79 mirror on the same RoomServer, and rejects self-targets and same-guild targets.
6. Forwards the validated low-DWORD room key through the existing internal RM_ChooseGuildForMatch 2+4-byte contract. RoomServer retains its existing status==1 acceptance behavior and non-1 notification behavior.

This mapping is deliberately bounded to PartyIDs that resolve to a currently mirrored waiting room on the caller's RoomServer. It does not assert that every client-supplied PartyID equals the caller's ACK1991 PartyID; selected TeamList entries may refer to a different GuildMatch room. Unknown, stale, cross-RoomServer, ambiguous, malformed, or non-canonical IDs remain rejected.

The raw 1469 receive path no longer enters the generic unmapped-stage gate. The dedicated source-contract test now checks the exact body parser, canonical PartyID guard, unique same-RoomServer resolution, and internal forwarding boundary.

**Validation boundary:** source inspection and JavaScript syntax validation only. No C# build, full acceptance execution, or live Client test is claimed.

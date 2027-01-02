# R188607 G01 — ROOM_LIST Client request writer contract (2027-01-02)

## Scope

This traces the actual R188607 Client sender for raw1015 / logical1513. The goal is to prevent the AgentServer from decoding the request using a guessed legacy layout. It does not assume that this room-search request controls the ten Atelier SelectMode cards.

Client binary:
- \`trgame_unpacked(1).exe\`
- SHA-256: \`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4\`
- ImageBase: \`0x140000000\`

## Client sender

R188607 opcode manifest maps:
- raw request 1015 → logical \`eServer_ROOM_LIST_REQ\` (1513 / \`0x05E9\`);
- raw ACK 991 → logical \`eServer_ROOM_LIST_ACK\` (436).

The Client packet writer for logical 1513 is function \`0x140720AB0\`. Its only direct callsite found in the full disassembly is \`0x1413160EC\`.

The caller's control callback at \`0x1413155E0\` matches the control name \`SearchBt\` and calls \`0x141315E90\` at \`0x14131581C\`. The latter obtains a string from the child object at \`this+0x20\` through its vtable slot \`+0x28\`, then calls the request writer.

### Exact request body grammar

The sender writes the following after the two-byte logical opcode 1513:

1. BYTE: low byte of the DWORD supplied from caller object \`+0x28\`.
2. UInt16 string byte length.
3. Exactly that many string bytes from the string returned by child object \`this+0x20\`, vtable slot \`+0x28\`.
4. DWORD: low 32 bits of caller object \`+0x60\`.
5. BYTE: low byte of caller object \`+0x2C\` (passed as the fifth function argument).

The string helper \`0x1406BC430\` independently confirms the string encoding on this path: it writes a two-byte length then copies exactly that many bytes. The request writer submits the resulting buffer through \`0x1406E8F90\`.

The nearby Client resource strings \`INPUT_NICKNAME_IN_SEARCHEDIT\` and \`nickname%d\`, together with the \`SearchBt\` control route, indicate that this is a search-oriented room-list request. The exact business meanings of the first BYTE, DWORD and final BYTE still need to be mapped to their Client model fields; they are intentionally kept as neutral field labels in this report.

## Server mismatch

Current AgentServer \`GameRoomHandle.Handle_GetRoomList\` reads:
1. Int32 roomKindId;
2. Int32 reserved;
3. Int32 page;
4. BYTE getCount.

That fixed-width 13-byte parser is not aligned with the R188607 Client sender's variable-length body:
\`BYTE + UInt16-length string + DWORD + BYTE\`.

Therefore the current R188607 request decoder is structurally incompatible with the Client. The type-0 RoomList ACK row layout previously compared in [the companion report](G01_Atelier_RoomList_REQ_ACK_Client_Contract_2027-01-02.md) still matches; the defect identified here is the request parser, not the response row writer.

## R188607-only diagnostic addition

Updated \`GameRoomHandle.Handle_GetRoomList\` to inspect the Client-proven wire grammar using a temporary reader offset, then restore the original offset before existing handler processing. The new log is \`ROOM_LIST_REQUEST_WIRE\` and records:
- first BYTE;
- search string byte length only (never the string content);
- DWORD value;
- final BYTE;
- number of current in-memory RoomList entries whose RoomKindID exactly equals that DWORD, as a comparison only.

Malformed/truncated request layouts produce a corresponding diagnostic event. The diagnostic does not yet label the DWORD as RoomKind/page/count and does not change the response semantics. The legacy fixed-width response path remains in place until the Client field semantics and correct filtering rules are fully established.

## What is proven / what remains open

Proven:
- the Client writes logical1513 / RoomList request with the exact field order above;
- the caller is the SearchBt path and obtains a string from the child control;
- the present fixed-width Server parser does not match that wire layout;
- the diagnostic reads the new fields without changing the PacketReader offset and without logging the search text.

Still open:
- semantic names for each neutral field;
- whether the DWORD is the selected RoomKind, page size, or another list key;
- whether the string filters room title, room-master nickname, or another field;
- the exact rules for filtering open room entries and building the ACK header page values;
- whether this request is tied to Atelier's ten stage cards. The Jan 2 log shows raw1015 during EventChannel initialization but contains no request-body values, so it does not prove the requested data relates to RoomKinds392–400/402.

## Verification boundary

- GitHub readback source inspection only.
- No request/ACK behavior was changed by this diagnostic patch.
- No C# Release build, deployed AgentServer restart, live raw1015 field-value capture or Client test was performed.
- No Client executable, game resource, database row, RoomKind metadata or opcode mapping was changed.

## Next action

After rebuilding/restarting AgentServer with the diagnostic, use the same connection's \`ROOM_LIST_REQUEST_WIRE\` line to see the actual values. Then trace the Client model writers for \`this+0x28\`, \`this+0x2C\` and \`this+0x60\` to assign their meanings. Only then implement an R188607-specific request decoder and filter semantics, preserving the legacy parser for other profiles.

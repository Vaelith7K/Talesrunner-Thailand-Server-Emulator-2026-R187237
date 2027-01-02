# R188607 Room Entry ACK — Missing Shared 16-byte Extension (2027-01-02)

## User-visible symptom under investigation

With the R188607 Client, creating a room or entering Farm/Park can close/crash the Client during room initialization. The user reports that the R187237 Client enters Farm/Park normally with the same server lineage.

The misleading AgentServer log prefix R187237 GuildMatch was separately identified as a generic legacy label triggered for guild members, not proof of R187237 handler dispatch. See reports/R188607/G01_RoomServer_Forwarding_Log_Profile_Label_Clarification_2027-01-02.md.

## Strong Client parser contract

Binary inspected: trgame_unpacked(1).exe
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- ImageBase: 0x140000000
- Active R188607 opcode row: ENTER_ROOM_ACK raw 888.

The R188607 raw-888 parser starts at Client VA 0x1407942E0.

Relevant receive order:
1. Parse the common room header and fields through PosWeight.
2. At 0x140794578–0x14079458E, zero a 16-byte local buffer and request exactly 0x10 bytes from the packet reader using 0x1402DF230.
3. At 0x1407945D5, pass that block to helper 0x14190B870 along with the parsed room context.
4. Only after that shared block, branch on RoomKind 75/76 and invoke Farm-specific parser 0x1406BAD20; RoomKind 75 also invokes the public-Farm parser 0x140762FB0.
5. Consume a further trailing BYTE after the optional Farm parsing.

Helper 0x14190B870 copies the 16-byte structure into Client global 0x142A8BC90 at 0x14190BAB3. A follow-on path at 0x14190B6F9 only activates its optional processing when the first WORD equals 2 and the DWORD at offset +4 is nonzero. Therefore an all-zero 16-byte block is the neutral “no optional room extension” value; it satisfies the unconditional read while keeping that optional branch inactive.

This is not the same as the Farm block: the Client reads the common 16-byte extension first, then separately parses Farm fields. For Farm rooms, the four Farm DWORDs must remain after this shared extension.

## Server mismatch found

Source: RoomServer/RoomServer.Packet.Send/GameRoom_SendRoomInfo.cs
- The generic room/Park/Atelier serializer wrote PosWeight, then only one BYTE, then any applicable small-RoomKind count.
- Runtime log for Atelier RoomKind 398 showed R188607 raw888 / logical 91 ENTER_ROOM_ACK payloadBytes=65.
- The R188607 parser needs 16 bytes at the shared-extension position before it reads the trailing BYTE. The generic serializer was therefore short by 15 bytes at that position and did not provide the complete shared block.

Source: RoomServer/RoomServer.Packet.Send/SendFarmInfo.cs
- The Farm serializer wrote PosWeight then immediately started its Farm-specific block (FarmUnique, weather, sky, farm type, strings, dates, flags, counters).
- The R188607 Client reads the same 16-byte shared extension before calling the Farm-specific parser. Without the extension, the Farm parser would begin 16 bytes too early and interpret the start of Farm data as the common block.

This shared parser contract can explain why both general/Park/Atelier entry and Farm entry fail on R188607 even though the R187237 Client accepts the legacy layout. It is a strong source-level mismatch consistent with the observed symptom; the new bytes still require Release build and live-client confirmation.

## R188607-only correction committed

The correction is restricted by the recipient session's immutable ProtocolProfileId; R187237 retains the existing packet bytes.

1. GameRoom_SendRoomInfo
   - Constructor now takes explicit profileId.
   - Both room creation and later room-join call sites pass User.ProtocolProfileId / Client.ProtocolProfileId.
   - For exact profile R188607 only, writes four zero DWORDs immediately after PosWeight, then preserves the existing trailing BYTE and optional small-RoomKind count.
   - For R187237, writes exactly the previous single trailing BYTE.

2. SendFarmInfo
   - Uses the recipient User.ProtocolProfileId.
   - For exact profile R188607 only, writes four zero DWORDs after PosWeight and before the Farm-specific block.
   - For R187237, Farm data still follows PosWeight directly.

Source commits:
- 3432682d516bda1ab4f3d015782bc05f530008b6 — generic room serializer.
- 6348cf4eba3ccbe14b08d61f79ff89e20424cb25 — Farm serializer.
- 80519100308b402f9c127bfb477de642e68b33e3 — room-creation call site passes session profile.
- 16a2c425c1532d8152f343690b6d5c3a029df8e9 — room-join call site passes recipient profile.
- ff07ac137e76551b04773b76ba56e6ce2c0faeb4 — clarified Farm block ordering comment.

A source acceptance script was added:
tools/tests/r188607_room_enter_ack_extension_acceptance.js
- Checks R188607-only generic and Farm extensions.
- Checks the extension's placement before generic tail / Farm data.
- Checks both creation and join call sites pass the session-owned profile.
- Checks the legacy R187237 layout remains guarded out.
- The script has not been executed in this environment; source read-back confirms the required guards, four writes, and both updated call sites.

## Expected next runtime discriminator

For a normal room such as Atelier RoomKind 398:
- Before correction: observed ENTER_ROOM_ACK raw888 payloadBytes=65.
- After correction: expected payloadBytes=81 (+16), with the same header fields and subsequent packet sequence.
- NEW_ROOM_USER_ACK should retain its existing payload size/layout; this patch does not change it.

For Farm RoomKind 75/76:
- The emitted ENTER_ROOM_ACK should be exactly 16 bytes longer than the same Farm ACK generated before this patch, with the Farm-specific bytes following the new common block.

Do one simple create-room/Park entry and one Farm entry after rebuilding/restarting RoomServer from this branch. Verify:
1. RoomServer actually runs the newly built binary.
2. R188607 generic room ENTER_ROOM_ACK TX size increases by 16 (e.g. 65→81 for the previously observed RoomKind398 packet).
3. Client remains connected and reaches the room.
4. Farm ACK's SendFarmInfo bytes log increases by 16 and the Farm fields are parsed after the common extension.
5. Recheck R187237 only if you have a separate compatibility test environment; its serializer branch should remain byte-identical by source.

No Client executable/resources, opcode maps, DB data, or protocol handlers were changed. No Release build or live-client test is claimed. If the Client still disconnects after this alignment, next inspect the R188607 NEW_ROOM_USER_ACK field-by-field contract and exact serialized size; do not return to the unrelated GuildMatch label as the cause.

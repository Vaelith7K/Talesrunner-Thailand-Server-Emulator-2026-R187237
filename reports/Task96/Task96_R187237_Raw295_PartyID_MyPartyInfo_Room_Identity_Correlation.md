# Task96 — Raw295 PartyID and MyPartyInfo room-identity correlation

## Scope

Continue the Raw295 investigation by comparing the exact MyPartyInfo response layout, the Client callback writes, the Raw295 caller's selected GuildMatch UI model, and the Server's account room-state mirrors. The goal is to distinguish a PartyID identifying the sender's current/source room from one identifying the selected destination room.

Client artifact: `trgame_unpacked.exe`
SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Established paired identity from MyPartyInfo

Task87's Client callback and Server serializer trace establishes that the same MyPartyInfo response carries two related identifiers:

- The PartyID QWORD is serialized from the room's GuildMatch identity as `(1UL << 32) | GuildMatchRoomID`.
- The response separately carries `room.ID` as an Int32.
- Client callback `0x141562410` stores the QWORD into Network Manager `+0x9450` and stores the Int32 room session into the GuildMatch UI model at `+0x20`.
- The same callback stores PartyInfo body offset `+0x88` into UI model `+0x1C`; the current Server serializer emits literal 1 at that body position.

This confirms that MyPartyInfo provides a paired representation of a GuildMatch room: PartyID (high DWORD 1, low DWORD GuildMatchRoomID) and its room-session ID.

## Raw295 caller correlation

The Raw295 caller at `0x141511680–0x14151508C` obtains a GuildMatch UI model through the object passed at `[rsi+0x28]` and helper `0x141562010`. It reads that model's `+0x1C` field for Raw295 field 1 and reads the Network Manager `+0x9450` QWORD for the trailer.

However, Raw295 field 2 is not loaded from UI model `+0x20`. It is read from caller stack slot `[rbp-0x50]`. Task92/93 established that this slot has no reaching definition on the Raw295 path. The only explicit store is in a separate switch path that exits through a different branch before Raw295 construction.

Therefore:
- The MyPartyInfo callback proves the Client has a valid paired room-session value at UI model `+0x20`.
- The Raw295 sender does not demonstrably serialize that value into field 2.
- Field 2 remains untrusted and must not be assumed to be the paired room-session ID.
- PartyID is the only field in this Raw295 body whose provenance is tied to the MyPartyInfo room identity.

## Critical ambiguity retained

The caller obtains a GuildMatch UI model and the manager's PartyID, but static disassembly alone does not prove whether the selected model represents:
1. the sender's currently occupied/source GuildMatch room, or
2. a different room selected as the destination.

The Server already tracks:
- `Account.CurrentRoomId`;
- `Account.CurrentGuildMatchRoomId`;
- the room mirror's `NormalRoom.ID`;
- the room mirror's `NormalRoom.GuildMatchRoomID`.

A decrypted live capture can distinguish the cases by correlating the new diagnostic fields:
- `partyIdMatchesAccountGuildMatchRoom`;
- `partyRoomIsAccountCurrentRoom`;
- `sessionRoomIsAccountCurrentRoom`;
- `partyRoomId`;
- `accountCurrentRoom`;
- `partyRoomSessionSame`.

Interpretation:
- If PartyID matches the account's current GuildMatchRoomID and the candidate room is the account's current room, it is the sender's source/current room.
- If PartyID does not match the account's current GuildMatchRoomID and the candidate resolves to another RoomKind79 room, it is consistent with a selected destination room.
- If the PartyID candidate and legacy field2 lookup differ, do not route based on field2 until its provenance is fixed.

## Source change

Only diagnostic enrichment was made in `AgentServer/AgentServer.Packet/GameRoomHandle.cs`:
- Compare PartyID low DWORD with `CurrentGuildMatchRoomId`.
- Compare PartyID-derived candidate room with `CurrentRoomId`.
- Compare legacy field2 room candidate with `CurrentRoomId`.
- Log the candidate room ID and Agent room-server ID.

No room-routing, password, authorization, or response behavior was changed.

## Validation limits

- Static review of the uploaded R187237 Client disassembly and current Server source.
- No decrypted live Raw295 capture, C# build, Node acceptance run, or successful GitHub Actions run is claimed.

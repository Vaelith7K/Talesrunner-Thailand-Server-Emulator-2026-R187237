# Task94 — Raw295 PartyID/session correlation and password-policy audit

## Scope

Continue Task93 by reconciling the Raw295 sender's three Int32 fields and trailing PartyID with the AgentServer room mirror, then inspect the exact RoomKind79 password policy. This task adds metadata-only diagnostics; it does not change the selected room, authorization rules, or forwarded password.

Client artifact:
- `trgame_unpacked.exe`
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## New findings

1. Task87 identifies the Raw295 body as three Int32 values, a length-prefixed string, and an Int64 PartyID sourced from Client Network Manager `+0x9450`.
2. Task70/86 establish that the post-MyPartyInfo PartyID shape is `(1UL << 32) | GuildMatchRoomID`, and that RoomServer's GuildMatch Match Action consumes the low DWORD through `Rooms.GetRoomForGuild`.
3. Task92/93 establish that Raw295 field 2 is read from a caller stack slot with no reaching definition in the relevant Client path. It is therefore not safe to assume it is a valid room-session ID.
4. The existing AgentServer room mirror provides two independent lookups:
   - `Rooms.GetRoom(roomsession)` uses the untrusted/unknown second Int32 as a room session;
   - `Rooms.GetRoomForGuild((int)partyIdLow)` resolves the PartyID low DWORD as a GuildMatchRoomID.
5. The relationship between those two lookup results is not yet established for every Raw295 caller variant. The implementation therefore records whether the results exist and whether they refer to the same room, but **does not switch routing**.
6. A separate deterministic policy mismatch exists for a resolved RoomKind79 room:
   - AgentServer's RoomKind79 MAKE_ROOM path deliberately replaces the requested password with an empty string.
   - RoomServer's NormalRoom constructor stores `settings.Password` and derives `HasPassword` from whether it is empty.
   - RoomServer's `EnterRoomCheck` rejects a non-admin when `Password != pw` for every RoomKind except 75; RoomKind79 has no exemption.
   - The Raw295 Client sender's observed string source is the literal `"4321"`.
   - Therefore, if Raw295 resolves a normal-user target RoomKind79 room, the current Server will reject the request at the password check (`ErrorCode=7`) because the stored password is empty and the supplied string is non-empty.
7. The above is a conditional finding: it applies when the Raw295 target is RoomKind79 and the caller is a normal user. The third Int32 is recorded as a client kind/mode hint only; this task does not assume it equals the resolved room's RoomKindID.

## Source instrumentation

Updated `AgentServer/AgentServer.Packet/GameRoomHandle.cs`:

- Reads the trailing Int64 PartyID after the already-bounded password.
- Requires at least 9 bytes to remain after the password (8-byte PartyID plus final sequence byte).
- Derives PartyID high/low DWORDs.
- Performs a diagnostic-only `Rooms.GetRoomForGuild(lowDWORD)` lookup when high DWORD is 1 and low DWORD is nonzero.
- Compares the PartyID-derived room with the existing `Rooms.GetRoom(roomsession)` result.
- Records field 1, field 2, field 3 hint, PartyID halves, current account GuildMatchRoomID, both lookup outcomes, resolved room kind/password state, and password mismatch as metadata. It does not log password contents or the full PartyID.
- Preserves existing behavior: the second Int32 remains the routing key, the original password is forwarded, and the first Int32 remains the final RM field.

Updated `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` to guard trailer consumption, the candidate lookup, comparison, password-mismatch diagnostic, and unchanged forwarding route.

## Compatibility decision

- Do not yet replace `Rooms.GetRoom(roomsession)` with the PartyID lookup. The PartyID low DWORD is a GuildMatchRoomID, but the Client has not yet proven whether it identifies the source lobby or the target room for every sender variant.
- Do not yet normalize `"4321"` to an empty password. The mismatch is deterministic for RoomKind79, but the correct request-specific password semantics should be confirmed against a decrypted Raw295 capture and the resolved target room.
- Keep the current routing and password behavior unchanged until a capture shows the two lookup results and target room kind.
- Do not add PartyID authorization/equality checks based solely on naming.

## Validation limits

- Rechecked the exact Client Raw295 caller and helper disassembly around `0x14151234E–0x141512419` and `0x1406C2ED0–0x1406C338D`.
- Re-read AgentServer Raw295 parser, RoomKind79 MAKE_ROOM normalization, RoomServer NormalRoom constructor, and `EnterRoomCheck`.
- Static source/disassembly review only. No C# build, Node acceptance-suite execution, live Client test, or successful CI run is claimed.

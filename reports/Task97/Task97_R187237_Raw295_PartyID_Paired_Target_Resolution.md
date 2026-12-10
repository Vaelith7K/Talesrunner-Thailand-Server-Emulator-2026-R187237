# Task97 — R187237 Raw295 PartyID paired-room resolution

## Scope

Resolve the Raw295 room-selection ambiguity using the Client's proven PartyID provenance and the RoomServer's actual GuildMatch pairing relationship. Replace the undefined second Int32 as a routing key, mirror the paired target identity to AgentServer, and handle the Client's observed password placeholder narrowly.

Client artifact: `trgame_unpacked.exe`  
SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Client body semantics retained from Tasks87–96

Raw295 body after opcode:

1. Int32 field 1.
2. Int32 field 2.
3. Int32 field 3.
4. Int16 string length and string bytes.
5. Int64 PartyID.
6. Outer sequence byte.

The fields are not interchangeable:

- Field 1 comes from Client MyPartyInfo UI model `+0x1C`, populated by callback `0x141562410` from body offset `+0x88`. The current Server serializer writes literal `1` at that position. It is a party-info state value, not GuildMatchRoomID.
- Field 2 comes from caller stack slot `[rbp-0x50]`. Tasks92/93 found no reaching definition on the Raw295 path. The Client checks it against the `-1` sentinel, but that does not prove it is a valid room session.
- Field 3 is a transformed Client state discriminator (79/80/143/144), not the resolved Server RoomKindID.
- The trailing PartyID QWORD comes from Network Manager `+0x9450`, populated from MyPartyInfo. Its high DWORD is 1 and its low DWORD is the MyPartyInfo room's GuildMatchRoomID.
- The observed Raw295 string source is literal `"4321"`.

## Server pairing relationship

RoomServer `GuildMatchHandle.Handle_ChooseGuildForMatch` provides the destination relationship:

- The caller's waiting room remains RoomKind 79.
- The selected rival room is changed to RoomKind 81.
- The selected rival room stores the caller/source room's `GuildMatchRoomID` in `RivalGuildMatchRoomID`.

Therefore the target is discoverable by matching PartyID low DWORD to the target's `RivalGuildMatchRoomID` and matching the authenticated account's GuildNum to the target's `RivalGuildNum`. If the source waiting-room mirror still exists uniquely, its RoomServerID further constrains the target. If the source room has already been removed, the target must be unique across all mirrored RoomServers.

This is a guarded server-side derivation from the actual pairing relationship; it does not infer a destination from Raw295 field 3 or the uninitialized field 2.

## Code changes

### 1. Mirror paired room metadata

Updated RoomServer `RM_To_AG_CreateRoom_AddList_ACK` to include GuildMatch metadata for both RoomKind 79 and RoomKind 81:
- guild name;
- GuildMatchRoomID;
- GuildNum;
- RivalGuildMatchRoomID;
- RivalGuildNum (the source guild's ID stored on the selected target).

The existing reserved Int32 remains in place. Three new Int32 fields are appended after it.

Updated AgentServer `RoomServerHandle.CreateRoom_AddList` and its `NormalRoom` mirror model to retain GuildNum, RivalGuildMatchRoomID, and RivalGuildNum. The parser reads the new fields when present.

After a room is paired and changed to RoomKind81, RoomServer immediately sends a refreshed room-list mirror update to AgentServer.

### 2. Resolve Raw295 using PartyID

Updated `AgentServer.GameRoomHandle.Handle_EnterRoomForGuild` (further hardened by Task98):

- Keeps the Raw295 frame and password-length bounds checks.
- Names field 1 `partyInfoState`; it is no longer mislabeled as GuildMatchRoomID.
- Keeps field 2 as `legacyRoomSessionCandidate` for diagnostics only.
- Keeps field 3 diagnostic-only.
- Validates PartyID high DWORD == 1 and nonzero low DWORD.
- Uses the source RoomKind79 mirror when it is still present, matching PartyID low DWORD and the account's GuildNum.
- Resolves the target from RoomKind81 + RivalGuildMatchRoomID + RivalGuildNum. The target must match the account's GuildNum as RivalGuildNum and have a different target GuildNum.
- If exactly one source mirror exists, the target must be on the same RoomServer. The source mirror may be removed after its final member leaves. Task98 adds an account-scoped remembered source RoomServer ID before UserLeaveRoomOK clears the current-room fields; Raw295 must match that remembered ID and route only within that RoomServer. If the source mirror is missing, the remembered identity still binds the target; if the source mirror is present, it is checked for consistency.
- Routes the standard `RM_PlayerEnterRoom` to the resolved RoomKind81 target, not the untrusted field-2 lookup.
- Fails closed with the existing room-entry error if no unique target can be resolved. A missing or ambiguous source mirror removes the same-Server constraint and requires a globally unique target.

The old field-2 lookup remains in the trace so a future decrypted capture can compare it against the resolved target. It no longer selects the room.

### 3. Password placeholder

The Client sender's observed string is literal `"4321"`. GuildMatch rooms are created passwordless; after pairing, the target remains the same room and has RoomKind81. RoomServer's generic EnterRoomCheck otherwise compares the supplied string with the stored empty password and rejects a normal user.

The Agent now normalizes `"4321"` to empty only when:
- the resolved target is RoomKind81; and
- the target's stored password is empty.

All other password values and all other room kinds retain their existing behavior. A nonempty target password is not bypassed: the original value is forwarded to RoomServer so its normal password check and error response remain authoritative. The computed password-mismatch flag is diagnostic only.

## Safety properties

- No fallback to the uninitialized Raw295 field 2.
- No use of field 3 as RoomKindID.
- No global bypass of room passwords.
- No routing when target resolution is ambiguous or the PartyID does not match the account's remembered source identity.
- Target RoomServerID must match the account's remembered source RoomServerID, regardless of whether the source room mirror still exists.
- Source-room candidates, when present, are matched by the authenticated account's GuildNum to avoid selecting another guild's room with a duplicate process-local GuildMatchRoomID.

## Important remaining qualification

Static evidence proves the PartyID is MyPartyInfo room identity and proves the RoomServer's one-way pairing link from the selected RoomKind81 target back to the source room. The exact Client UI state that chooses which MyPartyInfo model is used by every Raw295 sender variant has not been fully named from RTTI/call-site analysis. This implementation intentionally accepts only the source-room-to-paired-target relationship established by the current Server pairing code; requests that do not fit it fail closed. A live decrypted Raw295 capture is still needed to confirm that the active Client path presents the source PartyID in this request.

The GuildMatchRoomID allocator is RoomServer-process-local. Task98's remembered RoomServerID prevents equal GuildMatchRoomID values on different RoomServers from selecting the wrong paired target. The lookup rejects multiple target candidates within that source RoomServer instead of taking the first match.

## Validation status

- Updated static acceptance coverage in `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` for the source/target mirror, unique target resolution, field-2 non-use, and narrow password normalization.
- GitHub Actions runs `48564736930` and `48566429744` failed before any step started: jobs reported `runner_id=0`, empty runner name, and `steps=[]`. Re-running the latter produced the same no-runner result. This is runner provisioning failure, not a source compile/test result.
- No successful C# build, acceptance-suite execution, or live Client test is claimed.
- Keep PR #1 draft and do not ask the user to test the Client until a successful build is available.

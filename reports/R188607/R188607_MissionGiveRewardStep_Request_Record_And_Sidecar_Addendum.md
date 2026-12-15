# R188607 MissionGiveRewardStep Request, Reward Record Layout, and Sidecar — Addendum

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `9adb15faf8d272716537ef377e02f330487936e0`

## 1. Request method and primary packet

The Client log string at `0x141CD1A90` is:

`CTRCollectionHelperMissionManager::RequestMissionGiveRewardStep (%d)(%d)`

It is used by the routine beginning at `0x1400F8830`. The routine:

1. Resolves the selected Helper MissionID from the mission list held at object offset `+0x238`.
2. Looks up the MissionInfo descriptor for that MissionID through the MissionInfo context accessor `0x141726D80`.
3. Reads the descriptor DWORD at `+0x0C`. Its semantic name is not established by this trace.
4. Packs two DWORDs into the first eight bytes of a local request payload:
   - DWORD 0: MissionInfo descriptor `+0x0C` (meaning unresolved).
   - DWORD 1: MissionID.
5. Obtains the current/selected StepIndex from the Helper progress manager.
6. Calls the only observed caller of packet builder `0x140701E20`, passing the eight-byte pair and StepIndex.

At `0x140701E20`, the Client writes native opcode `0x0673` (decimal 1651), followed by the eight-byte pair and the StepIndex DWORD. Thus the payload after the 16-bit opcode is 12 bytes:

| Offset after opcode | Width | Client source |
|---:|---:|---|
| 0 | 4 | MissionInfo descriptor DWORD at `+0x0C` |
| 4 | 4 | MissionID |
| 8 | 4 | selected/current StepIndex |

The Client logs MissionID and StepIndex in the `RequestMissionGiveRewardStep (%d)(%d)` call. Do not rename the first DWORD until the MissionInfo resource/descriptor field is independently mapped.

## 2. Additional conditional packet emitted by the same sender

The same sender also checks the Client configuration key `EnableMissionSystem` (string at `0x141D4F000`).

- If the setting value is the string `false`, the second send is skipped.
- Otherwise, the sender constructs and sends a second packet containing only native opcode `0x05A9` (decimal 1449), with no additional payload fields in the inspected builder.
- Both sends use the same network send path `0x1406E8F90`.
- `0x140701E20` has one observed caller: the Reward Step request routine `0x1400F8830`.

This second packet is not part of the 12-byte Reward Step payload. Its exact feature semantics remain unproven and it must not be silently merged into the Reward Step handler.

### Candidate server dispatch correlation for raw 1449

The current `R188607OpcodeTable.cs` contains the candidate mapping:

`new Entry("eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ", 1449, 1777)`

The legacy logical enum value 1777 has an existing dispatch case in `ClientConnection.cs`, which calls `Mission.Handle_GetGuildMissionList`. The Client-side `EnableMissionSystem` gate and the candidate name make a Guild Mission list refresh a plausible interpretation of the second packet.

However:

- The opcode table explicitly says name matches are evidence only.
- `ApprovedRxEntries` and `ApprovedTxEntries` are both empty.
- No live packet capture or explicit Client-side symbolic name for raw 1449 was found in this increment.
- With the current empty approved RX manifest, raw 1449 is not translated to logical 1777. The legacy enum also assigns logical 1449 to `eServer_SHOP_OPEN_SELECTIVE_PACKAGE_ACK`, so identity dispatch could route incorrectly or fall through.

Treat raw 1449 -> logical 1777 as a strong candidate, not an approved mapping. Do not change the manifest or reuse the legacy SQL procedure until this packet's direction and meaning are confirmed.

## 3. MissionRewardInfo parser: exact 20-byte record mapping

The loader at `0x141722EB0` constructs the path `script/mission/EssenMissionRewardInfo.txt` (string at `0x141F64D78`) and calls parser `0x14171F790`.

The external source file schema is:

`fdMissionNum,fdClass,fdRewardID,fdAmount,fdMissionStep`

Parser disassembly establishes the stored representation:

- Parsed `fdMissionNum` is used as the ordered-tree key in shared context `+0x40`.
- The associated vector stores 20-byte records.
- Record DWORD `+0x00` = `fdClass`.
- Record DWORD `+0x04` = `fdRewardID`.
- Record DWORD `+0x08` = `fdAmount`.
- Record DWORD `+0x0C` = zero-initialized reserved/padding DWORD.
- Record DWORD `+0x10` = `fdMissionStep`.

Evidence in parser `0x14171F790`:

- The five source values are parsed in order from the row token vector.
- The first value is retained as the MissionID tree key.
- The next three values are stored at stack offsets `+0x50`, `+0x54`, and `+0x58`.
- The fourth DWORD in the 16-byte temporary block remains zero from its initialization.
- The final source value is stored separately and written as the fifth DWORD.
- The parser copies the first 16 bytes, writes the fifth DWORD, then advances the destination vector by `0x14` bytes (`0x14172013F–0x14172014B)).

This resolves the record-column mapping left open in the previous Helper UI consumer addendum.

## 4. Client-side use of the mapped fields

The Helper progression/UI consumer at `0x1400F7630` calls `0x141727570` at `0x1400F81E4`, keyed by MissionID, and selects records where record `+0x10` equals the selected/current StepIndex.

For selected records:

- Class DWORD `+0x00 == 100`: the second DWORD (`fdRewardID`) is used in an item/configuration lookup through `0x140CC57C0`.
- Class DWORD `+0x00 == 2904`: the third DWORD (`fdAmount`) is used to format a UI string with resource key `MSG_POINT_BY_ACHIEVE` and format `%s %d`.

These are proven Client UI uses. They do not, by themselves, define the authoritative Server grant semantics for either class.

## 5. Server source and opcode gap

The Client opcode CSV contains:

- `1651,eServer_MISSION_GIVE_REWARD_STEP_REQ`
- `836,eServer_MISSION_GIVE_REWARD_STEP_ACK,b8 b4`
- `1851,eServer_MISSION_GIVE_REWARD_STEP_FAILED_ACK,b8 b2`

The current Server source does not define `eServer_MISSION_GIVE_REWARD_STEP_REQ/ACK/FAILED_ACK` in the legacy `Opcodes.cs` enum and has no corresponding `ClientConnection.cs` dispatch case. It does have the older `eServer_MISSION_GIVE_REWARD_REQ` case calling `Mission.Handle_MissionGiveReward`; that older handler is not proven equivalent to the new Reward Step request.

The current `R188607OpcodeTable` is name-intersection evidence, not an approval manifest. Both approved RX and TX lists are empty. No opcode manifest changes or Server source changes were made.

The candidate raw-1449 Guild Mission refresh handler currently routes logical 1777 to `Mission.Handle_GetGuildMissionList`, which calls `usp_guildMission_GetUserGuildMission`. This is existing legacy Server SQL. It is not evidence of the new Client's SQL contract and must not be copied or altered based on this trace.

## 6. ACK boundary remains separate

The success callback at `0x1415EC0D0` uses log string `CTRCollectionHelperMissionManager::onRecvMissionGiveRewardStepOK (%d)(%d)`, clears the Helper in-flight flag, processes a vector of 20-byte records, refreshes Helper state, and forwards the records to a separate consumer path.

Do not equate these success-ACK records with the configuration records above merely because both have a 20-byte stride. Their source and field semantics must be traced independently.

## 7. Remaining work and verification status

Next:

1. Trace the writer/owner of shared validator context tree `+0x00`; it remains unidentified.
2. Confirm raw 1449's direction and dispatch identity. The Guild Mission request mapping is a candidate only; capture/Client dispatch evidence is still required before approving RX translation.
3. Trace the success/failure ACK record fields and the 20-byte ACK consumer independently from the MissionRewardInfo configuration records.
4. Map MissionInfo descriptor `+0x0C` from the correct R188607 resource/parser before assigning a semantic name to the first request DWORD.
5. Only after the grant path and transaction are proven, design the new Server handler. Do not assume the old SQL procedure is the new Client contract.

Verification boundary:

- Static disassembly: completed for the SHA-verified Client.
- External resource schema/data cross-check: completed.
- Server source validation: dispatch gap confirmed; no implementation change.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- SQL schema/stored procedure for the new Client: unknown.
- No production Server code, opcode manifest, SQL, or config was changed.


## 2026-12-15 correction — raw1449 and Reward Step ACK record

Raw1449 is now identified by Client CSV and sender disassembly as `eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ`, sent as a no-body Guild Mission refresh sidecar. Existing Server logical1777 dispatches to `Mission.Handle_GetGuildMissionList`; response logical158 is serialized by `GetGuildMissionList_ACK`. See:

`reports/R188607/R188607_GuildMission_Refresh_Sidecar_Raw1449.md`

The Reward Step success ACK consumer at `0x141666610` reads the first three DWORDs of each 20-byte record and ignores the final two. The existing Server `MissionGiveReward_ACK` serializer emits five Int32s per row (type, id, count, int.MaxValue, 0), providing a matching row-width/first-three-field reference only. The new ACK header and grant transaction remain separate and unproven. See:

`reports/R188607/R188607_RewardStep_ACK_20Byte_Record_And_HelperReward_Crosscheck.md`


## 2026-12-15 revalidation — exact dual-send sequence and callback argument separation

- Re-disassembly confirms caller `0x1400F8830` calls sender `0x140701E20` at `0x1400F8BF4`. Sender writes raw1651 (`0x0673`) first, followed by 12 payload bytes: MissionInfo descriptor payload DWORD +0x0C, MissionID, and selected StepIndex. The first DWORD remains semantically unresolved.
- The same sender then conditionally writes raw1449 (`0x05A9`) with no body when the `EnableMissionSystem` setting is not the string `false`. It uses the same `0x1406E8F90` network send helper. Thus sender `0x140701E20` emits both the Reward Step request and a separate conditional Guild Mission refresh sidecar; the latter is not part of the 12-byte request body.
- Success callback `0x1415EC0D0` reads header DWORD +4 only for logging, while reward records are passed separately as a 20-byte-stride vector. Neither header DWORD receives a semantic name.
- Failure callback `0x1415EC170` reads/logs header DWORD +4, but the error value passed to `0x141727200` is separately dereferenced from the callback's `r8` argument. The UI path uses that separate DWORD as its error selector. Do not conflate it with either header DWORD.
- Helper user-list success wrapper `0x1415ECB20` forwards a parsed tree/map-like object to `0x1400F3600`, which copies it into manager state via `0x1400E8BC0`. This confirms only the post-parser object shape; raw312 wire map encoding remains unresolved.
- Detailed revalidation: `reports/R188607/R188607_RewardStep_Request_Send_And_Callback_Argument_Revalidation.md`.


## 2026-12-15 Server legacy claim path comparison — not equivalent to Reward Step

The existing Server handler `Mission.Handle_MissionGiveReward` was re-read at current branch HEAD. It consumes only two DWORDs:

1. `missionKind`
2. `missionNum`

It hardcodes `challengeState = 5`, calls `mission_GiveRewardEx(userNum, missionKind, missionNum, lucky, challengeState)`, updates mission-level `challengeState`, marks TR/EXP for DB refresh, and sends legacy `MissionGiveReward_ACK`.

The legacy helper calls stored procedure `usp_mission_GiveRewardEx` with parameters `userNum`, `missionKind`, `missionNum`, `pLucky`, `challengeState`, and `strengthenItemNum=-1`. It reads a first result set of MissionNum values and a second result set of `rewardType`, `rewardID`, `amount`, and `playTime` into `ExchangeItemInfo`. The legacy ACK writes:

- missionList count;
- each `kind, missionNum` pair;
- reward count;
- each reward as five DWORDs: `type, id, count, int.MaxValue, 0`.

This is not the new Reward Step contract. The new Client request is 12 bytes after opcode: pointer-derived unresolved DWORD, MissionID, StepIndex. It has no established equivalence to the legacy two-DWORD request, and `usp_mission_GiveRewardEx` has no StepIndex parameter. The new raw836 ACK uses fixed 8-byte header + count + 20-byte rows, while the legacy ACK begins with a variable mission list. The shared 20-byte reward-row width is a serialization reference only; it does not prove the legacy procedure grants per-step rewards.

The current in-memory `MissionInfo` model stores MissionNum, MissionKind, mission-level `challengeState`, expiry, collectionType, and condition points. It has no per-step claimed-state field. No StepInfo/step-claim loader or player-facing step-claim persistence path was found in the Server source.

**Conclusion:** do not route raw1651 to the legacy `Mission.Handle_MissionGiveReward` handler and do not call `usp_mission_GiveRewardEx` as a substitute. The missing step-indexed claim state and point/item atomicity contract remain blockers.

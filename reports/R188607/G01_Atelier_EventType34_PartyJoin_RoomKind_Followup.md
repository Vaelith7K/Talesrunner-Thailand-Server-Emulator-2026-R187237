# G01 — Atelier EventType34 PartyJoin and RoomKind follow-up (2026-12-30)

## Scope and rule

This records the user's SQL output following the EventType34 PartyJoin seed-contract investigation. R188607 Client behavior is the contract. EventType34 Atelier points are **personal**, not team-aggregated. Legacy EventType32/PartyType140 is a comparison only, not an implementation template to copy blindly.

## User-provided SQL evidence

1. Legacy event definitions include EventType32 / PartyType140. Existing event rows cover older EventTypes (including 19–32, with gaps); no EventType34 definition was returned.
2. GameData party rows include PartyType140 for EventType32. No EventType34 candidate was returned.
3. EssenCompetitionEventSubParty contains PartyType140 -> SubPartyTypes141 (Team A) and 142 (Team B).
4. GameDataCompetitionEventSubParty maps 141 and 142 with different legacy mapping values.
5. The queried membership result was empty for the user owning ItemNum132400.
6. No additional relevant result was supplied for this numbered query.
7. The returned legacy point/reward rows are for EventTypes 7, 19, 20, 21 and 22; they do not establish EventType34 Atelier reward thresholds or reward items. The many rows for 19–22 are legacy point-level definitions and must not be transplanted to EventType34.
8. No relevant result was returned.
9. `usp_getRoomKindID` selects `fdRoomKindID AS RoomKindID`, `fdGameMode AS GameMode`, `fdChannel AS Channel`, and `fdPlayMode AS PlayMode` from `essenroomkindid`.
10. `essencompetitionevent_playercount` has columns `fdRoomKindID` (PK), `fdMin`, `fdMax`, and `fdUse`. The returned index confirms a primary key on `fdRoomKindID`.

## Interpretation

- EventType32/PartyType140 is a useful legacy example of a **single main-party candidate**. It has two SubParty rows, 141 and 142, but this only proves the old event's faction/room subparty structure.
- Do not infer that Atelier EventType34 needs two score teams. The user's requirement remains personal score; no team aggregate or Team A/B point persistence is to be added.
- The GameData PartyJoin selection row and Essen event-definition row are separate inputs. Any compatibility path must satisfy both the selector and the AfterProcess membership resolver, or deliberately implement an R188607-only single-party adapter.
- Legacy reward rows for EventTypes 7 and 19–22 do not prove what the Atelier Type47 UI expects. No EventType34 reward seed is authorized by these results.
- The procedure body establishes the four RoomKind output fields, but the user has not yet supplied actual `essenroomkindid` values or player-count rows for Atelier RoomKinds 392–402. Thus Channel/PlayMode and enabled min/max capacity remain unproven.

## New read-only diagnostic committed

`database/diagnostics/G01_Atelier_RoomKind_PlayerCount_PartyJoin_ReadOnly.sql`

It requests:
- full column/index metadata for room-kind, player-count, event and membership tables;
- actual `essenroomkindid` rows and `essencompetitionevent_playercount` rows for RoomKinds 392–402;
- complete EventType32/PartyType140 and subparty comparison rows;
- deployed `SHOW CREATE PROCEDURE` for `usp_competitionEvent_partyJoin` and `usp_competitionEvent_partyJoin_AfterProcess`;
- current active event settings.

The script is strictly read-only: no DDL, DML, procedure calls or configuration changes.

## Proof boundary

Confirmed:
- EventType34 has no legacy DB definition in the queried rows.
- EventType32/PartyType140 is an existing legacy comparison with SubParty 141/142.
- EventType34 personal-score semantics are not to be replaced with team scoring.
- RoomKind channel/game-mode/play-mode are sourced from `usp_getRoomKindID` as defined above.
- Player count is keyed by RoomKindID and controlled by min/max/use columns.

Not confirmed:
- actual RoomKind 392–402 Channel/GameMode/PlayMode values;
- enabled player-count values for 392–402;
- exact deployed PartyJoin/AfterProcess selection and insertion behavior from the live procedure bodies;
- raw220 Client payload fields and whether the current legacy procedure can serve Atelier's one-party membership;
- any EventType34 reward thresholds or reward items.

## Next action

Execute the new read-only diagnostic and return the result sets, especially RoomKind 392–402, PlayerCount 392–402, and both SHOW CREATE procedure bodies. Then trace raw220 request fields against those procedure parameters and decide the smallest R188607-only single-party membership path. Do not seed PartyType148/149, SubParty, rewards or room caps from guesses. Keep raw1150 capture-only until membership and the atomic personal-score/item-debit transaction are proven.


## Second SQL return — schema/indexes, missing Atelier rows, and live procedures (2026-12-30)

### Confirmed schema and keys

- `EssenCompetitionEventInfo`: columns include EventType, PartyType, RewardGroupID, point/member-count settings, group/reset/daily-limit/bonus/reward flags. Its only returned PK is `fdPartyType`.
- `GameDataCompetitionEventInfo`: PK is composite `(fdEventType, fdPartyType)`.
- `UserCompetitionEventPartyInfo`: PK is composite `(fdUserNum, fdPartyType)`; it stores personal `fdPoint`, `fdAccPoint`, join time, received reward level, optional SubPartyType and SeasonPass reward level. It has no EventType column.
- `essenroomkindid`: PK `fdRoomKindID`, with GameMode, Channel and nullable PlayMode.
- `essencompetitionevent_playercount`: PK `fdRoomKindID`, with Min/Max/Use.
- Returned result sets for the requested RoomKind392–402 and player-count rows were empty. Therefore there is currently no DB evidence to assign those room kinds a Channel/PlayMode or player cap. Do not invent rows.

### Exact legacy PartyJoin behavior and its EventType34 failure mode

The active settings are `competitionEventOn=true` and `useCompetitionEvent=34`.

`usp_competitionEvent_partyJoin(userNum,eventType)`:
1. Rejects a user already present in `UserCompetitionEventPartyInfo` for a PartyType appearing in `EssenCompetitionEventInfo` for the requested EventType (except PartyType7).
2. Selects one PartyType from `GameDataCompetitionEventInfo` for the EventType, lowest `fdMemberCount`.
3. Selects a SubPartyType from the global GameData/Essen subparty intersection for that chosen PartyType, lowest member count.
4. Calls AfterProcess and returns PartyType/SubPartyType.

`usp_competitionEvent_partyJoin_AfterProcess(userNum,joinPartyType,subPartyType,diffPercent)`:
- Resolves EventType from global setting `useCompetitionEvent`, not from a passed EventType.
- Reads reward group and member-count EXP limit from EssenCompetitionEventInfo matching active EventType and PartyType.
- Updates GameData member counts if EXP gate allows.
- Inserts or refreshes UserCompetitionEventPartyInfo; insertion writes all eight positional columns.
- Executes optional party/subparty/join-ratio rewards.

**Critical:** with active EventType34 but no Essen/GameData EventType34 Party rows, the first selector cannot produce a valid joinPartyType. The second selector cannot produce a valid Atelier SubParty either. AfterProcess cannot resolve the EventType34 reward/EXP configuration, and the positional membership insert cannot safely be reached with a NULL PartyType. Thus the current generic procedure is not a working EventType34 join path in the current DB state.

### Design consequence for personal Atelier points

The UserCompetitionEventPartyInfo schema already supports personal score per user/PartyType via fdPoint/fdAccPoint, but it is keyed by PartyType, not EventType. Existing AddPoint logic (documented in prior G01 evidence) uses this membership row and is deliberately personal for EventType34. The minimum viable path must therefore establish a valid membership row for the one PartyType used by the ItemPoint/Atelier path, without adding team/subparty semantics. PartyType148 is a candidate indicated by the resource evidence, but the SQL supplied here does not yet prove that it is the complete or exclusive membership contract. Do not add PartyType149 or Team A/B.

### What remains missing

- RoomKind392–402 and PlayerCount392–402 returned no rows.
- User reports result sets 3 and 4 as not found; no definitions/data were returned for them.
- No Client raw220 payload evidence was included in this SQL return.
- No Atelier EventType34 Essen/GameData PartyType definition or reward group exists in the supplied results.
- The exact Atelier room registration / RoomKind seeding source remains unproven.

### Next investigation

1. Inspect R188607 Client raw220 PartyJoin callsite and raw207 RandomJoin/Type47 flow separately; do not conflate PartyJoin with room entry.
2. Trace Atelier room kinds392–402 from R188607 client resources and server RoomKind loading to determine whether those IDs must exist in DB or are not used by this particular event flow.
3. Check exact raw220 handler behavior and any existing R188607-specific adapter before deciding whether to use a minimal direct single-Party membership insert or seed the generic procedure's minimum configuration.
4. Keep raw1150 capture-only until the membership row is established and the atomic personal score + item debit transaction is implemented and validated.
5. No DB writes, handler changes, reward seeds, PartyType149, SubParty seeds or RoomKind/player-cap rows are authorized by this evidence.


## Third follow-up — R188607 Atelier RoomKind resource crosswalk and Server loader trace (2026-12-30)

### Client resource evidence

Research repo `main` at `b3d8e191e06aadc5932c1b74cd3066180571bceb` was inspected. The dedicated parameter record is `G01_Atelier_RoomKind_Resource_Parameters_2026-12-30.md`; it preserves exact resource blobs and all ten button tuples.

- `script/eventchannel/winter2025/atelier_roominfo.txt` (blob `e4de55a02815115cf80631a8c03d3fd855dd3290`) maps Join_1..Join_10 to RoomKind 392,393,394,395,396,397,398,399,400,402, with Maps 5314,5315,80301,80302,5316,5317,5314,5314,5314,5318 respectively. Every row has fdType=0, fdSubFrameNum=1, fdQuickJoinItemMode=0 (meaning undocumented here), fdItemMode=3 (comment says NotCheck), fdRoomMode equal to the RoomKind, fdTeamMode=0 (comment says Single), and fdStepping=1.
- `script/eventchannel/eventchannelgameroomui.data` (blob `59292289933525e04f2045dc4351014e89d68094`) entry 8 sets the Atelier GUI, TeamIndex1=148, and `SingleTeamCountRoomKind=392,393,394,395,396,397,398,399,400`. This discrepancy matters: RoomKind402 is a Join_10 room but is not in the listed SingleTeamCountRoomKind subset. RoomKind401 is not in this Atelier room list. Do not conflate room-entry availability and the count-widget list.
- `script/eventchannel/winter2025/atelier_roomentryinfo.txt` (blob `d39c934612dd45ac2c8918f40706b5a4f50ffdfa`) has only `Join_2,1,0,0`; its header comment describes Client-side running-distance condition type 1, condition mode 0 (threshold-or-higher) and value 0. The same comment says this check is Client-only and should be cross-checked with the Server. Do not assume a server validation rule from it.
- The binary GUI resource `gui3/2025_atelier/lobby/2025_atelier_teamjoinbase.gui` (blob `491789b8ebf60f50457639aa53eb5fa67c0d9d5c`) contains a named ImageButton `JoinTeam`. It does not expose a proven raw220 callback by string extraction alone.

### Server dependency trace

- `RoomHolder.LoadRoomKindInfo()` reads `RoomKindInfos` through `usp_getRoomKindID`, with RoomKindID, GameMode, Channel and PlayMode; it separately fills `RoomKindPlayerNum` from enabled `EssenCompetitionEvent_PlayerCount` rows (fdRoomKindID, fdMin, fdMax). Source: `AgentServer/AgentServer.Holders/RoomHolder.cs`, blob `e4bfd19c6875dfbee096a67801cfe3415982de3d`.
- `Handle_RandomEnterRoom` first searches existing rooms by RoomKindID. RoomKindInfo is then used for channel-specific balancing and to apply the MapNum filter. If no RoomKindInfo row is loaded, this existing-room search does not get the configured MapNum filter. If no matching room exists, `TryCreateRoomForQuickJoin` requires RoomKindInfo; its event auto-create gate is Channel==61 OR (RoomKindID>=310 AND an enabled PlayerCount entry exists). Map fallback is 1 except RoomKind381=5308; otherwise it reads `EssenMapNumByRoomKind`. Source: `AgentServer/AgentServer.Packet/GameRoomHandle.cs`, blob `8009e17cf46a08e5e6747ef91cdc8a4a34085035`.
- Consequently, the user-supplied empty `essenroomkindid` and PlayerCount result sets for 392–402 prove a current DB integration gap: the Server cannot load those RoomKind metadata rows; the empty-room creation path cannot pass its initial RoomKindInfo lookup. The absence of PlayerCount also blocks the >=310 branch unless the missing RoomKind row's Channel is 61. The exact GameMode/Channel/PlayMode/Min/Max/Use values remain unknown. Do not guess or copy Channel/capacity from EventType32, Summer2025, or other older modes.
- The PlayerCount ACK serializes only enabled entries from this DB-backed dictionary, so missing enabled 392–400 rows also means those kinds are omitted from that ACK. RoomKind402's omission from the Client SingleTeamCountRoomKind list is a separate issue and does not license omitting its Join_10 RoomKind definition.

### Protocol separation rechecked

`ClientConnection.cs` (blob `c8eeb900b4e4a663d8b8d68f35564376fa188f60`) dispatches logical QUICK_JOIN to `GameRoomHandle.Handle_RandomEnterRoom` and logical COMPETITION_EVENT_PARTY_JOIN_REQ to `CompetitionEventHandle.Handle_PartyJoin`. The R188607 opcode table (blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`) maps wire raw207→logical63 QuickJoin and raw220→logical1706 Competition PartyJoin. The Type47 RandomJoin path is therefore not the registration request. SelectJoin still has no proven Client wire builder/body; the Server's existing raw220 handler does not parse PacketReader and calls the generic stored procedure with active EventType34.

### Diagnostic added / current proof boundary

Added `database/diagnostics/G01_Atelier_RoomKind_Data_Contract_ReadOnly.sql`, strictly metadata and SELECT operations. It inspects RoomKind and PlayerCount IDs 381–402 (381–391 are comparison-only), conditionally queries `EssenMapNumByRoomKind` if that table exists, and captures the deployed `usp_getRoomKindID` definition. No DDL, DML, procedure execution or settings change occurs.

Confirmed: the Client resource crosswalk; the RoomKind402/count-list discrepancy; DB-backed Server loading; raw207/raw220 dispatch separation; exact Server QuickJoin filter/auto-create conditions. Unconfirmed: actual DB metadata/cap/map rows; intended Channel for Atelier; Join_10 count semantics; raw220 Client payload/action; successful live room entry or auto-create.

No production C#, DB rows, stored procedures, PartyType/SubParty/reward seeds or capacity values changed. No build or live Client test was run. Next: execute the new read-only diagnostic, then resume only the SelectJoin callback until its actual outgoing wire builder is identified. Keep Atelier point accounting personal and do not add team balancing as a score model.


## Fourth follow-up — SelectModeDlg binary resource cross-check (2026-12-30)

The binary resource `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` (Research main blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`) is a `TRGUIDescFile` titled `2025_Atelier_SelectModeDlg`. Its printable control names include all ten ImageButtons `Join_1` through `Join_10`, matching the ten-row `atelier_roominfo.txt` crosswalk; it also has `DisJoin_*`, `InfoBtn*`, global `JoinBtn` and `RandomInfoBtn` controls. This independently confirms Join_10 is present in the Atelier map-selection dialog even though RoomKind402 is omitted from GameRoomUI's SingleTeamCountRoomKind list.

**Limit:** the extracted strings do not reveal the controls' callback binding or packet serializer. The global JoinBtn is not proven to be Type47 `SelectJoin`, and this GUI does not establish raw207/raw220 body fields. The parameter report has the exact list and blob provenance. No Client binary disassembly or callback change was made in this step.


## Fifth follow-up — hash-verified Client Join action and packet contract (2026-12-30)

The new focused report `G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md` records exact R188607 executable hash, action dispatch addresses and raw207 builder field order.

Key correction: the previous attribution of `SelectJoin` to `0x140D51AA2` was incorrect. That address loads `RandomJoin_{}`. The hash-verified executable's bounded printable ASCII/UTF-16 string scan found no literal `SelectJoin`. Do not keep describing that address as SelectJoin.

The numbered `Join_` branch at `0x140D4F76F` is the path that resolves the selected Atelier row and calls raw207 builder `0x140739F50`. Client packet fields after the opcode are RoomKindID (LE32), three bytes (constant 2, row+0x3C, derived code from row+0x30), MapNum (LE32), and a final LE32 helper result from `0x140D530A0` whose semantics are unresolved. Server `Handle_RandomEnterRoom` reads RoomKindID, skips three bytes, reads MapNum and then reads the final DWORD, so its parser positions match.

`RandomJoin_` is a second direct raw207 route. `TeamJoin_` and `GroupJoin_` are callback/state branches; no direct raw207 builder call was observed inside either branch. A generic Client opcode mapper returns 220 for one internal kind value, but its callers have not been linked to the Atelier PartyJoin action. The raw220 Client sender and body remain unknown. Uploaded protocol dumps have login/prelogin coverage only; the loopback capture has no usable application payload.

No production changes, DB seeds, build or live Client test were made.


## Correction — internal 0xDC mapping is not raw220 (2026-12-30)

Additional callsite tracing shows `0x1405CE050` is a kind-to-code lookup, not the top-level raw opcode emitter. Its two callers pass the returned 0xDC value as a field/code to packet builders whose outer opcode words are 0x0409, 0x0536, 0x00E7 and 0x01AB. Do not treat kind 12→0xDC as discovery of the Competition PartyJoin raw220 sender. The actual raw220 request callsite/body remains open. See `G01_Atelier_Client_Join_Action_QuickJoin207_Trace_2026-12-30.md` §6.


## Sixth follow-up — top-level raw220 serializer/caller classification (2026-12-30)

New focused report: `G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md`.

The hash-verified Client has a true top-level raw220 sender at `0x14070D860`. It initializes opcode 0xDC and writes a single 16-bit value in the body. This closes the general raw220 body-width question, but it does not close the Atelier-specific action owner.

Notable callers:
- `0x1401F28E0` uses a PartyType range gate and sends selected record WORD+1, but its class/resource is EventChannelRenewalUI and the checked-in active configuration selects 2023 Dimension TryOut. Do not reuse this as Atelier proof.
- `0x1412E15E0` recognizes GUI action `JoinBtn`, checks the current PartyType, and on one branch sends object WORD at +0x28. The 2025 Atelier GUI descriptor exposes `JoinTeam`, not `JoinBtn`; current evidence does not bind them.
- `0x140171260` and `0x140D49170` send WORD0 once behind object state flags. `0x14106B560` action-dispatch family sends [r14+0x18] on one branch; class/resource attribution is not enough to call it Atelier.
- A prior possible lead `0x1405CE050` is definitively not a raw220 outer sender; it yields an internal field value used by outer opcodes 0x0409/0x0536/0x00E7/0x01AB.

Correction to frontier wording: the general raw220 sender/body is now known. The remaining blocker is tracing which 2025 Atelier callback invokes it and what the WORD means. Current Server's raw220 handler has not been proven to parse/validate this WORD, so no Server code change is yet safe.


## Seventh follow-up — raw220 request body versus Server Reader/ACK (2026-12-30)

The R188607 RX/TX map closes the opcode routing pair: raw220 → logical1706 PartyJoin request; logical401 PartyJoin ACK → raw1661. Current Server ClientConnection dispatches logical1706 to CompetitionEventHandle.Handle_PartyJoin. The handler accepts PacketReader reader but currently reads no fields from it, while the Client top-level sender 0x14070D860 serializes one WORD. This is an established request-body/handler gap, but the meaning of the WORD and whether the Atelier callback calls this sender are still unproven.

The current PartyJoin ACK serializer (logical401 → wire1661) writes result:int32, and on success PartyType:int16, SubPartyType:int16, rewardCount:int32 and reward tuples (five int32 fields each: type, id, count, int.MaxValue, 0). The active handler then sends a separate PartyUserInfo ACK and room/schedule packets. Detailed exact mapping files, blobs and current handler SHA are in G01_Atelier_Raw220_PartyJoin_Sender_Caller_Classification_2026-12-30.md §8.

Do not change the Server to read or use the WORD until Atelier caller ownership/meaning is proven. No production source or DB modification, build or live test in this increment.


## Eighth follow-up — safe request-body observation added (2026-12-30)

Committed e70059f38a3273624931dd922da4494a5ffdd649 changes only AgentServer/AgentServer.Packet/CompetitionEventHandle.cs. Within Handle_PartyJoin, R188607 now logs PacketReader offset, remaining bytes, up to 16 body bytes as hex, and the first little-endian WORD when available. The diagnostic reads Buffer directly and does not advance PacketReader, consume fields, alter the PartyJoin procedure arguments or mutate state. Other profiles do not enter the block. The WORD remains an opaque value.

No build/test claim: the commit has no GitHub status checks or push workflow run; no dotnet SDK was available in the local environment and github.com could not be resolved for a clone. Static source inspection only. Await next R188607 client capture to establish whether the offset starts at body and what value arrives. Keep production semantics unchanged until the Atelier callback is linked.


## Ninth follow-up — exact Atelier raw220 trigger resolved (2026-12-30)

The dedicated report G01_Atelier_TeamJoinStart_Close_Raw220_Trigger_2026-12-30.md resolves the exact trigger. Scenario class CCTREventChannelScenarioWinter2025::_endText creates a one-shot lambda (0x140171260) and stores it in the TeamJoinStart controller's callable wrapper at +0x58 (erased target pointer +0x90). The controller GUI handler 0x14030E5D0 matches the Close control, invokes the callable via target vtable+0x10, then calls cleanup. The lambda emits raw220 with WORD 0 through 0x14070D860. Prev/Next only paginate.

Correction: the earlier statement that +0x90 was a different Close callback was wrong. +0x90 is the type-erased lambda target for the callable wrapper at +0x58; Close is precisely what invokes the _endText lambda. Thus Atelier's TeamJoinStart Close control is now a proven Atelier raw220 sender path. WORD 0 semantics remain unknown; do not treat it as PartyType148, Angel128 or Devil127. The separate TypeSelectDlg/TeamSelectDlg path must still be traced.

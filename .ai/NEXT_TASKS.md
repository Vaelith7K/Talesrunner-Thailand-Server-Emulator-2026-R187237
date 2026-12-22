# ACTIVE NEXT TASKS — R188607

Last consolidated: 2026-12-22
Canonical scope authority: `.ai/WORK_REGISTRY.md`
Historical detailed queue preserved verbatim: `.ai/archive/NEXT_TASKS_pre_registry_20261222.md`

## Active execution: G01 — Lobby Event ONLY

Do not start Type155, Type49, MyRoom, PC Room, Emblem, or unrelated system implementation while G01 is active. Their findings remain preserved and are registered under their owning group in `.ai/WORK_REGISTRY.md`.

### G01 task sequence

1. **G01-001 — Event Channel entry and gate**
   - **Server source-order milestone:** LoginProcess loads persisted party state before LOGIN_OK and calls SendAlreadyJoinedAtLogin after it. CompetitionEvent_PartyUserInfo serializes status, PartyType:Int16, then SubPartyType:Int16; the R188607 Client parser writes PartyType into CNetClientManager+0x9788. The profile-scoped diagnostic records the exact queued value from UserCompetitionEventPartyInfo.
   - Added tools/tests/r188607_type47_gate_source_order_acceptance.js to the manual workflow. It guards source ordering, persisted PartyType provenance, serializer field order, no forced LOGIN_OK 148/149, and the documented Client gate. Static source assertions were checked against current GitHub readback; the GitHub Actions workflow remains manual and was not dispatched.
   - Parameter source record: reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md.
   - DB evidence boundary: the supplied main tr_game_db dump is an LFS pointer only; its SQL payload is not available in the repository. The log DB dump does not include the party tables. See reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md §7.
   - **Still open:** capture the diagnostic for an actual R188607 login, establish whether persisted fdPartyType is 148 or 149 at EventChannelBtn click time, and verify the PartyUserInfo packet is received before the click. Do not patch LOGIN_OK or mutate party state to force the gate.


   - Prove the Lobby GUI callback for `EventChannelBtn` and keep it separate from `GoToPark_169`.
   - Resolve the final writer/value for Client manager +0x9788 (accepted values 148/149). Server source tracing found that login-time PartyUserInfo can overwrite the initial LOGIN_OK value using persisted UserCompetitionEventPartyInfo.fdPartyType; an R188607-only diagnostic now records the exact PartyType queued. Verify runtime value/order before changing either packet.
   - Do not reapply the withdrawn incorrect reserve-field patch or fabricate TeamIndex.

2. **G01-002 — Type47 activation / Event page bootstrap**
   - Preserve the traced Type47 path and activation requests: raw2169 ItemCollection inner2/theme23/flag0; raw2170 TR Auction command4.
   - **Separate the two Type47 PointGathering configs:** parent Type47 controller loads `EventChannelPPVer2Data.data` through `0x1402289A0` (PGNum87/PuzzleKind37); child Mission page loads `EventChannelDailyMission.data` through `0x140213AD0` (PGNum82/MissionType67/PuzzleKind33). The Mission page constructor callsite is `0x14020FE8B`; do not substitute parent PGNum87 for child Mission PGNum82.
   - The Mission page initializer sends raw2184 command0/arg0=0. That wire argument does not itself identify PGNum; server-side context resolution remains unproven. See `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`.
   - **2026-12-22 opcode/resource crosswalk:** the seven intercepted raw requests (726/799/1070/1227/1579/1797/1811) are named `eServer_EVENT_CHANNEL_*` in the R188607 manifest, logical 3000–3006, with paired ACKs 2036/1007/450/1237/927/748/1277. Raw 1811 is correctly intercepted before shared dispatch; raw 1463 separately maps Channel Info to logical 1811. The `eventchannelrenewal*.data` files select only the older `2023_DimensionTryOut` family, while the verified Atelier room/UI assets are under `winter2025` and `gui3/2025_atelier`; do not conflate the two. See Foundation Audit §2026-12-22 opcode crosswalk.
   - **2026-12-22 GUI binary re-audit:** Research `gui/lobby/lobby.gui` (blob `e953f3c82345410055149b2c73b13e2387805e8d`, Research main `9be91d63932e102f3f6e887f44d81dd665279d94`) was decoded and scanned. `EventChannelBtn` occurs as ImageButton controls with visual-state properties; `NewImg2025_Atelier` is an Image control. No readable click/command/script/callback property token was found. This does not prove the control is inert; the native callback edge remains unverified. See Foundation Audit §2026-12-22.
   - Establish which responses/data populate the page and what currently prevents the Event page from displaying correctly.
   - Keep already-handled ItemCollection theme reads on the existing path.

3. **G01-003 — PointGathering and TR Auction**
   - **Client parser milestone:** R188607 raw2184 command-0 Mission/Lottery request and command-1 response parser are now traced from the uploaded executable. Command-1's variable record layout and nested Client lookup-key list are documented in `reports/R188607/R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md`. The Server capture adapter logs the proven `0 → 1` response selector but remains fail-closed.
   - **Config lineage milestone:** Type47's parent PPVer2 loader independently selects PGNum87, while the child Mission page loader selects PGNum82 (MissionType67/PuzzleKind33). PGNum82 Client step rewards map thresholds 10–130 to groups11948–11960. These Client config values do not prove Server progress/claim rows; don't infer PGNum from command0 arg0=0 or hardcode either board in the raw adapter. See `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`.
   - **Existing Server data candidate only:** `CompetitionEventHandle.Handle_PointGatheringMyInfo` reads `UserPointGathering(fdPoint, fdAccPoint)` and emits the separate compact `PointGathering_MyInfoAck`. This cannot be substituted for raw2184 command1's status/header/count/variable-row/nested-key response. The source tree has no demonstrated raw2184 data/claim schema; no live DB schema was inspected.
   - **Mission RewardBtn request milestone:** the linked Atelier Reward dialog's `RewardBtn` emits raw2184 command5 with arg0=Mission page PGNum (from the Mission loader's object field) and arg1=integer property `rewardPoint`. The capture handler now logs both args. Incoming selector5 is structurally status/key/value but has not been proven as this action's ACK; keep expectedResponseCommand=-1. The property semantics, runtime values, reward catalogue and claim transaction remain open. See `R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md` §11.
   - **Mission row claim request milestone:** row `GetBtn` and `AllGetBtn` use outer raw370, body `[Int32 9, Int32 rowKey]`. AllGetBtn iterates ten rows and sends individual claims only when Client keyed state is 2. Downstream Client success/failure consumers are now located at `0x141726890` / `0x1417269F0`, with wrappers `0x1415EB790` / `0x1415EBFF0`; these are not yet tied to raw629/raw66 receive parsers. Candidate raw370→logical733 is present in the table but not explicitly approved; raw629 success ACK and raw66 failure ACK parser/body remain unverified. Existing logical733 Server reward handler may lack kind9 `MissionInfo` hydration because ordinary user-mission load excludes kind9; the Type47 page's preceding add/load path is not proven. No production mapping or handler changed. See `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md`.
   - **Still open:** semantic names for command-1 fields and nested keys, authoritative R188607 progress catalogue/data source, per-user persistence, reward semantics, and transaction rules. Other outgoing commands 2/5/7/9 have known request shapes, but their response pairings are not assumed. Keep raw2184 separate from legacy `CompetitionEventHandle.Handle_PointGatheringMyInfo` and its `PointGathering_MyInfoAck` contract.
   - Client resource and configurable-value inventory: `reports/R188607/R188607_PointGathering_Client_Resource_Crosscheck.md` and `reports/R188607/R188607_PointGathering_Configurable_Parameters.md`.
   - **Client ACK parser milestone:** TR Auction request 4→ACK5 has the conditional optional Int64 plus `state:Int32` / `time:Int64`; request 6→ACK7 has `count` plus 25-byte records (`type:Int32, take:Byte, bid/item/bidCost/minCost/maxCost:Int32`). Callback/vtable bindings are traced to `OnRecvGetAuctionInfo` and `OnRecvGetAttendanceResult`. ACK9/11/13/15 are status-only. See `R188607_EventChannelRenewal_Bootstrap_Trace.md` §29.
   - **Join argument milestone:** request cmd12's second Int32 is parsed from the Atelier `BiddingPrice` Edit control; GUI `MaxNumChars=20`; first Int32 remains opaque and the local `+0xE4` comparison value is only an upper-bound candidate. See §30 and `R188607_PointGathering_Configurable_Parameters.md`.
   - **Still open:** authoritative Auction state/time schedule, status enum values, attendance source, bid/item/cost semantics, transaction/settlement rules and authoritative R188607 DB structures. Parser field widths and Client input checks do not prove valid Server data.
   - Preserve capture-only guards until the data source, business rules and transaction behavior are proven. Keep raw2170 separate from raw2162→logical2170 Thank Offering; future ACKs must use the raw-send transport seam.

4. **G01-004 — My Atelier individual reward**
   - **Client parser milestone:** inner7 `EVENT_REWARD_ACK` is status Int32, then on success a count Int32 followed by `count` pairs of Int32 values (8 bytes per pair). A one-pair result calls vtable slot `+0x3310`; zero/multiple-pair results call `+0x3318`. The callback pair values are forwarded into Client keyed state, but their business meanings are not proven. See `R188607_Lobby_Event_Control_Separation_Type47.md` §My Atelier EVENT_REWARD_ACK inner7.
   - **Request contract already traced:** inner6 sends selected-row DWORD from row `+0x80`, second Int32 zero, and flag 1. Selected-row DWORD semantic remains unresolved. Server acceptance test now asserts the argument offsets and trailing sequence-byte frame accounting.
   - **Still open:** CollectionType187 reward data source, selected-row argument meaning, atomic claim rules, authoritative reward rows, duplicate protection and status/error semantics.
   - Keep current R188607 inner6 capture-only guard fail-closed until evidence supports implementation.

5. **G01-005 — Remaining Lobby Event controls and mission status**
   - **Season Pass GetBtn protocol milestone:** Client `GetBtn` sends raw outer 1000 with `PassKind:Int32`, constant byte 3, `GroupIndex:Byte`, trailing byte 0. Client expects raw1743 Reward ACK: status, count, 20-byte rows, then one metadata block (two Int32, two bool bytes, two Int64, subCount and 3-byte subrecords). R188607 raw1000 is intercepted before the legacy switch and remains capture-only. The first two Int32s used by the Client's local key/value update are the metadata fields, not the first two fields of each 20-byte reward row. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §§5,10.
   - **Season Pass data milestone:** Atelier Kind19/Group1 has Free and Plus reward tracks, 50 levels each; all 100 reward-map entries resolve to Client reward-detail rows. Ticket items are 132379/132380, CompetitionEventType34. Keep raw1000 capture-only until PassKind/GroupIndex runtime mapping, authoritative user state and duplicate-safe claim transaction are proven.
   - **UpgradeBtn Shop bootstrap milestone:** clicking the Season Pass `UpgradeBtn` builds the selected offer context and calls the generic Shop service. The Client sends raw requests 1689 (Shop Category), 806 (Shop Display List), 677 (User Buy Count List) and 1389 (User Wish List). All four are already mapped/dispatched in R188607 Server source; the wish-list response is only an empty placeholder ACK. Existing handlers were not changed. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §9.
   - **Still open:** map the selected Upgrade offer's ItemDesc/ShopDisplayNum to authoritative Shop data; trace the later buy/confirm button to its exact outbound purchase serializer and prove whether it uses `SHOP_BUY_PRODUCTS_TOGETHER_REQ` (or another purchase route); verify Server-side price, currency and inventory transaction semantics. Do not treat UpgradeBtn itself as a purchase or grant.
   - **SeasonPassBtn UserInfo bootstrap is now traced:** Type47 dispatcher → V2 dialog method `0x1401E4A40` → raw1199 empty-body request; existing Server route 1199→1805 loads UserInfo rows and returns logical1723→raw1330. Parser/serializer body order is aligned for subCount=0. See `R188607_NewSeasonPass_Client_DataAndProtocol.md` §11.
   - **Still open for Season Pass UserInfo:** verify live DB values for `fdFreeSPRewardLvl` / `fdPlusSPRewardLvl`, because Client normalizes the two response bytes as booleans (`byte==1`); establish whether 3-byte per-row subrecords should be non-empty and where their authoritative state lives. Do not normalize/clamp without live schema/row evidence.
   - Trace the remaining SeasonPassBtn child actions, ExchangeBtn, CollectionBtn and other feature callbacks from R188607 Client callsites.
   - **Event Mission Status opcode correction:** raw1123→logical205 request; logical1395→raw756 success ACK; logical1400→raw1625 failed ACK. The current logical205 handler reads one Int32 group and sends the existing 27-byte placeholder body (group + 23 zero bytes). The prior “Wire1985” comment was wrong; raw1985 is Shop Display Date List ACK. A static map/dispatch guard is wired into the manual workflow. **Still open:** trace the R188607 Client raw756 parser, exact ACK fields/status/result semantics and authoritative current data source before changing the padding or implementing rows.
   - Keep OneDayMission Event Status separate from Type47 MissionBtn raw2184 command0 and from Lobby Quest raw1185/1412/1565 until a Client call path proves any relationship.
   - **Root control follow-through:** MissionBtn → Mission UI initializer raw2184/cmd0/arg0=0 is confirmed; MissionDlg/GetBtn/AllGetBtn child callbacks remain open. LotteryBtn dispatcher branch exists, but root GUI labels it `//LotteryBtn`, so active reachability is unproven. CollectionBtn opens a distinct controller; its query timing/group is not assumed from My Atelier. ExchangeBtn uses generic key `0x4E2A`, while PawnShopBtn uses key22/mode2; keep both separate, and continue resolving their controller/vtable targets and child actions.
   - Do not conflate Emblem Event List/User Info with Lobby Event.

6. **G01-006 — Integration verification**
   - Build the exact changed solution/configuration.
   - Run focused acceptance tests, including the four R188607 Lobby Event capture/dispatch checks now wired into the manual compatibility workflow (EventChannelRenewal, PointGathering, TR Auction and My Atelier claim isolation).
   - Test clean server startup and live R188607 path: Lobby → Event Channel → Event page → feature actions.
   - Record each evidence level; no completion claim without live Client evidence.

## Change boundary

- Production changes are limited to G01-owned Lobby Event handlers, serializers, data access, narrowly required LOGIN_OK integration, and focused tests.
- Do not change unrelated Type155/Type49/PC Room/MyRoom/Emblem/social/gameplay logic.
- Do not change shared opcode translation or generic ACK behavior unless an exact G01 packet path proves it necessary and regression tests cover other profiles.
- Keep ClientProfileId=R188607 behavior isolated from other profiles.
- Client R188607 is the specification; 2021 DB/server is reference-only.

## Nine-group board

See `.ai/WORK_REGISTRY.md` for the canonical nine groups, scope ownership, exclusions, dependencies and acceptance gates. G01 is the only active implementation queue; G02–G09 remain registered and queued.

# Task 14 — Shu Transformation System Recovery

**Written:** 2026-11-15 23:05 Thailand (16:05 UTC), inside the owner window 21:00–07:00.
**Scope:** §7 of the task — the Shu (transformation) system: §7.1 revalidation of the inherited findings, §7.2 inventory/ownership, §7.3 the transformation lifecycle, §7.4 abilities/gauge/duration, §7.5 the full protocol trace and evidence table, §7.6 persistence, §7.7 the fourteen acceptance criteria.
**Governing instruction:** section references to the task mean the 2026-11-15 *FULL LEGACY SYSTEM RECOVERY* document (sha256 prefix `b0f36895261f0bbb`), not the differently numbered 2026-11-14 document.
**Corpus every number below comes from:** `bin/Logs/Agent/opcodes_seen.tsv` 4,804 rows (sha256 prefix `2df5adc7b6f9`, newest row `2026-11-15T05:39:46.240Z`); `bin/Logs/Agent/protocol_dump.tsv` + `.1`–`.4` 106,196 frames, of which 43 are body-less login/handshake rows marked truncated and 106,153 retain complete bodies; all Shu frames decoded here are `trunc=no`; `database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql` (sha256 prefix `aec309aad702`), read as **text only** — no connection was opened, nothing was executed, nothing under `database/` was created, altered or moved.
**Machine-readable evidence:** [reports/Task14/evidence/Task14_live_findings_census.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_live_findings_census.tsv), rows `F-*` (158 rows total, sha256 prefix `a886173f7cd1`), re-rendered by `node tools/gen_task14_live_findings_census.js`. Rows are cited by `kind / subject`, which survives a re-render; line numbers in the TSV do not.
**Verification level reached (§11):** Source Verified + Resolver Verified + Offline Automated Test + Release Build (for the *sibling* repair in the companion report) + historical Capture-Observed. **For Shu itself the level stops at Source Verified + Capture-OBSERVED + Resolver-Verified diagnosis. Nothing Shu is Live Client Verified, and no Shu mapping was activated.**

**Bottom line, before the detail:** the Shu system's server-side logic is present and substantial — 13 inbound inner protocols, 18 reply serializers, 25 `usp_shu_*` stored procedures and 14 Shu tables in the starter text (the census carries 10 of them by name) — and it is **completely unreachable from an R187237 client**, because both halves of its single transport opcode are unmapped. That is a routing diagnosis, not a repair: the two manifest rows that would fix it collide with a live channel-info pair, §7.5 forbids bypassing a collision, so this report ends in **BLOCKED — Owner Decision** with the collision cost measured in both directions and one mirror-tested way out that nobody has applied.

---

## 1. §7.1 — revalidation of the five inherited findings against current source

The task says revalidate rather than inherit. All five hold. One is materially incomplete and is corrected.

| # | Inherited claim (§7.1 of the task) | Current source | Verdict |
|---|---|---|---|
| 1 | `LoginTrafficManager.cs:179,181` sends Shu List and Shu Status during Login | [AgentServer/AgentServer.Holders/LoginTrafficManager.cs:178-181](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Holders/LoginTrafficManager.cs#L178) — `:178` loads (`ShuSystemHandle.Shu_GetUserCharacterItemList`), `:179` `Client.SendAsync(new Shu_GetUserCharacterItemList(shuInfos, last));`, `:180` loads status, `:181` `Client.SendAsync(new Shu_GetUserStatusInfo(shuStatus, last));` | **CONFIRMED** |
| 2 | `Shu_GetUserCharacterItemList.cs` uses Inner Protocol 2 | [AgentServer/AgentServer.Packet.Send/Shu_GetUserCharacterItemList.cs:13-14](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/Shu_GetUserCharacterItemList.cs#L13) writes `WriteOP(eServer_SHU_PROTOCOL)` then `Write((int)eShuProtocol.GET_CHARACTER_ITEM_LIST_ACK)`; that member is `= 2` at [eShuProtocol.cs:6](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/eShuProtocol.cs#L6) | **CONFIRMED** |
| 3 | `Shu_GetUserStatusInfo.cs` uses Inner Protocol 8 | [Shu_GetUserStatusInfo.cs:12-13](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/Shu_GetUserStatusInfo.cs#L12), `GET_USER_STATUS_INFO_ACK = 8` at [eShuProtocol.cs:10](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/eShuProtocol.cs#L10) | **CONFIRMED** |
| 4 | Legacy Server Outer Opcode is 850 | [Opcodes.cs:435](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L435) `eServer_SHU_PROTOCOL = 850,` — and that is the **only** number the 18 Shu serializers can put on the wire, because every one of them goes through `WriteOP(Opcodes.eServer_SHU_PROTOCOL)` | **CONFIRMED** |
| 5 | R187237 CSV identifies `SHU_PROTOCOL` at Wire Opcode 1979 | [csv/trgame_unpacked_opcode.csv:1965](file:///D:/TRTH_SERVER_20261028-main/csv/trgame_unpacked_opcode.csv#L1965) `1979,eServer_SHU_PROTOCOL,` | **CONFIRMED** |
| 6 (new) | — | The task's list implies 850 is "the legacy outer opcode" and 1979 "the client's". It does not say that the shipped manifest already carries **both directions** of the Shu pair. It does: [R187237OpcodeTable.cs:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L656) `new Entry("eServer_SHU_PROTOCOL", 1979, 850)`. Census `F-note / shu-manifest-rows`. | **MATERIAL — changes what the blocker is.** See §6. |

**The task's instruction "Do not activate 850 → 1979 based only on matching names" was followed:** nothing was activated. The name match was replaced by four independent checks — the manifest row, the CSV's own assignment of both numbers to *other* systems, the resolver walk's exclusion reason, and the capture's per-connection `mapping_applied` column. All four are in §4 and §5.

## 2. The transport, precisely

Shu has one outer opcode and one byte-dispatched inner protocol. Both halves are needed; the agent has neither.

* Inbound: `eServer_SHU_PROTOCOL` (logical 850) is a `case` in the big request switch at [ClientConnection.cs:1005](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1005). It reads one byte and rewinds (`:1007-1008`), then `switch ((eShuProtocol)b3)` at `:1009` dispatches **13** REQ cases across `:1011-1049` and has **no `default:`** — an unrecognised inner number produces no reply of any kind.
* Outbound: 18 serializers in `AgentServer/AgentServer.Packet.Send/Shu_*.cs` (16 distinct inner values — `Shu_UseItem`/`Shu_UseItemFail` share 13 and `Shu_BuyItemOK2`/`Shu_GetItemInfoStr` share 3). Their inner numbers, extracted from source; **only 2, 3 and 8 are measured as replies on the wire**, and inner 15 is measured only inbound, where it never reached its handler (§3): `HATCH_REQ(1)`, `GET_CHARACTER_ITEM_LIST_ACK(2)`, `BUY_ITEM_ACK / GET_ITEM_INFO_BY_STR_REQ(3)`, `GET_USER_ITEM_INFO_REQ(5)`, `GET_USER_STATUS_INFO_ACK(8)`, `MANAGER_ACTION_REQ(9)`, `CHANGE_NAME_REQ(10)`, `CHANGE_AVATAR_INFO_REQ(11)`, `CHANGE_CURRENT_SHU_REQ(12)`, `USE_ITEM_REQ(13)` (+ `Shu_UseItemFail`), `GET_GIFT_REQ(14)`, `EXPLORE_CHECK_REQ(15)`, `EXPLORE_START_REQ(16)`, `EXPLORE_STOP_ACK(17)`, `EXPLORE_REWARD_ACK(18)`, `LEVEL_UP_ACK(20)`.
* Twelve of the eighteen reply serializers write a member **named** `*_REQ` — measured from the 18 files' own `eShuProtocol.` reference — because `eShuProtocol` declares no separate ACK value for those transactions; the pairing is by direction, not by name or value. The other six write an `*_ACK` member (`BUY_ITEM_ACK` 3, `EXPLORE_STOP_ACK` 17, `EXPLORE_REWARD_ACK` 18, `GET_CHARACTER_ITEM_LIST_ACK` 2, `GET_USER_STATUS_INFO_ACK` 8, `LEVEL_UP_ACK` 20).
* Two declared values are duplicated inside the single enum: **3** = `GET_ITEM_INFO_BY_STR_REQ` / `BUY_ITEM_ACK` and **20** = `EXPLORE_REWARD_REQ` / `LEVEL_UP_ACK` ([eShuProtocol.cs:7-8](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/eShuProtocol.cs#L7), [:22-23](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/eShuProtocol.cs#L22)). Census `F-note / eShuProtocol values declared more than once`. Each colliding pair sits on opposite sides (one inbound, one outbound), so direction disambiguates them on the wire — but the census attributes a captured frame's writer **by value**, so an `inner=3` reply is reported as "written by `Shu_BuyItemOK2.cs:12` or `Shu_GetItemInfoStr.cs:12`" and this campaign does not claim which.

## 3. §7.5 — the full trace, stage by stage, with statuses

The trace below is of the one Shu request the deployed client actually sent and that the capture retained bodies for: `EXPLORE_CHECK_REQ` (inner 15), 2 frames on 1 connection, 2026-11-15T01:33:36.431Z → 01:34:08.542Z (census `F-inner-RX / C->S raw=1979 inner=15`).

| Stage | What should happen | What happens on this tree | Status |
|---|---|---|---|
| Client Request | R187237 client sends `eServer_SHU_PROTOCOL` on **wire 1979** | Observed: 3 `C->S` register rows on raw 1979, `mapping_applied=no`, across 3 connections, 2026-11-13T12:28:07.842Z → 2026-11-15T01:33:36.431Z (census `F-wire-RX`). The separate dump retains 2 frames on one connection with decodable inner number 15. | **CAPTURE-OBSERVED** |
| RX Resolver | 1979 → logical 850 via manifest row `R187237OpcodeTable.cs:656` | **Does not happen.** That row is excluded by the chain guard: `drop = input-is-kept-output(chain)` — logical 850 is already the raw side of `eServer_TALESKNIGHT_REINFORCE_UNIT_REQ (850 → 717)`. Census `F-today / RX 1979 today`. | **CONFIRMED (as a non-event)** |
| Opcode Translation | identity, because nothing mapped it | Register agrees with the resolver rather than with the report: every observed frame is `raw 1979 / logical 1979 / mapping_applied=no`. | **CAPTURE-OBSERVED** |
| Dispatch | `case eServer_SHU_PROTOCOL` at `ClientConnection.cs:1005` | Falls to `case eServer_CHANNEL_INFO_REQ` at [ClientConnection.cs:1679](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1679), because logical 1979 **is** `eServer_CHANNEL_INFO_REQ` ([Opcodes.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L436)). | **CONFIRMED (source) + CAPTURE-OBSERVED (the answer proves the branch)** |
| Shu Handler | `ShuSystemHandle.Handle_Shu_ExploreCheck` | Never runs. The handler that *does* run is [LobbyHandle.cs:911-914](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyHandle.cs#L911) `Handle_GetOfficialCompetitionOpenTime`, which discards 4 bytes and answers unconditionally. | **CONFIRMED** |
| Inner Protocol | `(eShuProtocol)15` → ExploreCheck | The inner byte is read by the *wrong* handler's offsets instead. The inner switch is never entered. | **CONFIRMED** |
| Shu Logic | `usp_shu_exploreCheck` (SQL:51627) | Not reached. | **CONFIRMED (negative)** |
| Serializer | `Shu_ExploreCheck.cs:12` (inner 15 on 850) | Not reached. Measured: after the 2 captured Shu requests the corpus holds **0** distinct answers on raw 850; the 2 replies that did follow are `raw 693 eServer_CHANNEL_INFO_ACK`, 18 bytes, at **+1 ms** and **+0 ms** (census `F-answer`). | **CAPTURE-OBSERVED** |
| TX Resolver | logical 850 → wire 1979 | Excluded too, mirrored: `drop = output-is-kept-input(chain)`, because logical 1979 is already the TX key of `eServer_CHANNEL_INFO_REQ (1979 → 1811)`. Census `F-today`, `F-candidate`. | **CONFIRMED** |
| Client | reads a Shu answer | Receives an official-competition open-time ACK on a number it associates with channel info, for a request it made about Shu. | **CONFIRMED** |

**The out-half, for completeness:** the login burst *does* push Shu data — 30 connections show `S->C` on raw 850 with `mapping_applied=no` (census `F-wire-TX`), and the retained bodies decode as inner **2** (4 frames / 4 connections, len 30, writer `Shu_GetUserCharacterItemList.cs:13`) and inner **8** (4 / 4, len 14, `Shu_GetUserStatusInfo.cs:12`) plus 2 frames of inner 3 on 1 connection (len 42 and 238). The R187237 CSV names wire 850 `eServer_TALESKNIGHT_REINFORCE_UNIT_REQ` ([csv:844](file:///D:/TRTH_SERVER_20261028-main/csv/trgame_unpacked_opcode.csv#L844)). The client is handed Shu payloads under a number its CSV assigns to TalesKnight. This proves the addressing mismatch, not what the UI renders or whether the client tolerates it. **The task's warning — "Do not close Shu System merely because its Login List renders" — is honoured: rendering remains unverified.**

## 4. §7.5 evidence table

| Protocol | Legacy Source | R187237 Client | Direction | Evidence | Status |
|---|---|---|---|---|---|
| Outer `eServer_SHU_PROTOCOL` logical **850** | `Opcodes.cs:435`; 18 serializers; the 13-case inner switch `ClientConnection.cs:1011-1049` | CSV reads wire **850** as `eServer_TALESKNIGHT_REINFORCE_UNIT_REQ` (`csv:844`); CSV reads **1979** as SHU_PROTOCOL (`csv:1965`) | S→C | 30 conns `S->C raw 850 map=no`; inner 2/8/3 bodies decoded | **CONFIRMED + CAPTURE-OBSERVED** |
| Outer on client wire **1979** | manifest `R187237OpcodeTable.cs:656` `("eServer_SHU_PROTOCOL",1979,850)` | `csv:1965` | C→S | 3 conns `C->S raw 1979 map=no`; 2 frames inner 15; answers measured on 693 | **CONFIRMED + CAPTURE-OBSERVED** |
| `HATCH_REQ` inner 1 | `ClientConnection.cs:1011` → `Handle_Shu_Hatch`; `usp_shu_hatch` (SQL:52219) | — | C→S | 0 frames on either number in the corpus | **SOURCE-ONLY** |
| `GET_CHARACTER_ITEM_LIST_ACK` inner 2 | `Shu_GetUserCharacterItemList.cs:13-14`; `usp_shu_getUserCharacterItemList` (SQL:51917) | — | S→C | 4 frames / 4 conns, len 30, on the wrong wire | **CAPTURE-OBSERVED** |
| `GET_ITEM_INFO_BY_STR_REQ` / `BUY_ITEM_ACK` inner 3 | `ClientConnection.cs:1014`; `Shu_BuyItemOK2.cs:12`, `Shu_GetItemInfoStr.cs:12` | — | both | 2 frames / 1 conn, len 42 + 238 (writer attribution is by value — see §2) | **CAPTURE-OBSERVED (payload not classified)** |
| `GET_USER_ITEM_INFO_REQ` inner 5 | `ClientConnection.cs:1017`; `usp_shu_getUserItemInfo` called at `ShuSystemHandle.cs:757` | — | C→S | 0 frames | **SOURCE-ONLY** |
| `GET_USER_STATUS_INFO_ACK` inner 8 | `Shu_GetUserStatusInfo.cs:12-13`; `usp_shu_getUserStatusInfo` (SQL:52075) | — | S→C | 4 frames / 4 conns, len 14 | **CAPTURE-OBSERVED** |
| `MANAGER_ACTION_REQ` inner 9 | `ClientConnection.cs:1020`; `usp_shu_managerAction` (SQL:52353) | — | both | 0 frames | **SOURCE-ONLY** |
| `CHANGE_NAME_REQ` inner 10 | `ClientConnection.cs:1023`; `usp_shu_changeName` | — | both | 0 frames | **SOURCE-ONLY** |
| `CHANGE_AVATAR_INFO_REQ` inner 11 | `ClientConnection.cs:1026`; `usp_shu_changeAvatarInfo` | — | both | 0 frames | **SOURCE-ONLY** |
| `CHANGE_CURRENT_SHU_REQ` inner 12 | `ClientConnection.cs:1029`; `usp_shu_changeCurrentShu` (SQL:51373) | — | both | 0 frames | **SOURCE-ONLY** |
| `USE_ITEM_REQ` inner 13 | `ClientConnection.cs:1032`; `usp_shu_useItem` (SQL:52450) | — | both | 0 frames | **SOURCE-ONLY** |
| `GET_GIFT_REQ` inner 14 | `ClientConnection.cs:1035`; `usp_shu_gift` | — | both | 0 frames | **SOURCE-ONLY** |
| `EXPLORE_CHECK_REQ` inner 15 | `ClientConnection.cs:1038` → `Handle_Shu_ExploreCheck`; `usp_shu_exploreCheck` (SQL:51627) | — | both | 2 frames / 1 conn, len 12, **never delivered to the handler** | **CAPTURE-OBSERVED (as a misdispatch)** |
| `EXPLORE_START_REQ` inner 16 / `EXPLORE_STOP_ACK` 17 / `EXPLORE_REWARD_ACK` 18 / `EXPLORE_STOP_REQ` 19 / `EXPLORE_REWARD_REQ` 20 | `ClientConnection.cs:1041,1044,1047`; `usp_shu_exploreStart/Stop/Reward` | — | both | 0 frames | **SOURCE-ONLY** |
| `LEVEL_UP_ACK` inner 20 | `Shu_LevelUP.cs` (echoed from `Handle_Shu_ManagerAction` when `beforeLevel != afterLevel`, `ShuSystemHandle.cs:122-124`) | — | S→C | 0 frames | **SOURCE-ONLY** |
| The rival that owns logical 1979: `eServer_CHANNEL_INFO_REQ` | `Opcodes.cs:436`, manifest `:608` `(1811,1979)` | `csv:1800` gives wire 1811 to CHANNEL_INFO_REQ | C→S | **2 real `C->S` rows on raw 1811, `mapping_applied=yes`, 2 connections** (census `F-cost-channel`) | **CAPTURE-OBSERVED** |
| Its answer `eServer_CHANNEL_INFO_ACK` | `Opcodes.cs:437`, manifest `:261` `(693,2055)` | `csv:688` | S→C | 5 rows on raw 693 mapped (census `F-cost-answer`) — **upper bound**, because the same tuple also carries the misdispatched Shu answers | **CAPTURE-OBSERVED** |
| The rival that owns raw 850 inbound: `eServer_TALESKNIGHT_REINFORCE_UNIT_REQ` | `Opcodes.cs:521`, manifest `:304` `(850,717)` | `csv:844` | C→S | 0 `C->S` rows on raw 850 in the corpus | **UNKNOWN (unexercised either way)** |

## 5. The collision, measured rather than argued

Adding either Shu direction as a *demand* — the mechanism the campaign has used for the ten pairs already shipped (3 RX + 7 TX, `BroadTestMappingSet.cs:61/77/94` and `:104/119/125/132/139/156/172`, census `A-demand-RX` / `A-demand-TX`) — works and costs exactly one live pair:

```
F-candidate  RX 1979->850  seeded-kept=true  cost=eServer_CHANNEL_INFO_REQ(1811->1979 LOST:output-is-kept-input(chain))
F-candidate  TX 850->1979  seeded-kept=true  cost=eServer_CHANNEL_INFO_REQ(1979->1811 LOST:input-is-kept-output(chain))
```

Read those costs against the capture and they are not hypothetical: `F-cost-channel` shows 2 genuine `C->S` frames on raw 1811 already translating through that pair on 2 connections. Demanding Shu inbound would silently take the channel-info request path away from any client that uses it, at net-zero population (470 kept either way) — which is the exact pattern §7.5 calls "Never bypass a collision" and §2 forbids. **No Shu demand was added.**

## 6. What actually blocks it — and the one mirror-measured way out

Correcting the framing the campaign had been carrying: the Shu rows are **already in the manifest**. They are not missing, not unknown, and not name-only evidence. They are excluded by the chain guard *because logical 1979 is occupied by an agent-side enum value* — `Opcodes.cs:436 eServer_CHANNEL_INFO_REQ = 1979` — while the CSV gives wire 1979 to Shu and wire **1811** to channel-info (`csv:1800`). The two systems disagree with each other in the client's own table only because the agent invented a logical number that happens to be another system's wire number.

Measured in the walk mirror (`tools/explain_broad_mapping_walk.js` replayed by the census generator; **no shipped file was changed to produce these rows**):

| Option | Change | RX kept | TX kept | Result |
|---|---|---|---|---|
| **1961 renumber** | `eServer_CHANNEL_INFO_REQ`'s agent-side logical 1979 → **1961**, nothing else | 470 → **471** | 470 → **471** | Both Shu directions kept (`RX 1979→850`, `TX 850→1979`) **without any seeded demand**; channel-info keeps working, re-keyed: `RX 1811→1961`, `TX 1961→1811`. Only "loss": the old `TX 1979→1811` row, which is the same pair under its new key. |
| Negative control (**815**) | same, but renumber to a number the shipped TX table already keeps | 471 | **470** | channel-info's TX pair is genuinely displaced (`TX 815→377`, want 1811). The instrument *can* see a collision — it does not report success for every candidate. |
| 1961, **no Shu demand** | renumber only | 471 | 471 | Both Shu directions still kept. Confirms the blocker is the occupied logical number, not a missing mapping. |

`1961` is not a guess and not an invented opcode: the generator searched for the first number that is simultaneously (a) not declared in `Opcodes.cs`, (b) not present in the manifest, and (c) not used as a wire number anywhere in `csv/trgame_unpacked_opcode.csv`, starting at 1900 — the first candidate, 1900, failed (c) and was skipped (census `F-option2`).

**This is not applied and is not a recommendation to apply it blind.** It renames an internal constant that the shipped `Handle_GetOfficialCompetitionOpenTime` path is currently reached *through* — so it changes which number the agent calls channel-info, on the theory that the client's own CSV is right and the agent's enum is wrong. That theory is well-evidenced for this pair and it is still a theory about a client this campaign cannot run. Census `F-option2-verdict` carries the same sentence: *MEASURED IN THE WALK MIRROR ONLY and NOT APPLIED: changing `Opcodes.cs:436` is a production edit that needs the owner's approval first.*

## 7. §7.2 — inventory and ownership, with the five concepts kept separate

| Concept the task demands separating | Where it lives | What the shipped code actually does | Status |
|---|---|---|---|
| **Shu Definition** (type) | `EssenShuItemInfo` (SQL:6185) — `fdAvatarItemNum, fdAvatarItemKind, fdCharacter, fdPosition, fdKind` | Seeded with **157 rows covering 41 distinct avatar item numbers** (measured from the starter text). `TRCommon/ShopItemTable.isShuItem/getShuItemKind/getShuItemCharacter` turn an `avatarItemNum` into its CPK triple. | **SOURCE-VERIFIED + seeded** |
| **Shu Instance** (identity) | `UserShuItemInfo` (SQL:12924) `fdShuItemID` (int), `fdAvatarItemNum`, `fdUserNum`, `fdGotDateTime`, `fdCount`, `fdState`; and `UserShuCharacterInfo` (SQL:12872) keyed by `fdCharacterItemID` (bigint) | The instance id the whole protocol round-trips is `characterItemID` (Int64) — read as `reader.ReadLEInt64()` at `ShuSystemHandle.cs:71`, passed to every procedure. 0 seeded rows (per-account table — the expected shape). | **SOURCE-ONLY** |
| **Ownership** | `fdUserNum` on all six `UserShu*` tables; no character-number column on any of them | Ownership is **account-level only**. The character link is inside the instance (`fdCharacterItemID`), not a foreign key to a character table. Census `F-data-table`. | **SOURCE-VERIFIED** |
| **Active / selected Shu** | `Account.CurrentShuID` (in memory) + `fdState=1` on `UserShuCharacterInfo` / `UserShuItemInfo` (in DB) | Two sources of truth, and the agent reconciles them by **writing**: see §10. `-1` means none (`RM_PlayerEnterRoom.cs:121` `bool flag = User.CurrentShuID != -1;`). | **SOURCE-VERIFIED** |
| **Transformation State** | `UserShuInfo.ShuAvatarKind[6]` + `Statusinfo[4]` + `MotionList`, computed in [UserShuInfo.cs:19-41](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Shu/UserShuInfo.cs#L19) | `updateavatar` maps each equipped avatar position through the CPK table: position 0 takes `getShuItemCharacter`, positions 1-5 take `getShuItemKind`, and a non-Shu item writes 0. So the "state" the room broadcasts is a **6-slot CPK composition plus 4 status values plus a motion bitmask** — not a model handle. | **SOURCE-VERIFIED** |
| Acquisition | eggs: `EssenShuEggInfo` (SQL:6153), **36 seeded (egg, position, avatar) mappings**; `usp_shu_hatch` (SQL:52219) via inner 1 | Present, seeded, and unreachable through routing (§3). Nothing was fabricated. | **SOURCE-ONLY** |
| Save / Load | `usp_shu_getUserCharacterItemList` (SQL:51917) loads 4 result sets; `usp_shu_getUserStatusInfo` (SQL:52075); `UpdateUserShuInfo` (`ShuSystemHandle.cs:686-704`) refreshes the in-memory copy | The loader deliberately does **not** early-return on an empty first set (`:359-360` comment: characters live in later sets). | **SOURCE-VERIFIED** |

## 8. §7.3 — the transformation lifecycle as the shipped source defines it

| Lifecycle stage the task asks for | Implementation | Where | Status |
|---|---|---|---|
| Start transformation request | `CHANGE_CURRENT_SHU_REQ` (inner 12) → `Handle_Shu_ChangeCurrentShu` | `ClientConnection.cs:1029`, `ShuSystemHandle.cs:67-91` | SOURCE-ONLY |
| Validation | inside `usp_shu_changeCurrentShu` (SQL:51373); the C# side only checks `HasRows` | `ShuSystemHandle.cs:923-939` | SOURCE-ONLY; the C# check is **not** a validation (see §11) |
| Active Shu selection | `EnsureCurrentShuSelected` picks the first `state==1`, else falls back to `User.CurrentShuID` or `characterItemID[0]` | `ShuSystemHandle.cs:558-637` | SOURCE-VERIFIED (and it writes — §10) |
| Transformation state | the 6-slot `ShuAvatarKind` + `Statusinfo[4]` + `MotionList` | `UserShuInfo.cs:13-17`, `:19-41` | SOURCE-VERIFIED |
| Model / appearance | CPK triple per avatar item number (`ShopItemTable.getShuItemCharacter` / `getShuItemKind`) | `UserShuInfo.cs:23-27` | SOURCE-VERIFIED — **the task's warning was right: it is a CPK composition over 6 positions, not a model replacement.** |
| Cancel / return to original | `Handle_Shu_ChangeCurrentShu` with `num < 0`: sets `CurrentShuID = -1`, clears the in-memory copy, ACKs `-1` | `ShuSystemHandle.cs:76-81` | SOURCE-ONLY |
| Gameplay state changes | status types 0-3 clamped to `EssenShuStatusInfo` maxima | `ShuSystemHandle.cs:432-511` | SOURCE-VERIFIED |
| Death / respawn handling | **nothing** in the room-side Shu path | `grep -i shu` over `RoomServer.Structuring/NormalRoom.cs` returns 0 hits | **UNKNOWN — no shipped code found, so no behavior can be claimed** |
| Room transition | the agent serialises the Shu block into the join payload; the room parses it back | `RM_PlayerEnterRoom.cs:121-140`, `RM_SendPlayerInfo.cs:135-153`, `RM_CreateFarmRoom_PlayerInfo.cs:146-164`, `RM_CreatePublicFarmRoom_Player.cs:107-125` ↔ `GameRoomHandle.cs:539-571` | SOURCE-VERIFIED (4 writers, 1 reader — the layouts must agree and were not diffed field-by-field here) |
| Multiplayer synchronisation | `GameRoom_SendPlayerInfo` re-broadcasts `UseShu`, name, item num, `Statusinfo[3]`, the 6 kinds, all 4 statuses and the motion list to the room | `RoomServer/RoomServer.Packet.Send/GameRoom_SendPlayerInfo.cs:129-146` | SOURCE-VERIFIED |
| Gauge / MP | `UserShuInfo.fdMP` column, loaded by a direct `SELECT fdMP FROM UserShuInfo` at `ShuSystemHandle.cs:306-314`, default 20 or `shuDefaultMP` from `tblserversettinginfo`, clamped to ≤20 in the serializer (`Shu_GetUserCharacterItemList.cs:32-35`) | | SOURCE-VERIFIED |

## 9. §7.4 — abilities, cooldowns, duration, effects (what exists and what does not)

* **No skill or cooldown code exists.** `grep -iE "cooldown|skill"` over `ShuSystemHandle.cs` returns nothing. The legacy "abilities" surface in this tree is `MANAGER_ACTION_REQ` (inner 9 → `usp_shu_managerAction`, SQL:52353), whose payload is an opaque `actionType` Int32 read at `ShuSystemHandle.cs:97`. Any claim about specific Shu skills from this repository would be invented, so none is made — §2's "Do not invent new skills or gameplay rules" is respected by reporting absence.
* **Four status types, named by position:** `Statusinfo[0..3]`. `ClampShuStatusValues` (`:432`) skips `statustype <0 || >3`, and the fallback array is `{ 240, 100, 1000, 412799 }` (`:453`, rebuilt identically inside `LoadShuStatusLimits` at `:538`). The seed confirms what each means for the reference avatar 43578: `EssenShuStatusInfo` = `(43578,0,240,240),(43578,1,100,100),(43578,2,1000,1000),(43578,3,0,412799)` — 8 rows over **2 distinct avatars** for **41** defined ones, so 39 avatars clamp against the 43578 fallback. The code's own comment calls type 0 satiety: "Status0 (satiety) 0 blocks changeCurrent and draws empty/negative bars" (`:429`).
* **Duration:** `UserShuCharacterInfo.fdEquipMinute` + `fdEquipStartTime` (SQL:12872) and `UserShuExploreInfo.fdEndDateTime` (SQL:12892). The tick is a server setting: `shuSystemStatusCheckPeriod` seeded at **60 minutes**, read by three procedures — `usp_shu_changeCurrentShu`, `usp_shu_checkFriendship`, `usp_shu_checkSatiety` (their read sites are SQL:51415, SQL:51469, SQL:51545; the definitions are SQL:51373, :51461, :51537) — census `F-data-setting`. **`Shu_CheckSatiety` is declared at `ShuSystemHandle.cs:668` and never called anywhere in the repository** (census `F-surface`), so one of those three reads is unreachable from the shipped agent.
* **Effects / animation / movement:** the only shipped carrier is the `MotionList` Int64 bitmask (round-tripped character → `ShuCharInfo.MotionList` → `UserShuInfo.MotionList` → room). No animation or movement code was found. **UNKNOWN.**
* **Explore:** zones come from `EssenShuExploreMapInfo` (SQL:6167), **9 seeded rows**, first one `fdZoneNum=1, fdExploreRequireExp=368000, fdExploreMinute=120, fdExploreRewardGroupID=1390` with a Thai name — i.e. the Thai dataset, and gating by cumulative EXP with a 120-minute outing.

## 10. §7.6 — persistence, including the thing the task's rules make reportable

Read-only investigation, as required. What the shipped agent does with its own database on a **read** path:

| Write | Where | Fires when |
|---|---|---|
| `UPDATE UserShuStatus SET fdValue=@v WHERE fdCharacterItemID=@id AND fdStatusType=@t` | [ShuSystemHandle.cs:499](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L499) (inside `ClampShuStatusValues`, `:432`) | every Shu list load that finds an out-of-range status |
| `UPDATE UserShuCharacterInfo SET fdState = CASE WHEN fdCharacterItemID=@id THEN 1 ELSE 0 END WHERE fdUserNum=@u` | [:587](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L587) (inside `EnsureCurrentShuSelected`, `:558`) | every list load where **no** character has `state==1` |
| `UPDATE UserShuItemInfo SET fdState=1 WHERE fdUserNum=@u AND fdShuItemID=@id` | [:593](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L593) | same path |

`LoginTrafficManager.cs:178` → `Shu_GetUserCharacterItemList` (`:300`) → `ClampShuStatusValues` (`:417`) and `EnsureCurrentShuSelected` (`:418-421`) means **logging in can mutate Shu selection and status rows** — the SQL is parameterised (no injection surface) but it is a write triggered by a read, chosen by the agent rather than by a stored procedure, and it persists a "currently selected Shu" the procedures never returned. It also logs `User.UserID` at Warning while doing it (`:601`, `:637`, and `:213-218` on the ExploreCheck path) with `Conf.ProtocolDebug` currently `true` at `bin/settings.ini:29`.

None of this was changed by this increment: it is pre-existing shipped behaviour, and the campaign had no authorization to redesign it. It is recorded because §7.6 asks about "Duplicate / Missing Data Prevention" and §7.7 criterion 11 asks about fake data — and the honest answer is that persistence currently depends on an agent-side repair pass whose effect no captured evidence can show, because the client never reached the handler.

Login/Logout, reconnect and room-transition persistence beyond the above are **SOURCE-ONLY** (the four `RM_*` writers in §8) — unverifiable end-to-end while routing is blocked.

## 11. The three shipped sites that answer success without one, and two further hazards

Sites 1-3 are what makes §7.7 criterion 11 **FAIL**. None is fabricated by this campaign; all three are in the tree today, and all three must be resolved before anyone calls Shu recovered.

1. **[Shu_GetUserCharacterItemList.cs:74-77](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/Shu_GetUserCharacterItemList.cs#L74)** — if no character has `state == 1`, the serializer **sets `first.state = 1`** on the object it is about to write, under the comment "Client closes Shu UI when no char has state=1 (common after unequip)". The wire then asserts a selection the caller did not have. (The DB-side equivalent is §10's `EnsureCurrentShuSelected`.)
2. **[ShuSystemHandle.cs:75 + :89 with :936-939](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L89)** — `ChangeCurrentShu` returns early when `usp_shu_changeCurrentShu` yields no rows, leaving `infos` an empty `DBShuInfo` and `beforeCharacterItemID = -1`; the handler nonetheless sends `Shu_ChangeCurrentShu(beforeCharacterItemID, num, infos, last)`, echoing the requested `num` back as if the change took.
3. **[ShuSystemHandle.cs:128-134](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L128)** — when `ManagerAction(...)` returns `false` ("SP early-leave (no MP / invalid action)") the else-branch sends a success-shaped `Shu_ManagerAction` ACK built from an empty stub plus `ReadShuRemainMp`.

Two more hazards sit alongside them. Neither is a fake success, so neither is counted in criterion 11, and both can produce an empty or unreadable UI that looks like a routing fix that did not work:

* **[Shu_GetUserCharacterItemList.cs:39-41](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/Shu_GetUserCharacterItemList.cs#L39)** — the per-character block of `GET_CHARACTER_ITEM_LIST_ACK` is written **inside** `if (num > 0 && infos != null)`, where `num` counts Shu **items**. An account whose Shu have no items therefore serialises zero characters. No capture can show whether that fires for the owner's account, because no Shu reply ever reached a client that would render it.
* **§2's structure, restated as a hazard:** 12 of 18 serializers answer with a number whose enum name is the *request's*, and inner values 3 and 20 are each declared twice, so a client can tell req from ack only by direction. Whether the R187237 client's own table tolerates that is a client-side question this campaign cannot answer without a live test — it is listed as a hazard, not as a measured defect.

## 12. §7.7 — the fourteen acceptance criteria

| # | Criterion | Status | Why (evidence above) |
|---|---|---|---|
| 1 | Shu List loads correctly | **UNKNOWN** | It is produced on login (inner 2, 4 frames measured) but leaves on wire 850, which the client names TalesKnight. Whether the R187237 client renders it is untested; "renders" would not satisfy the criterion anyway (§7.7's own warning). |
| 2 | Shu Status loads correctly | **UNKNOWN** | Same, inner 8, len 14. |
| 3 | Ownership matches actual data | **UNKNOWN** | Account-level only (`fdUserNum`); no captured Shu frame was ever attributed to an account/character pair. |
| 4 | Shu Selection works | **BLOCKED + CONTRADICTED-BY-DESIGN** | Selection is *forced* by the agent (§10, §11.1) rather than earned by a request the client can make: inner 12 has 0 frames and is unreachable. |
| 5 | Transformation starts correctly | **BLOCKED** | Requires the RX pair; 0 frames observed. |
| 6 | Cancellation restores the original state | **BLOCKED** | The `num < 0` path exists (`:76-81`) and has never been exercised. |
| 7 | Gameplay behavior matches Legacy logic | **UNKNOWN** | No legacy reference build, no golden capture; only this tree's own source. |
| 8 | Multiplayer synchronization works where supported | **SOURCE-ONLY** | Room-side broadcast exists end to end (`RM_*` → `GameRoomHandle.cs:539-571` → `GameRoom_SendPlayerInfo.cs:129-146`); the 4 agent writers were not field-diffed against the 1 reader. |
| 9 | Save / Load preserves Shu data | **UNKNOWN** | Persistence partly happens via agent-side UPDATEs whose effect no capture can show. |
| 10 | Protocol compatibility is evidence-backed | **CONFIRMED as *not* satisfied today, and the reason is evidence-backed** | §3, §4, §5. Compatibility itself is unproven until a live test. |
| 11 | No fake data or fake success exists | **FAIL** | Three shipped sites: §11.1, §11.2, §11.3. This criterion alone forbids closing Shu. |
| 12 | Automated regression passes | **PASS for the suites that exist** | `Task14InventoryRoutingAcceptance` 72 checks, `Task14LobbySystemsAcceptance` 105, `Task14ShopPurchaseAcceptance` 117 — all green; none of them asserts Shu behavior, because there is nothing shipped to assert about it. **No Shu-specific behavior suite was written; this is a verification gap, not a passing Shu regression result.** |
| 13 | Release build succeeds | **PASS** | MSBuild 2026-11-15 22:18 Thailand, 0 `: error` lines; `bin/AgentServer.exe` 1,684,992 B — with no Shu change in it (see §13). |
| 14 | Owner completes Live Client testing | **BLOCKED — Owner** | §3 of the task forbids live experiments without explicit authorization. |

**Conclusion required by §7.7: Shu is NOT closed.** 5 UNKNOWN, 4 BLOCKED (one of them contradicted by design), 1 FAIL, 2 PASS, 1 SOURCE-ONLY, 1 CONFIRMED-as-not-satisfied.

## 13. Status, the owner's decision, and next actions

**Status: BLOCKED — Owner Decision** (opcode collision, per §7.5 "Never bypass a collision" and §2 "Do not expand owner authorization"). Root cause: **CONFIRMED**. Files changed for Shu by this increment: **none.** No mapping activated, no handler edited, no serializer written, no database touched, no client automated, no fake data generated.

The decision being asked, in the smallest possible form — three options, each with its measured cost:

| Option | What it is | Measured cost / risk | This campaign will |
|---|---|---|---|
| **A. Demand the Shu pair** | seed `RX 1979→850` + `TX 850→1979` in `BroadTestMappingSet` | Displaces the live `eServer_CHANNEL_INFO_REQ` pair either direction (`F-candidate`), 2 real observed `C->S` frames on 1811 | not do this (§7.5) |
| **B. Renumber `eServer_CHANNEL_INFO_REQ`'s logical 1979 → 1961** | one-line edit at `Opcodes.cs:436`; a constant, not a wire number the agent ever sends | Mirror-measured: RX 470→471, TX 470→471, both Shu directions kept with **no** demand, channel-info keeps translating as 1811↔1961; negative control 815 proves the instrument would have caught a displacement | prepare it, show the diff, and wait for the owner's approval before applying |
| **C. Keep blocking and capture more** | ask for one capture from a build where Shu is reachable, or one legacy-side reference | Costs nothing but time; leaves 14.5 Events blocked too | this is the default |

**Next actions**
1. **Owner picks A, B or C.** If B: the edit, the three suites re-run, a Release build and a live Shu test are what promote it — in that order, never out of order.
2. If B is approved, **first** fix §11's three fake-success sites in the same increment, otherwise the live test will be answering a lie: a forced `state = 1`, an ACK after `!HasRows`, a stub ACK after a refused action.
3. Ask the owner whether §10's write-on-login (`EnsureCurrentShuSelected`, `ClampShuStatusValues` UPDATEs) is intended legacy behavior or an earlier emergency patch; if the latter, the correct home for it is `usp_shu_*`, and that is a DB proposal requiring approval, not a code edit.
4. Ask whether `Conf.ProtocolDebug`'s `User.UserID` logging (`:213-218`, `:601`, `:637`) should be redacted like the login path was in Increment 9J. No account name appears in this report or in the census.
5. Re-run this report's numbers after any activation with `node tools/gen_task14_live_findings_census.js` and re-read every `F-*` row quoted here — the rows are keyed by `kind/subject` so a re-render is comparable, and the campaign's rule is that a claim ages with its measurement, not with its prose.

## 14. Known limitations

1. **Two retained Shu request frames are the whole inbound body evidence base** (inner 15 on one connection); the separate register carries 3 first-seen rows on 3 connections. Everything about the other 12 inner protocols is source reading, honestly labelled SOURCE-ONLY.
2. **The register counts observations per connection; the dump retains frames.** "30 connections on raw 850" and "4 frames of inner 2" are different denominators and are never mixed in this report.
3. **Writer attribution for inner 3 is by value**, so the two candidate serializers cannot be separated from the capture alone (§2).
4. **Payload layouts were not verified.** `EXPLORE_CHECK`'s handler does `reader.Offset += 8` then reads one byte (`ShuSystemHandle.cs:195-196`), and the retained frame is 12 bytes — consistent, not proven. The character-list reply's 30-byte length was not decomposed at all.
5. **The starter dump cannot speak for the live DB** — 4 static Shu tables carry 36/9/157/8 seed tuples; the 6 `UserShu*` tables carry none, as expected for per-account state.
6. **No client was run, modified or automated; no live experiment was performed; nothing was captured by this increment** — every frame cited was already retained by the deployed instrument before this session began.
7. **`md/15555.md`, `bin/`, raw captures, `csv/R187506/`, credentials and database files are out of this report and out of its commits**, per §10.

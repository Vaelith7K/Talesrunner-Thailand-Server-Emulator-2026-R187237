# G01 — TypeID47 useCompetitionEvent pre-factory gate and raw193 visibility

Date: 2026-12-31  
Target: R188607 / TypeID47 / 2025 Atelier  
Branch: `work/r187237-room-inner-opcode-compat`  
Client: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

## 1. Why this is now the next gate

The user reports that the ten Atelier stage buttons still do not appear after the Server Schedule serializer was corrected to Client-proven ID-first order.

The Schedule path is not yet fully runtime-verified; the older 12:27:35 line only established TCP write submission and total payload length. However, a separate earlier Client-side prerequisite can prevent the Atelier TypeID47 object from being constructed at all. This prerequisite is more directly connected to whether the EventChannel child loader can create the TypeID47 dialog, so it should be verified before further changing raw2117, PartyType, RoomKinds or DB room metadata.

## 2. Exact R188607 Client condition

The descriptor loader `0x1410620D0` calls predicate `0x141058C50` before TypeID factory `0x141059330`. For TypeID47 (`EDX=0x2F`), the predicate:

1. obtains the process-wide `CNetClientManager` singleton through `0x14003B050`;
2. searches the settings tree at singleton `+0x93C8` for exact key `useCompetitionEvent` (key literal VA `0x141CD8B38`);
3. passes the stored value string to CRT `atoi` at `0x1410591A5`;
4. compares the integer result with `0x22` (=34) at `0x141059287`;
5. returns the predicate result in AL at `0x1410592DA`.

If the key is absent, the lookup's default value is empty/zero and TypeID47 fails this pre-factory check. The descriptor loader skips that TypeID47 row before it calls factory `0x141059330`.

This gate is distinct from:
- Server's `ServerSettings.useCompetitionEvent` value used to select EventType34;
- the Type47 PartyType 148/149 gate read from Client manager `+0x9788`;
- raw2117 Schedule row ID / RoomKinds;
- later raw2169/raw2170 event-page requests.

## 3. Exact Server producer path and the existing fallback edge case

Current branch files:
- `AgentServer/AgentServer.Holders/ServerSettingHolder.cs`
- `AgentServer/AgentServer.Holders/LoginTrafficManager.cs`
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs`

Server startup `ServerSettingHolder.LoadServerSettingInfo()` does this in order:
1. `ReadSettingsFromDb()` loads `fdKey, fdValue, fdOnlyServerSetting` from `tblserversettinginfo`.
2. For profile R188607 only, it calls `EnsureClientVisibleRuntimeDefaultSetting("useCompetitionEvent", "34")`.
3. It calls `BuildClientSettingPacket()` to cache the Client-visible settings packet.
4. It then reads the in-memory list into ServerSettings through `LoadDBInfo()`.

The memory-only fallback helper has an important guard:
- if **any** explicit `useCompetitionEvent` row already exists, it returns false and does not alter that row;
- otherwise it appends `useCompetitionEvent=34` to the in-memory list with `OnlyServerSetting=false`;
- it does not write a persistent value to the shared DB.

The raw193 packet builder filters the list with:
`ServerSettingList.Where(w => !w.OnlyServerSetting)`.
It writes logical opcode1200, count, then key/value strings. The R188607 opcode manifest maps Client raw193 ↔ Server logical1200.

Therefore these cases differ:

| DB state at AgentServer startup | Current source behavior | TypeID47 raw193 gate consequence |
|---|---|---|
| No `useCompetitionEvent` row | R188607 memory-only Client-visible default 34 is added | Should be included in raw193 |
| Explicit row, `fdOnlyServerSetting=1` | Existing row suppresses fallback, then raw193 filters it out | Client has no key; TypeID47 predicate fails |
| Explicit row, Client-visible, value prefix not 34 | Existing row suppresses fallback and is transmitted unchanged | Client predicate fails |
| Explicit row, Client-visible, value parses to 34 | Existing row is transmitted unchanged | Passes this specific pre-factory predicate |

This is a proven source-level risk, **not proof that the user's active DB contains one of the failing rows**. The prior Server log `activeEventType=34` does not resolve it: that value is read from the same in-memory setting list, and can be 34 from either an explicit row or the memory-only fallback.

## 4. Existing runtime discriminator

The current login source already emits `TraceR188607Type47ServerSetting` before it submits `DBInit.GameServerSetting` to the Client.

Fields include:
- profile / connection / session;
- `key=useCompetitionEvent`;
- `state=Missing | ServerOnly | ClientVisible`;
- `source=R188607RuntimeDefault | DatabaseRow`;
- exact value;
- `fdOnlyServerSetting`;
- Client-visible setting count;
- logical1200 / expected raw193 / cached packet byte count.

The diagnostic describes the startup-loaded in-memory snapshot actually used to build the cached packet, not a fresh DB query. It is deliberately before the raw193 send call.

No uploaded log in the current inspection contained this marker, so no runtime state is asserted here.

## 5. Read-only DB diagnostic added

Added:
`database/diagnostics/G01_Type47_useCompetitionEvent_ClientVisibility_ReadOnly.sql`

It returns:
- whether the key exists;
- visibility bit;
- stored value;
- a MySQL numeric-prefix check against 34;
- a high-level likely raw193 gate state.

It performs SELECTs only. Do not change a row based solely on the SQL classification; first compare it with `TraceR188607Type47ServerSetting`, because the running process may be using an in-memory runtime default and cached packet.

## 6. Acceptance coverage added

Added:
`tools/tests/r188607_type47_use_competition_event_setting_acceptance.js`

Added the test to:
`.github/workflows/r187237-room-compat-build.yml`

GitHub-readback sources used:
- ServerSettingHolder blob `0e022b081786106fedf4dd20c94af9a8d372fd8b`
- LoginTrafficManager blob `f6e547e14dbef80ad01f483aa1922b6aa67506b2`
- R188607OpcodeTable blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`

The acceptance body was executed in a V8 harness against exact GitHub-readback source contents: **PASS 19/19**.
This is in-memory source acceptance only. It is not a native Node process from a checkout, GitHub Actions run, C# Release build, DB query, raw193 packet capture or live Client test.

## 7. Next decision — use one correlated login

The next useful runtime evidence is one login from the current R188607 AgentServer build. Preserve the exact line:

```
TraceR188607Type47ServerSetting ... key=useCompetitionEvent state=... source=... value=... fdOnlyServerSetting=... clientWireSettingCount=... logicalOpcode=1200 expectedRaw=193 packetBytes=...
```

Interpret it:
1. `ServerOnly`: this fully explains why the Client's TypeID47 lookup does not see the value. Inspect the SQL result and make an explicit, profile-safe correction only after review.
2. `ClientVisible` with value not parsing to 34: this fully explains the pre-factory rejection. Review the stored value and profile contract before changing it.
3. `ClientVisible`, value 34, source either `DatabaseRow` or `R188607RuntimeDefault`: this source-level gate should pass. Then verify the Client actually received raw193 and that Client singleton `+0x93D0) map-complete flag is set before the EventChannel child descriptor loader runs. If it does, continue to the separate selector-root/resource and descriptor-record gates rather than changing this setting.

A successful `TraceR188607Type47ServerSetting` line still proves only the cached settings snapshot and send call; it does not prove Client receive/parse. Keep that distinction explicit.

## 8. Other UI prerequisites remain distinct

The selector child root `gui\\lobby\\LobbyChannelDlgEvent.gui` must load successfully; a null root causes `0x1410620D0` to return before descriptor enumeration. TypeID47's pre-factory `useCompetitionEvent=34) predicate is another record-level gate.

The Stage GUI resource `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` and its numbered `Join_1`...`Join_10` action route to QuickJoin raw207. Do not conflate them with the raw2117 Schedule receiver's separate reward/status callback controls (`Win%d`, `Lose%d`, `Alarm`, `RewardBtn`).

No Server production code, DB row, raw2117 serializer, RoomKind, PartyType, schedule row ID, GUI resource or Client binary was changed in this pass. The raw2117 payload-hex diagnostic remains available as a secondary discriminator; no post-instrumentation live payload hex has been supplied yet.

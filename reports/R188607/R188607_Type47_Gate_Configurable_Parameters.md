# R188607 Type47 Event Channel Gate — Configurable Parameters and Provenance

- Target Client: R188607
- Client Research repository: Vaelith7K/TalesRunner-R188607-Server-Research
- Client Research revision: 9be91d63932e102f3f6e887f44d81dd665279d94
- Server repository: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237
- Server branch: work/r187237-room-inner-opcode-compat
- Server revision inspected: 0b08b8433a6502a8797b46f7b856b363f9bedbf4
- Scope: Type47 Event Channel activation gate and the persisted party fields that can write the Client gate value.
- Evidence level: static Client resource/disassembly report plus current Server source readback. No live DB row or live Client packet trace is included.

## 1. Client gate values

### Type47 activation comparison

**Client evidence:** R188607 binary static trace recorded in [R188607_Lobby_Event_Control_Separation_Type47.md](R188607_Lobby_Event_Control_Separation_Type47.md).

| Parameter | Raw value / expression | Unit / type | Confirmed meaning | Evidence limit |
|---|---:|---|---|---|
| Gate lower bound | 147 | Integer | Exclusive lower bound in Client comparison | Not a configured event schedule |
| Gate upper bound | 150 | Integer | Exclusive upper bound in Client comparison | Not a configured event schedule |
| Accepted values | 148, 149 | Integer | Values satisfying 147 < CNetClientManager+0x9788 < 150 | Does not establish which value a given account receives |
| Client manager field | +0x9788 | 16-bit field | Read by Type47 activation gate; LOGIN_OK parser and PartyUserInfo parser write this field | Final runtime writer depends on packet order |

Do not rewrite the comparison as an assumed single required value of 148. Both 148 and 149 satisfy the observed strict comparison.

### Event-channel resource entry

**Source:** `script/eventchannel/eventchannelgameroomui.data`  
**Repository revision:** `9be91d63932e102f3f6e887f44d81dd665279d94`  
**Blob SHA:** `59292289933525e04f2045dc4351014e89d68094`

Resource entry key `8`:

| Field | Exact value | Type / unit | Confirmed meaning | Caution |
|---|---:|---|---|---|
| TeamIndex1 | 148 | Integer | Team index configured for 2025 Atelier room UI | It is one resource value, not proof that every user's final manager field must be 148 |
| RoomTitle | เทลส์อาเตลิเยร์ | Text | Room title resource string | Presentation only |
| GuiFileName | gui3/2025_Atelier/gameroom/gameroom_2025_Atelier.gui | Resource path | Atelier room GUI | Does not define login packet layout |
| GuiFileNameTeam | gui3/2025_Atelier/gameroom/gameroom_2025_Atelier.gui | Resource path | Team GUI resource | Same path in this entry |
| SingleTeamCountRoomKind | 392,393,394,395,396,397,398,399,400 | Comma-separated IDs | Room-kind list attached to this resource entry | Individual gameplay semantics are not inferred here |

**Related catalogue source:** `script/eventchannellistinfo.txt`, same Research revision, blob SHA `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`. Exact row: `2025Atelier,45,47`. This identifies the 2025 Atelier catalogue row/order 45 and Event Channel type 47; do not confuse the catalogue order with TeamIndex1.

## 2. Server-side PartyType source

**Source:** `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`  
**Server revision:** `0b08b8433a6502a8797b46f7b856b363f9bedbf4`  
**Blob SHA:** `7d7d833fb94d0c4bd84ec191ab9993d611d5c521`

Method `TryLoadExistingParty` executes:

```sql
SELECT fdPartyType,
       IFNULL(fdSubPartyType,0) AS fdSubPartyType
FROM UserCompetitionEventPartyInfo
WHERE fdUserNum=@u
ORDER BY fdJoinDateTime DESC
LIMIT 1
```

| Field | Source | Unit / type | Confirmed use | Unknown |
|---|---|---|---|---|
| fdUserNum | UserCompetitionEventPartyInfo | Account key | Filters row to the account | DB constraints/index not inspected |
| fdPartyType | UserCompetitionEventPartyInfo | Integer | Copied into Account.PartyType and serialized as PartyType Int16 | Actual live values and whether they are 148/149 |
| fdSubPartyType | UserCompetitionEventPartyInfo | Integer, NULL normalized to 0 by query | Copied or resolved as sub-party type | Meaning of each sub-party value |
| fdJoinDateTime | UserCompetitionEventPartyInfo | Datetime | Latest row selected by descending order | Timezone, precision, tie-break behavior and nullability not inspected |

The code selects the latest row by `fdJoinDateTime DESC LIMIT 1`. It does not filter by a specific EventType or ClientProfile. Do not assume historical rows are interchangeable; the selected latest row is the current Server behavior and must be checked against the live schema/data before any behavior change.

If the returned sub-party value is non-positive, `EnsureDefaultSubParty` queries `EssenCompetitionEventSubParty` by `fdMainPartyType=@p ORDER BY fdSubPartyType LIMIT 1`. The actual lookup result and meaning of zero/negative values are not established by source alone.

## 3. Login packet ordering and Client writers

Server source `AgentServer/AgentServer.Holders/LoginTrafficManager.cs` (blob SHA `31bfe041b50a6889586c8a4d418dcb4b5ba4267d`) shows this order:

1. `CompetitionEventHandle.LoadPartyOntoAccount(currentAccount)`
2. `LoginUserInfo` (LOGIN_OK)
3. `CompetitionEventHandle.SendAlreadyJoinedAtLogin(Client,last)`

The PartyUserInfo serializer `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs` (blob SHA `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`) writes status Int32, PartyType Int16, then SubPartyType Int16. The R188607 Client trace says the PartyUserInfo receive parser writes PartyType to `CNetClientManager+0x9788`, the same field used by the Type47 gate.

Consequences:

- LOGIN_OK is not necessarily the final writer of +0x9788.
- A persisted PartyUserInfo replay can overwrite the field after LOGIN_OK.
- If no persisted party exists, current Server code sends no PartyUserInfo replay; the Client field then retains whichever prior writer populated it.
- Current static source does not prove that the replay packet is received before the user clicks EventChannelBtn.
- The R188607 diagnostic records the exact PartyType queued immediately before the replay send. It is instrumentation, not a packet or DB behavior change.

## 4. Configurable values versus derived state

| Value | Owner | Server-controlled? | Safe action |
|---|---|---|---|
| Gate bounds 147/150 | Client binary | No evidence of Server control | Preserve Client comparison; do not patch |
| TeamIndex1=148 | Client resource | No evidence of Server control | Preserve resource value; do not overwrite |
| fdPartyType | Persisted Server DB row | Yes, through existing party lifecycle/data | Observe actual live value; do not force 148/149 |
| fdSubPartyType | Persisted Server DB row / fallback lookup | Yes, through existing party lifecycle/data | Preserve existing resolution until semantics and live rows are verified |
| fdJoinDateTime ordering | Server query behavior | Yes, code-defined | Do not change selection policy without evidence |

## 5. Verification and outstanding evidence

Confirmed:
- Client Type47 gate accepts values 148 and 149 by strict comparison.
- Client resource entry 8 has TeamIndex1=148.
- Server loads persisted fdPartyType from UserCompetitionEventPartyInfo.
- Server login sequence sends PartyUserInfo after LOGIN_OK.
- PartyUserInfo serializes PartyType as the first Int16 after status.

Not confirmed:
- Actual live fdPartyType/fdSubPartyType values for the account being tested.
- Whether the R188607 login diagnostic reports 148 or 149.
- Whether PartyUserInfo reaches and updates the Client before EventChannelBtn is clicked.
- Exact LOGIN_OK source/offset that initially writes +0x9788.
- Live table schema, indexes, duplicate-row history and timezone semantics of fdJoinDateTime.

No field should be rewritten or defaulted to 148/149 to make the UI pass. Capture the actual login diagnostic and packet ordering first.

## 6. Cross-references

- Status and native Client call path: [R188607_Lobby_Event_Control_Separation_Type47.md](R188607_Lobby_Event_Control_Separation_Type47.md)
- Active task: [../../.ai/NEXT_TASKS.md](../../.ai/NEXT_TASKS.md), G01-001
- Regression guard: [../../tools/tests/r188607_type47_gate_source_order_acceptance.js](../../tools/tests/r188607_type47_gate_source_order_acceptance.js)


## 7. Database evidence availability boundary

The repository's `database/reference-dumps/README.md` (Server branch revision 8c7c39547a8e5806c59a6d61b4d75777c59a5656; blob SHA 10f6d59d7ca4dac782a01da5fadac1266ebee498) states that the supplied main `tr_game_db_utf8mb4.sql` is present only as a Git LFS pointer, not as SQL payload. Its LFS object SHA-256 is `0777dd38e1bfa7884d05abf82eb3d3a7f5f82439f265d2390d94b5e1d0a08076`, declared size 175,143,181 bytes. The supplied `20260923_tr_game_db_log_utf8mb4.sql` is a separate log database schema export with eight log-table definitions and no row data; it cannot establish `UserCompetitionEventPartyInfo` or `EssenCompetitionEventSubParty` schema/data. `20260923_make_db.sql` only creates the two databases.

Therefore the Server source query is confirmed, but table definition, indexes, row values, and procedure/runtime state remain unverified. Do not treat the LFS pointer metadata as DB schema evidence and do not use the log schema as a substitute. The active branch does not contain accessible SQL payload for the main game database.


## 8. 2026-12-22 — Exact login serialization and gate replay re-audit

This pass re-read the current branch source files, not only the earlier report excerpts:

- `AgentServer/AgentServer.Holders/LoginTrafficManager.cs`
- `AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs`
- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs`
- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`

### Exact execution order

The current login path is:

1. `CompetitionEventHandle.LoadPartyOntoAccount(currentAccount)`
2. `Client.SendAsync(new LoginUserInfo(...))`
3. `CompetitionEventHandle.SendAlreadyJoinedAtLogin(Client,last)`

The persisted party lookup therefore completes before LOGIN_OK is constructed, and the PartyUserInfo replay is queued after LOGIN_OK.

### LOGIN_OK versus PartyUserInfo payload provenance

The current `LoginUserInfo` constructor writes its LOGIN_OK fields explicitly. It does **not** serialize `User.PartyType` as a named/direct field; there is no `ns.Write(User.PartyType)` in this serializer. The packet contains several unrelated scalar fields and padding, including the documented zero byte/zero Int32 region around the former malformed HackAlarm slot. Do not treat those zero values as a deliberate Type47 PartyType assignment.

By contrast, `CompetitionEvent_PartyUserInfo` explicitly writes:

1. logical opcode `eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK`
2. status Int32 = 0
3. PartyType Int16
4. SubPartyType Int16
5. row count Int32
6. row data / trailing count fields

The login replay passes `account.PartyType` and the resolved sub-party value directly into this serializer. This is the concrete Server packet carrying the persisted PartyType value into the Client after LOGIN_OK.

### No-party and existing-party branches

`SendAlreadyJoinedAtLogin` has two distinct outcomes:

- If `account.PartyType <= 0`, it logs `partyUserInfoSent=false reason=no-persisted-party` for R188607 and returns without sending PartyUserInfo, RoomKindPlayerNum or SeasonChannelSchedule.
- If PartyType is positive, it resolves SubPartyType if needed, loads the party-user rows, logs the exact queued PartyType/SubPartyType, then sends PartyUserInfo followed by RoomKindPlayerNum and SeasonChannelSchedule.

This makes the no-persisted-party branch materially different from the existing-party branch. A user with no qualifying persisted party row does not receive the login replay that supplies the persisted PartyType. That is a confirmed source behavior; whether another Client packet has already populated +0x9788 for that account is still a separate Client/runtime question.

### Updated evidence boundary

- **Confirmed by current Server source:** the exact login call order, the explicit PartyType field in PartyUserInfo, and the early return/no-send behavior when PartyType is non-positive.
- **Confirmed by serializer readback:** LoginUserInfo does not directly write `User.PartyType`; do not describe the PartyType replay as a LOGIN_OK field.
- **Still unknown:** the live account's selected `UserCompetitionEventPartyInfo` row, its fdPartyType value, whether PartyUserInfo is received before the click, and the other Client-side writer(s) of manager +0x9788.
- **No production change made:** no PartyType was forced, no packet order was altered, and no DB row was inserted or updated. The current R188607 diagnostic remains observational only.

This finding narrows G01-001: the next decisive runtime evidence is the R188607 login diagnostic for the actual test account, correlated with the Client's PartyUserInfo receive and EventChannelBtn click. It does not justify changing LOGIN_OK or manufacturing a party row.

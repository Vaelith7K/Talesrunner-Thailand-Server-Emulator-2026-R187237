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
| usp_login `partyType` | `usp_login` result | Integer (read by GetShort) | Initial value assigned to `Account.PartyType` before Competition Event lookup | Actual live value / whether this stored value is 148 or 149 |
| fdUserNum | UserCompetitionEventPartyInfo | Account key | Filters row to the account | DB constraints/index not inspected |
| fdPartyType | UserCompetitionEventPartyInfo | Integer | Overrides Account.PartyType only when a row is returned and fdPartyType > 0; then serialized as PartyType Int16 | Actual live values and whether they are 148/149 |
| fdSubPartyType | UserCompetitionEventPartyInfo | Integer, NULL normalized to 0 by query | Copied or resolved as sub-party type | Meaning of each sub-party value |
| fdJoinDateTime | UserCompetitionEventPartyInfo | Datetime | Latest row selected by descending order | Timezone, precision, tie-break behavior and nullability not inspected |

The code selects the latest row by `fdJoinDateTime DESC LIMIT 1`. It does not filter by a specific EventType or ClientProfile. Do not assume historical rows are interchangeable; the selected latest row is the current Server behavior and must be checked against the live schema/data before any behavior change. Importantly, `LoginTrafficManager.RequestLogin` has already assigned `Account.PartyType` from `usp_login.partyType`. The Competition Event lookup is a conditional override, not the sole source: if no row is returned, the lookup fails, or the returned `fdPartyType` is non-positive, the current method leaves the `usp_login` value in `Account.PartyType` unchanged.

If the returned sub-party value is non-positive, `EnsureDefaultSubParty` queries `EssenCompetitionEventSubParty` by `fdMainPartyType=@p ORDER BY fdSubPartyType LIMIT 1`. The actual lookup result and meaning of zero/negative values are not established by source alone.

## 3. Login packet ordering and Client writers

Server source `AgentServer/AgentServer.Holders/LoginTrafficManager.cs` and `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs` establishes this sequence and provenance:

1. `RequestLogin` assigns `Account.PartyType` from the `usp_login` result field named `partyType`.
2. `LoadPartyOntoAccount` queries the latest `UserCompetitionEventPartyInfo` row. It overwrites the account value only when a row is returned with `fdPartyType > 0`. Otherwise the existing `usp_login.partyType` value is preserved.
3. `LoginUserInfo` (LOGIN_OK) is sent.
4. `SendAlreadyJoinedAtLogin` sends PartyUserInfo only when the effective `Account.PartyType > 0`; it does not send PartyUserInfo merely because a persisted row exists.

The PartyUserInfo serializer `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs` (blob SHA `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`) writes status Int32, PartyType Int16, then SubPartyType Int16. The R188607 Client parser writes the PartyType read from PartyUserInfo to `CNetClientManager+0x9788`, the same field used by the Type47 gate. The LOGIN_OK parser also reads a 16-bit value into that field; its exact correspondence to the current Server serializer's individual source field remains a separate byte-level mapping question.

Consequences:

- LOGIN_OK can populate +0x9788 before any PartyUserInfo replay.
- A PartyUserInfo replay can overwrite the field after LOGIN_OK.
- Absence of a `UserCompetitionEventPartyInfo` row does **not** alone prove that no PartyUserInfo replay is sent: a positive `usp_login.partyType` fallback still satisfies the current send condition.
- The replay is omitted only when the effective `Account.PartyType` is non-positive.
- Server source proves enqueue order, not that the Client has processed the replay before EventChannelBtn is clicked.
- The R188607-only diagnostic now records the initial `usp_login` value, lookup success/row status, whether the persisted value was applied, and the final effective PartyType. It is observational and does not change packet or DB behavior.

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
- `RequestLogin` initializes Account.PartyType from `usp_login.partyType`; a positive latest `UserCompetitionEventPartyInfo.fdPartyType` overrides it, otherwise the initial value is retained.
- Server sends PartyUserInfo after LOGIN_OK only when the effective Account.PartyType is positive.
- PartyUserInfo serializes PartyType as the first Int16 after status.
- R188607 trace records lookup success, row-found state, persisted value, whether it was applied, initial login value and final effective value.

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


## 9. 2026-12-22 — Login send-queue ordering and Event Channel activation discriminator

A further source pass followed the login call beyond the static order in LoginProcess into the actual ClientConnection actor and TCP write submission.

### Login request call chain

1. ClientConnection is an Akka ReceiveActor.
2. LoginHandle.Handle_LoginSuccess invokes LoginTrafficManager.LoginProcess(Client, last) synchronously from the ClientConnection receive path after the login/authentication checks.
3. LoginProcess loads persisted party state, then calls Client.SendAsync(new LoginUserInfo(...)), then calls SendAlreadyJoinedAtLogin(Client,last).
4. ClientConnection.SendAsync(NetPacket) serializes/encrypts the packet and submits Tcp.Write to its _connection actor via _connection.Tell(...).

### Ordering consequence

The LOGIN_OK and PartyUserInfo writes are submitted to the same TCP connection actor by the same ClientConnection receive actor, in the order of the two calls above. Akka's per-sender message ordering preserves that enqueue order for this sender/receiver pair, and TCP preserves byte-stream order after writes are accepted. Therefore, on the positive-party branch, PartyUserInfo is queued after LOGIN_OK; it is not merely a later source line whose order is unknown.

This establishes Server enqueue order, not proof that the Client has processed PartyUserInfo before a user clicks EventChannelBtn. A subsequent PartyJoin or another Client-side writer may still change CNetClientManager+0x9788; live click timing remains unverified.

### Event Channel activation discriminator

The Client Type47 activation method 0x14016CCC0 executes its local GUI activation/gate first. Only after the gate passes does it submit, in order:

1. raw 2169 — ItemCollection inner 2, Group 23, flag 0;
2. raw 2170 — TR Auction nested command 4 (GetAuctionInfo).

The raw 2170 R188607 capture adapter is already before the shared logical switch and logs the nested command. Therefore, an action-correlated raw2170 command-4 capture after EventChannelBtn is a concrete discriminator that the Type47 activation method passed its gate and reached its request stage. Absence of that capture alone is not proof of a gate failure: the click may not have reached the native selector, the session may not be logged in, or the packet may not have reached AgentServer.

The ItemCollection request has an existing response path: raw2169 → logical2177 → LobbyHandle.Handle_ItemCollectionProtocol; inner2/theme23 returns the existing theme-value ACK (nested inner5). The TR Auction request is currently captured without ACK. Its missing ACK can leave Auction state unavailable, but the static activation method constructs/activates the page before these asynchronous request/response interactions; no evidence yet proves that the absent Auction ACK is the cause of the entire Event page being blank.

### Keep the three scopes distinct

- Type47 parent activation: raw2169 Group23 + raw2170 command4.
- MissionBtn/LotteryBtn child initialization: raw2184 command0/arg0=0; this is not the parent page bootstrap.
- The seven eServer_EVENT_CHANNEL_* manifest requests: no outbound builder or Atelier control linkage has been proven; do not treat them as the Type47 bootstrap.

### Regression guard

Extended tools/tests/r188607_type47_gate_source_order_acceptance.js to assert that successful login enters LoginProcess from the ClientConnection receive path, ClientConnection is a ReceiveActor, and SendAsync submits encrypted packet writes to the same TCP connection actor. This is a static source assertion; it does not claim an executed build, a live packet delivery, or Client-side processing.

### Remaining evidence boundary

- Confirmed: LoginProcess call order; login request enters through ClientConnection's ReceiveActor; LOGIN_OK and PartyUserInfo are submitted in order to the same TCP connection actor; Type47 activation request order; raw2170 command4 is a gate-passed activation-stage discriminator.
- Still unknown: the actual PartyType/subparty values for the test account; whether another PartyJoin write occurs before the click; whether the Client processes the PartyUserInfo packet before the click; the exact runtime reason the user's page remains blank.
- No production packet, DB, opcode, mapping, or runtime behavior was changed. No Release build or live Client test is claimed.


## 10. 2026-12-22 — Corrected PartyType source precedence and provenance instrumentation

A re-read of the full login/account assignment path found a source precedence detail that the earlier report simplified too far:

- LoginTrafficManager.RequestLogin assigns User.PartyType from mySqlCommandHelper.GetShort("partyType") returned by usp_login.
- LoadPartyOntoAccount does not reset that value before attempting the UserCompetitionEventPartyInfo query.
- A latest persisted row overrides the account only if it exists and fdPartyType > 0.
- If the lookup returns no row, fails, or returns a non-positive PartyType, the pre-existing usp_login.partyType remains in Account.PartyType.
- SendAlreadyJoinedAtLogin is gated on the effective Account.PartyType > 0, not on whether a persisted row was found. Thus a positive usp_login.partyType fallback can still cause PartyUserInfo to be sent.

### R188607 diagnostic correction

The R188607-only trace now captures:
- initial usp_login.partyType;
- whether the persisted lookup succeeded;
- whether a persisted row was returned;
- returned persisted PartyType (when present);
- whether that persisted value was applied;
- final effective Account.PartyType;
- whether login PartyUserInfo was sent, and the reason if not.

The older log wording source=UserCompetitionEventPartyInfo and reason=no-persisted-party was over-specific and has been replaced. Positive PartyUserInfo send logs identify the value as the effective account value; the preceding resolution log identifies its actual source.

### Behavior boundary

This is source-provenance instrumentation only. The PartyType precedence, SQL selection, Account assignment, PartyUserInfo condition, serialized bytes, LOGIN_OK content, and packet ordering are unchanged. If the persisted lookup throws, the lookup-success field is false and the existing error log remains available; that condition is not mislabeled as a confirmed no-row result.

The source-order acceptance test was expanded to guard the usp_login fallback and persisted positive-override rule. It remains a static test; no build, CI run, live DB inspection, or Client login test is claimed.

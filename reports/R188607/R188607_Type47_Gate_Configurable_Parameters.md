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


## 8. 2026-12-22 — Login field alignment and effective PartyType provenance

The R188607 Client parser at `0x1407902C0` reads two bytes into `CNetClientManager+0x9788` at `0x140790660`. That field is the value used by the Type47 activation gate. A re-audit of the Server writer and the Client's variable-length CoupleInfo parser establishes the current byte source:

- Before reaching the gate-field read, the Client parses the CoupleInfo structure. The parser at `0x1407618A0` calls `0x1406BC330` for the name field; that helper reads a UInt16 byte length and then exactly that many bytes.
- Server `LoginUserInfo.WriteCoupleBlockThenRelay` writes `MateName` with `WriteAnsiFixed_intSize`, which writes the encoded byte length and the corresponding `TRAnsi.Encoding` bytes. Therefore the later gate-field location moves with the encoded MateName byte length; it is not a globally fixed absolute offset for every account.
- Immediately after the relay block, current Server `LoginUserInfo` writes `2018008620`, Int32 zero, Boolean true, Int32 zero, Byte zero, then two more Int32 zeros and `nowMs`.
- At the Client read position for `+0x9788`, the current Server slot is the final byte of the Int32 zero following the Boolean true plus the next Byte zero. The resulting UInt16 is zero. LOGIN_OK does not serialize `Account.PartyType` into this field.
- The Client's next read is an eight-byte guard. The Server provides this as the following two Int32 zero writes. Keep these zeros unchanged; this is the field previously associated with the HackAlarm popup guard.

### Effective PartyType source precedence

1. `RequestLogin` assigns `Account.PartyType` from the `usp_login` result field `partyType`.
2. `LoadPartyOntoAccount` queries the latest `UserCompetitionEventPartyInfo` row and overrides the account only when a row is found and `fdPartyType > 0`.
3. No row, lookup failure, or non-positive persisted PartyType preserves the value from `usp_login.partyType`.
4. `SendAlreadyJoinedAtLogin` sends PartyUserInfo when the effective `Account.PartyType > 0`. A positive `usp_login` fallback therefore still triggers PartyUserInfo even when no persisted party row exists.
5. PartyUserInfo writes status Int32=0, PartyType Int16, SubPartyType Int16. The Client parser writes PartyType into `+0x9788` only when status is zero.

LOGIN_OK and login-time PartyUserInfo are enqueued to the same TCP connection actor in call order. This proves Server submission order, not when the Client processes the later packet relative to a user click. The R188607-only resolution diagnostic records the initial login value, lookup success, row-found state, persisted value, whether it was applied, final effective value and source. No PartyType, packet byte, or DB row was forced or changed.

## 9. 2026-12-22 — Login send-queue ordering and Event Channel activation discriminator

A further source pass followed the login call beyond the static order in LoginProcess into the actual ClientConnection actor and TCP write submission.

### Login request call chain

1. ClientConnection is an Akka ReceiveActor.
2. LoginHandle.Handle_LoginSuccess invokes LoginTrafficManager.LoginProcess(Client, last) synchronously from the ClientConnection receive path after the login/authentication checks.
3. LoginProcess starts with usp_login.partyType, applies a positive latest persisted PartyType override if present, then calls Client.SendAsync(new LoginUserInfo(...)) and SendAlreadyJoinedAtLogin(Client,last).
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

## 11. 2026-12-22 — Client Type47 gate comparator and confirmed writer inventory

The SHA-256-verified R188607 executable (`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`) was re-disassembled around the gate and direct field destinations.

### Actual PartyType comparator and bounds

- Type47 activation method `0x14016CCC0` calls `0x140D3F510` at callsite `0x14016CCDF`.
- `0x140D3F510` resolves the `CNetClientManager` object through `0x14003B050`, reads the UInt16 at manager `+0x9788`, and compares it with the dialog object's bounds at `+0x1EC` and `+0x1EE`.
- The lower comparison at `0x140D3F57E` rejects values `<= lower`; the upper comparison at `0x140D3F58B` rejects values `>= upper`.
- Atelier dialog constructor `0x14016BB50` stores packed DWORD `0x00960093` at object `+0x1EC` (`0x14016BDB6`). In little-endian field order this is lower UInt16 `147` and upper UInt16 `150`. The only passing values are therefore `148` and `149`.
- After this comparison, caller `0x14016CCC0` invokes the virtual method at vtable `+0x18` (`0x14016CCEA`). Its inspected target `0x140D3FFF0` checks a separate flag through object `+0x30` and bit 1 of the DWORD at `+0x18`; it is not the PartyType comparator.

**Correction:** earlier wording that attributed the PartyType comparison to `0x140D3FFF0` is withdrawn. The actual comparator is `0x140D3F510`; `0x140D3FFF0` is a separate follow-on flag check.

### Confirmed Client writers of manager `+0x9788`

| Packet / lifecycle point | Client code | Write destination | Condition / meaning |
|---|---:|---|---|
| Manager construction | `0x1406C61A0`, store at `0x1406C6513` | DWORD zero to `+0x9788` | Initializes the field to zero |
| LOGIN_OK | parser `0x1407902C0`, read at `0x140790660` | UInt16 to `+0x9788` | Current Server LoginUserInfo layout supplies zero at this slot |
| Competition Event PartyUserInfo ACK | parser `0x14079CC00`, read at `0x14079CC4D` | UInt16 to `+0x9788`; next UInt16 to `+0x978A` | Only after status Int32 equals zero |
| Competition Event PartyJoin ACK | parser `0x14079D460`, read at `0x14079D4C2` | UInt16 to `+0x9788`; next UInt16 to `+0x978A` | Only after result/status Int32 equals zero |

The Client packet readers are calls to `0x1402DF230`; the LEA destinations above establish the manager-field writes. This inventory identifies the confirmed packet/lifecycle writers relevant to the current login and Competition Event flow. It does not claim there cannot be other writes outside the inspected packet paths.

### Server send paths now traced for runtime correlation

The R188607-only `TraceR188607Type47GateWrite` diagnostic records user, packet source, PartyType and SubPartyType immediately before each confirmed Server send that can write the Client field:

- `Login_PartyUserInfo_ACK` — login replay after LOGIN_OK.
- `PartyJoin_ACK` — successful first-join response; the Client PartyJoin parser writes PartyType before the subsequent PartyUserInfo packet.
- `PartyJoin_PartyUserInfo_ACK` — follow-up after successful first join.
- `PartyJoin_alreadyJoined_PartyUserInfo_ACK` — repeat join when an existing party row is found.
- `Handle_PartyUserInfo_REQ` — response to an explicit PartyUserInfo request.

The trace helper is guarded by `ProfileId=R188607`. It does not change packet values, order, database state, or the shared opcode table. The next runtime check must correlate these send-site logs with the same session's raw2170 command4 capture after EventChannelBtn. A command4 capture establishes that the PartyType gate passed and activation reached its request stage; no capture alone remains ambiguous.

### Remaining runtime dependency

The resource `TeamIndex1=148` is a Client configuration value, not proof that `usp_login.partyType` or the latest persisted `fdPartyType` equals 148/149. The main game DB dump remains an unavailable Git LFS payload; no live schema or row has been inspected. Do not force either value. Verify the emitted PartyType writer sequence and the raw2170 command4 result in the actual R188607 session.


## 12. 2026-12-22 — Type47 selector key and two-stage activation gate

The R188607 executable was rechecked around the native EventChannel selector and activation method. This closes two distinctions that matter to the blank Event page diagnosis: catalogue order is not Event Channel type, and the PartyType comparison is not the only activation guard.

### Catalogue order versus Event Channel type

Research resource script/eventchannellistinfo.txt (blob dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6) contains three fields: control/resource name, catalogue order and Event Channel type.

| Name | Catalogue order | Event Channel type |
|---|---:|---:|
| 2025AnimalVillage | 43 | 45 |
| 2025Conan | 44 | 46 |
| 2025Atelier | 45 | **47** |

Thus 45 is the Atelier catalogue order; **47 is the native Event Channel type key**. Parent PPVer2 ActiveIndex=3 is a separate resource selector.

### Native EventChannelBtn → type-47 selector branch

- The native Lobby dispatcher matches EventChannelBtn at 0x141242FC5 and proceeds into selector population through 0x1410620D0.
- In that routine, the selected record's type DWORD is loaded from record offset +0x40 at 0x1410625C3, then passed in EDX to 0x141059540 at 0x141062651.
- The 0x141059540 type-dispatch table was read directly from the executable. Type 47 resolves to branch 0x141059CD0; types 45 and 46 resolve to default branch 0x141059DFA. This confirms that Atelier's special selection branch is keyed by type 47, not catalogue order 45.
- The type-47 branch validates the global UI/event context pointer at manager +0x6678, resolves selector state keyed by 47, updates the localized control text/state, and sets Lobby state [object+0xF40]=9 at 0x141059DDF. This is a local UI selection/state route, not a packet sender.
- The same selector setup routine also calls the type-keyed object factory router 0x141059330 for its row/object records. Its dispatch table maps key 47 to 0x14105941E, which calls 0x14105ACA0; that allocates/initializes a 0x308-byte object and invokes CTRWinterChannel2025Dlg constructor 0x14016BB50, then registers it under manager key 0x80000. The factory table's type47 route is separate from the catalogue order field 45.

### Activation has two independent local guards

The R188607 Type47 activation method is 0x14016CCC0:

1. **PartyType range guard:** it calls 0x140D3F510, which reads CNetClientManager+0x9788 and requires strict lower/upper bounds 147 and 150. Only 148 or 149 pass.
2. **Loaded UI-root flag guard:** after the comparator returns, the activation method calls virtual +0x18 at 0x14016CCEA. Its concrete target 0x140D3FFF0 reads the UI-root pointer at [dialog+0x30]; it returns false if null, otherwise returns bit 1 of the DWORD at [UIRoot+0x18]. If this check returns false, the caller does not reach success continuation 0x14016CD22. It checks fallback object [dialog+0x58], then [fallback+0x10] and bit 1 on that nested object's +0x18 field; depending on fallback state it either invokes virtual +0x10 to deactivate or exits through the epilogue. Do not describe every false result as the same deactivate call.

The flag's exact business name is not established. Two Client UI-tree traversal routines set this same bit: 0x14081BB70 performs OR DWORD PTR [rdi+0x18],2; 0x14081BE2F performs OR DWORD PTR [rbx+0x18],2. Their surrounding code traverses nested UI child lists and compares child/parent rectangles before setting the flag. Those other stores set the same bit on UI nodes after rectangle comparisons, but they do not prove the meaning of bit 1 on this specific root object [dialog+0x30]. The exact meaning of this root-state bit remains unknown. Do not call it layout-ready, an ACK, a Server setting, or a missing resource without stronger evidence.

### Stronger meaning of raw2170 command-4

The Type47 activation method reaches its two outbound requests only after both local guards succeed. It then sends:

1. raw2169 — ItemCollection inner 2 / Group 23 / flag 0;
2. raw2170 — TR Auction command 4 / GetAuctionInfo.

A raw2170 command-4 capture on the same connection is therefore evidence that both the PartyType guard and the second UI-root flag guard passed and that activation reached its request stage. A missing command-4 capture remains ambiguous (selector click/transition, login/session state, either guard, or transport), so absence alone does not identify the failing condition.

### Same-connection diagnostic correlation

The Server's R188607-only PartyType resolution/writer logs and raw2170/raw2184 capture logs now include ConnectionId and connection Session. This lets login source resolution, all PartyUserInfo/PartyJoin writers, parent activation's raw2170 command4 and subsequent Mission child raw2184 requests be joined to the same connection rather than guessed from user number alone. This is instrumentation only: PartyType values, packet bytes, response behavior and DB rows are unchanged.

### Verification boundary

- **Confirmed:** exact three-column catalogue row; Type47 native dispatch branch; type-47 selector state transition; type-keyed factory table's Type47 constructor route; PartyType comparator; separate second UI-root predicate; and the activation request pair after both predicates.
- **Strongly supported, not fully named:** bit 1 is a UI-child/layout processing marker because layout/tree routines set it after child geometry processing. Exact owner/object association to the activation's [dialog+0x30] remains open.
- **Not performed:** local Release build, GitHub Actions run, live DB query, or live Client/Server click test. No shared opcode mapping or gameplay response behavior was changed.


## 13. 2026-12-22 — Exact Atelier root-GUI load path and activation fallback

A further disassembly traced the first local guard into the actual root-GUI loader, then checked the resources referenced by that GUI. This distinguishes a PartyType rejection from a Client-side GUI-load failure and corrects the earlier oversimplified description of the second guard's false branch.

### Constructor stores the full root GUI filename

The Type47 constructor 0x14016BB50 writes the exact resource path at VA 0x141CD99D8, length 0x2E, into dialog string field +0x1C8:

gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui

The same constructor stores packed PartyType bounds 0x00960093 at +0x1EC. The path is not inferred from a nearby GUI name: the constructor passes this exact string and exact length to its string writer at 0x14016BD93.

### PartyType pass -> CTRUserInterface::loadGUI

In 0x140D3F510, after the strict PartyType range comparison succeeds, the Client calls 0x1413E1CA0 at 0x140D3F5AC. This function contains the exact diagnostic string CTRUserInterface::loadGUI failed! %s at 0x141F1B0A8 and the related loader messages : no controls. and : not a dialog. Its returned root pointer is written to [dialog+0x30] at 0x140D3F5B1.

The failure/success split is explicit:

- If the PartyType comparison fails, 0x140D3F510 returns before calling loadGUI.
- If loadGUI returns null, 0x140D3F510 branches to its early return at 0x140D3F5B8 -> 0x140D3FC5F; the root-child initialization does not run.
- If a root pointer is returned, the Client stores it at dialog +0x30, writes [UIRoot+0x208]=[dialog+0x18], sets the root rectangle, and then performs child-control lookups and setup.

This creates a useful distinction for a Client log: no loadGUI attempt after a failed PartyType comparison is different from an explicit CTRUserInterface::loadGUI failed! diagnostic after PartyType has passed.

### Root layout and child-control setup

After the root pointer is stored, the code calls rectangle helper 0x1400E90F0 at 0x140D3F5C7. That helper calls 0x1416D82D0, which updates the root rectangle and recursively propagates geometry through child objects (0x14002FB00); it then invokes the root object's virtual +0x110 callback. The inspected body of 0x1416D82D0 does not directly set bit 1 of [UIRoot+0x18].

The Type47 initializer next performs named child lookups on the loaded GUI, including TeamGauge, Sylinder, SelectMode, EventMatchTime and TeamName, through the Client's GUI-child lookup helpers. The corresponding lookups are conditional: if a child lookup or its companion dialog pointer is null, that optional binding block is skipped. Their absence cannot be declared the root-load failure without further evidence.

### Research resource comparison

The referenced root GUI exists in Research revision 9be91d63932e102f3f6e887f44f81dd665279d94:

- Root: gui3/2025_atelier/lobby/2025_atelier_lobby.gui, blob 5282d6ebec169a4de6b76452642d3c81837b2216.
- The root contains Sylinder and SelectMode control names and references gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui and gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui.
- Those child GUI resources are present in the same Research tree (blobs 78d0867e7c3b1492b8a81325bb0159a7675cb177 and e753f98f9fe5a4f1c8c0e88cbe96a884b562ab99).
- TeamGauge, EventMatchTime and TeamName were not found as printable ASCII names in the root or those two child GUI blobs. Because the Client guards each optional lookup before invoking its callback, this absence is not proof of a broken root GUI. It remains a name/resource cross-check, not an installed-Client file check.

The common gui/Total/1024_BaseFrame02.png dependency remains absent from the Research snapshot, as recorded in the GUI dependency audit. That absence still does not establish that the installed Client lacks the shared asset.

### Corrected interpretation of the second guard

0x140D3FFF0 returns false when [dialog+0x30] is null or bit 1 of [UIRoot+0x18] is clear. In 0x14016CCC0, a true return reaches the activation continuation at 0x14016CD22. A false return enters an alternate branch that checks [dialog+0x58], [fallback+0x10] and that fallback object's bit 1; depending on that fallback state it either calls virtual +0x10 to deactivate or simply leaves through the epilogue. Neither false-return branch reaches 0x14016CD22 or sends the raw2169/raw2170 activation pair.

Other Client traversal code (0x14081BB70 and 0x14081BE2F) sets bit 1 on UI nodes after rectangle comparisons, but the identity between those nodes and this root object remains unproven. Therefore the bit is recorded as an unnamed UI-root state flag, not definitively as a layout-ready or visibility flag.

### Diagnostic consequence

A same-connection raw2170 command4 capture now has a more precise interpretation: it proves the PartyType range passed, CTRUserInterface::loadGUI returned a non-null root, the second root-state predicate returned true, and activation reached the request stage. If the capture is absent, server-side logs alone still cannot distinguish a PartyType rejection from a root load failure, an unset root flag, an untriggered native selector, or transport loss.

No Client resource, Server gameplay behavior, PartyType value, DB row, packet body, ACK or opcode mapping was changed. No Release build, Actions run or live Client test is claimed.


## 14. 2026-12-22 — UI-root bit provenance cross-check against full Client .text

The second activation predicate reads bit 1 (mask 0x2) from the DWORD at [UIRoot+0x18]. A full disassembly scan of the supplied R188607 executable .text was used to avoid assigning a meaning from one local code snippet.

### Exact direct set sites found

The scan for x86-64 OR-immediate instructions that set mask 0x2 at displacement +0x18 found exactly two sites in .text:

| Instruction VA | Containing function range from .pdata | Operation |
|---|---|---|
| 0x14081BB70 | 0x14081B91A–0x14081BBCE | OR DWORD PTR [rdi+0x18], 0x2 |
| 0x14081BE2F | 0x14081BCAC–0x14081BE70 | OR DWORD PTR [rbx+0x18], 0x2 |

Both containing functions iterate UI child/node collections and compare rectangle coordinates using floating-point comparisons before reaching the bit update. The second routine clears bit 0 and sets bit 1 after the geometry-condition branch. This establishes the context of these setters, but not the identity of rdi/rbx with the root object stored at Type47 dialog +0x30.

### Do not conflate the two flag masks

The geometry helper 0x1416D82D0 starts by testing bit mask 0x100 at [object+0x18]. That is distinct from the 0x2 mask read by Type47 activation's 0x140D3FFF0. The helper updates rectangle coordinates and child geometry, then calls virtual +0x110; its own body contains no direct OR that sets bit 0x2.

The Type47 root initializer 0x140D3F510 calls 0x1400E90F0 -> 0x1416D82D0 after storing the non-null GUI root pointer, and then performs guarded control lookups. No direct write to [UIRoot+0x18] bit 0x2 was found in that Type47 initializer.

A broader scan found many tests of bit 0x2 on UI objects across the Client, confirming that the mask is a generic UI object-state bit rather than evidence of a Server-configurable setting. The two direct OR sites above are not enough to call the Type47 root flag "layout-ready", "visible", or "loaded".

### Current conclusion

- **Confirmed:** Type47 activation checks root pointer non-null and bit mask 0x2 at root +0x18.
- **Confirmed:** 0x1416D82D0 tests a different mask (0x100) and does not directly set mask 0x2.
- **Confirmed:** the full .text scan found two direct OR-immediate set sites for mask 0x2 at object +0x18; both are in UI-node geometry/rectangle processing routines.
- **Not proven:** that either setter receives the exact root object at dialog +0x30, or that bit 0x2 has the same semantic meaning in every class using offset +0x18.

This narrows the Client-side trace but does not support a Server-side flag patch. Keep the flag unnamed until the dynamic object/vtable path identifies the exact setter for the loaded Atelier root. No Server packet, DB state, resource file, PartyType value or opcode mapping was changed.


## 15. 2026-12-22 — Trace the bit-0x2 setters into the UI update path

The supplied Client executable was rematerialized from Library and rechecked by SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4 (50,590,720 bytes). This is a static disassembly trace, not a live runtime observation.

### Setter 0x14081BB70

The containing routine begins at 0x14081B91A. It obtains a UI object collection, walks the linked child list, and for each eligible child invokes virtual +0x1A8. It then checks state bits at child +0x18 and performs rectangle comparisons between the child rectangle fields (+0x10..+0x24) and another rectangle object (+0x20..+0x34). The in-bounds path clears bit 0 and sets bit 1 at child +0x18; the out-of-bounds path invokes two helper/callback functions before the same final bit update. This is conditional geometry/state processing, not a simple set-loaded operation.

### Setter 0x14081BE2F

The second containing routine begins at 0x14081BBD0. It walks a linked list of UI child objects and conditionally calls their virtual +0x20. It then walks the manager object's +0xE0 collection, calls each eligible object's virtual +0x1A8, checks bits 0 and 1 at +0x18, obtains a child rectangle through virtual +0x20 on a nested +0xB50 object, and compares the full rectangle edges. Its geometry branch invokes callbacks at 0x1419EF9B0 and 0x1400375A0. It clears bit 0 and sets bit 1 at +0x18 for the current object at 0x14081BE2B and 0x14081BE2F.

The second routine is called by 0x140ADE1A0 at 0x140ADE227. That caller is part of a broader UI-manager update sequence: it iterates registered UI objects, calls their virtual update methods, invokes 0x14081B250, then invokes 0x14081C440, and finally invokes 0x14081BBD0 before processing additional UI state. This establishes a concrete caller for the setter, but does not prove that the Type47 loaded root is a member of the manager collection.

### Relationship to Type47 root setup

Type47 0x140D3F510 calls 0x1400E90F0 after loadGUI returns. 0x1400E90F0 calls 0x1416D82D0, which updates rectangle coordinates and recursively propagates them through the root's child collection, then calls the root object's virtual +0x110. The rectangle helper's mask check is 0x100, not 0x2, and it does not itself set bit 0x2.

The root initializer subsequently performs child lookups and invokes other root virtual methods (including slots +0x88 and +0x1F0). It does not directly set root +0x18 bit 0x2. The dynamic target of root virtual +0x110 and the exact registration point that would place this loaded root into the UI-manager collection remain to be identified.

### Updated interpretation

There is now a plausible sequencing dependency: the root's second predicate checks a bit that is set by UI-node rectangle/state processing elsewhere, and one setter is reached from the UI-manager update path. If Type47 activation runs before the relevant UI-manager update has processed this exact root, the second guard could be false despite a non-null root GUI. This is a hypothesis, not a confirmed root cause: the current disassembly has not proven that the Type47 root is the object passed through either setter, nor the order between manager registration/update and activation for a real session.

The next static target is the root's virtual +0x110 implementation and the Type47 root registration call path. A live Client log or breakpoint trace would still be required to establish whether the manager update reaches this exact root before the predicate.

No Server production code, PartyType, DB row, packet body, opcode mapping, Client resource, or GUI binary was changed. No Release build, CI run, or live Client test is claimed.

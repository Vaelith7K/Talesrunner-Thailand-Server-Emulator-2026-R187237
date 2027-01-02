# G01 R188607 Atelier — SeasonSchedule row selection and Join-state contract

Date: 2027-01-02 (Asia/Bangkok)
Target Client: R188607
Client binary: `trgame_unpacked(1).exe`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`

## Scope

This pass follows only Client data predicates that determine whether local Atelier Join records receive their Server-backed status update. It does not investigate GUI rendering, resource integrity, or Client modifications.

## 1. Client Schedule row parser and layout

R188607 Schedule ACK is raw2117 / logical2125. Client parser `0x1407B3180` reads a count followed by 0x68-byte logical rows. Each row is read in this order:

1. Int32 row ID;
2. string #1;
3. string #2;
4. string #3;
5. the parsed row ID is retained at row offset `+0x60`.

The important identity field is the Int32 row ID, not the vector index or the order in which rows appear.

## 2. Client joins raw381 to a Schedule row by exact row ID

R188607 raw381 / logical546 is `eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK`. Its direct parser `0x140762200` has no result/status preamble. It reads three Int32 fields before the time bounds; the first Int32 is stored at `CNetClientManager+0x9700`, the time bounds are stored at `+0x9708` and `+0x9710`.

SelectMode status updater `0x140D4EA20` reads the first DWORD from `CNetClientManager+0x9700`, walks the parsed Schedule vector at `0x142A98470`, and compares that DWORD to each row's Int32 at `row+0x60`. If no row matches, it returns without calling the per-row updater. On a match, it calls `0x140D50DD0` with string #2 from that row.

Before this change the active Server code sent raw381 header field 1 as `0`, while the active raw2117 row emitted by `SEASON_CHANNEL_SCHEDULE_ACK` had ID `1`. The Client's equality check therefore found no corresponding row; the Schedule data could be present on the wire yet the per-stage updater would not be invoked.

## 3. String #2 is the RoomKind status-token list

At `0x140D50DD0`, Client splits its first string argument (the Schedule row's string #2) on comma using delimiter `0x2C` and retains the resulting token vector.

During per-record status processing it formats a plain numeric string from the selected local room record's RoomKind value (`[rbx+0x40]`) and searches for that string in the token vector via `0x1401D3F20`. If the numeric RoomKind token is absent, the corresponding status-processing path branches to cleanup and skips the remaining update for that record.

Therefore string #2 must include the numeric RoomKind tokens being advertised, e.g. `392,393,394,395,396,397,398,399,400,402`. It is not an EndDate string.

### Important MapImg distinction

The same Client method also resolves controls named `MapImg{}`. Its suffix is derived from the local Join control's numeric suffix, and the complete Atelier SelectMode resource contains `MapImg1` through `MapImg10`. These are per-button control names and are distinct from the RoomKind numeric token searched in the Schedule list.

Consequently `MapImg392` is not the correct token for RoomKind 392. An earlier tentative interpretation of the MapImg key as `MapImg{RoomKindID}` was rechecked against the disassembly and the Research SelectMode resource and is withdrawn. The current Server serializer does not synthesize MapImg-prefixed tokens.

## 4. Previous Server mismatch

Current pre-change R188607 row serializer emitted:

`rowId, Start, End, Kinds`

Client's per-stage consumer selects string #2, so it received EndDate instead of the numeric RoomKind CSV. In addition, the raw381 header key was hardcoded to zero instead of matching the Schedule row ID.

These are two independently demonstrated contract mismatches on the status-update path:

- raw381 row-selection key: `0` versus Schedule row ID `1`;
- raw2117 string #2: EndDate versus the numeric RoomKind token list.

## 5. Server changes committed

### Shared row identity

`SEASON_CHANNEL_SCHEDULE_ACK.GetR188607PrimaryRowId()` resolves the first row ID from the same `LoadOverride()` source used by the Schedule serializer, or the same default row ID `1` when no valid override exists.

The R188607 overload of `CompetitionEvent_NextGameInfo` now accepts `scheduleRowId` and writes it as the first raw381 Int32. `LoginTrafficManager.SendR188607ScheduleInfo` obtains the ID through the helper, passes it into the raw381 constructor, and logs the selected ID. The existing DateTime overload and legacy one-argument constructor remain available.

### R188607 Schedule string order

For R188607 only, the Schedule row writer now emits:

`rowId, Start, numeric RoomKind CSV, End`

Other profiles retain their existing `rowId, Start, End, Kinds` order. The R188607 RoomKind values are preserved as numeric tokens without a MapImg transformation.

## 6. Verification performed

GitHub current-branch readback was performed after the changes. Fourteen focused source assertions passed for:

- same-source raw2117 primary row ID lookup and raw381 first-DWORD emission;
- use of that same ID by `SendR188607ScheduleInfo`;
- R188607 row string order and preservation of the legacy order;
- preservation of numeric RoomKind CSV in string #2;
- removal of the invalid `MapImg{RoomKindID}` transform;
- retained legacy constructors and the corrected acceptance-test source.

These are source/readback assertions only. The committed JavaScript acceptance test has not been executed in a repository checkout. No C# Release build, AgentServer restart, raw2117/raw381 runtime capture, or Client retest is claimed.

## 7. Remaining proof boundary

- The Client's exact raw381 row-ID equality and numeric RoomKind token check are established from the SHA-verified executable.
- The Server now supplies matching ID values and puts the RoomKind CSV in the field consumed by this path.
- `MapImg1`–`MapImg10` are local control names. They must not be rewritten as RoomKind IDs. Other per-control state toggles are separate from the proven numeric RoomKind list membership check and are not assigned new Server tokens here.
- The third Schedule string is now the existing Server row's End value. No broader claim is made about every consumer of that third string.
- No DB rows, event settings, RoomKindInfo, PlayerCount, MapInfo, Client executable, or resources were changed.

## 8. Next runtime confirmation

After a Release build and AgentServer restart, inspect the same-session logs:

- `R188607_NEXT_GAMEINFO ... scheduleRowId=1 ...` (or the actual first override row ID);
- `SeasonChannelSchedule row id=1 ... roomKinds=392,393,...,402 ...`;
- the outgoing raw381 logical payload first DWORD;
- the outgoing raw2117 row's second string decoded as the numeric RoomKind CSV, not EndDate.

Only after confirming those values should the next live observation decide whether the remaining Join status predicates need additional Server data. Do not alter the existing PlayerCount test values or insert speculative RoomKind/MapInfo metadata. The seven missing Atelier MapInfo records remain a later gameplay/GoalIn safety boundary.
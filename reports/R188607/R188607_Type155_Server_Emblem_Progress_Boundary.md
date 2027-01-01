# R188607 Type155 — Server Emblem and Mission Persistence Boundary

- Target: R188607
- Branch: `work/r187237-room-inner-opcode-compat`
- Nature: read-only inspection of current Server source and resource evidence.
- No Production source, opcode mapping, SQL, migration, runtime configuration or DB changed.

## 1. Existing Emblem request paths

Current R188607 profile mapping and Server source establish these separate paths:

| Client raw | Logical | Existing Server route | Current behavior |
|---:|---:|---|---|
| 48 | 110 | `UnknownHandle.Handle_FF6802` | Sends `UnknownPacket13`, a fixed 20-byte payload; no user-specific query is performed in this handler |
| 146 | 1615 | `UnknownHandle.Handle_FF6602` | Sends `UnknownPacket12`, containing one zero Int32 |
| 1366 | 995 | `Mission.Handle_AcquireEmblem` | Reads one Int32 emblem number, calls `usp_emblem_AcquireEmblem`, and sends the existing acquisition ACK only when the returned `ret` is zero |

The corresponding TX profile rows are:

- Logical 254 → Client raw 939: `EMBLEM_USER_INFO_LIST_ACK`.
- Logical 567 → Client raw 1056: `EMBLEM_EVENT_LIST_ACK`.
- Logical 1021 → Client raw 1648: `EMBLEM_ACQUIRE_ACK`.

The fixed `UnknownPacket13` body is `010000002900000001000000E03700000100009F`; the fixed `UnknownPacket12` body is a single zero Int32. Neither handler reads a user Emblem state table or constructs a result from per-user ownership.

## 2. Existing acquisition mutation

Checked-in `AgentServer/AgentServer.Packet/Mission.cs` confirms:

- `Handle_AcquireEmblem` reads `emblemNum` as one little-endian Int32.
- `emblem_AcquireEmblem` calls stored procedure `usp_emblem_AcquireEmblem` with `userNum`, `emblemNum`, and `rankResult=true`.
- It expects one returned row with `ret=0` to report success.
- `AcquireEmblem_ACK` writes the requested emblem number followed by three hard-coded Int32 values of 1.

This confirms a legacy acquisition write boundary only. The stored procedure body, transaction semantics, duplicate-claim protection, table ownership and relationship to the Client's Type155 predicate are not present in the checked-in repository source. The ACK's three constants must not be interpreted as verified progress fields.

## 3. Generic mission progress update boundary

The checked-in `Mission.Handle_UpdateMission` reads:

1. mission kind (Int32),
2. mission number (Int32),
3. condition count (Int32),
4. repeated condition-number / achieved-point Int32 pairs.

It checks that each submitted condition number belongs to the mission's loaded `EssenMissionConditionGroup` definitions, then delegates to `MissionHolder.UpdateByCondition`.

For `kind == 15`, `MissionHolder.UpdateByCondition` writes the supplied achieved-point values through `mission_ConditionUpdateAchievedPoints`, except for the existing Type154 special case. Type154 is recomputed from the authoritative Individual Game Record distance and fails closed if that source cannot be read. There is no corresponding Type155-specific server-side recomputation in the inspected implementation.

**Important qualification:** this is a confirmed source behavior for the generic kind-15 update path. It is not yet proven that Helper Mission 23769 / Condition 62333 is loaded as kind 15 into `User.Mission.MissionInfo` on the active database. The source also rejects the update if the requested mission is absent from that per-user mission collection or its kind does not match.

Therefore, if Type155 mission 23769 is submitted through kind 15 and is present in the user's mission collection, the current generic path does not independently recompute the Type155 predicate; it persists the client-supplied value. Do not treat this as secure authoritative progress.

## 4. Relationship to the Client Type155 evaluator

The Client resource identifies mission 23769, group 13360, condition 62333, type 155, operator 2, and objective text `칭호 %d개 획득` (“Acquire %d titles”). The Client evaluator is separately proven to count filtered EmblemInfo records through the ItemEX-keyed predicate.

The following links remain unproven:

- Whether mission 23769 is registered to Server mission kind 15.
- Whether the Server's database has the same group/condition rows and values as the Client resource snapshot.
- Whether the Emblem acquisition procedure maintains a table that is authoritative for the Client predicate's account-state lookup.
- Whether Type155 should be represented by an Emblem-owned count, a Collective Attribute state, or another derived condition.

Do not equate `usp_emblem_AcquireEmblem` with the Client Type155 predicate until its actual SQL definition and the corresponding Client data owner are established.

## 5. Safe next steps

1. Obtain the active R188607 database schema/procedure export for `usp_emblem_AcquireEmblem`, `usp_emblem_GetEmblemUserInfo`, and the mission progress procedures. The historical source and procedure names are not substitutes for the live schema.
2. Establish whether mission 23769 / condition 62333 is stored as mission kind 15 and loaded into `User.Mission.MissionInfo`.
3. Trace the Client ItemEX +0xB0 constructor and the +0xE78/+0xE88 account-state maps to determine the authoritative progress source.
4. Only then decide whether to add a server-side Type155 recomputation, a dedicated query, or a new per-user persistence component. Any SQL change must be additive and migration-backed.

## 6. Verification

- Current branch source inspected: `ClientConnection.cs`, `R188607OpcodeTable.cs`, `UnknownHandle.cs`, `UnknownPacket12.cs`, `UnknownPacket13.cs`, `Mission.cs`, `MissionHolder.cs`, `AcquireEmblem_ACK.cs`.
- Source inspection only; no SQL procedure body or active DB schema available in the repository.
- No build, SQL runtime, DB, packet capture or live Client test performed.

## 7. Corrected Client Type155 Emblem metadata gate

The previous §4 described the Client evaluator as an ItemEX-keyed predicate. Direct disassembly correction now establishes that its first lookup is against the Base ItemDesc tree.

The Type155 enumerator reads EmblemInfo record +0x3C, which the R188607 Client resource crosswalk identifies as `fdItemNum` (Emblem 155 value 41013). It looks up that key in CClientItemList/Base ItemDesc tree root 0x14298A300. It then checks the parent Base ItemDesc type: Type 3 follows +0xB0 and requires a non-null link; any non-Type-3 parent is passed directly to recursive predicate 0x140CB7B10. The recursive result determines whether the Emblem metadata row contributes to achievedPoint.

ItemDescEx is the relation source that constructs parent +0xB0 links and Type-4 +0xD0 child vectors; it is not the initial Type155 lookup tree. Consequently, the earlier 305 ItemDescEx match count is not the total candidate population, and the 1,115 rows without ItemDescEx cannot all be classified as skipped without knowing their Base ItemDesc parent type. The 146 rows previously shown to have no Base ItemDesc row remain excluded at the initial tree lookup.

The generic kind-15 Server update trust-boundary finding in §§3–4 remains: current Server source specially recomputes Type154 but still accepts submitted Type155 progress. The exact server-side recomputation input must now mirror the Base ItemDesc parent-type dispatch plus the ItemDescEx relation graph, inventory cache, Farm/FarmCraft auxiliary state, and the other recursive branches.

This supersedes §4's term 'ItemEX-keyed predicate' and the prior safe-next-step wording that treated ItemDescEx as the initial lookup. No production code/SQL/build/runtime/live Client test was performed in this report correction.

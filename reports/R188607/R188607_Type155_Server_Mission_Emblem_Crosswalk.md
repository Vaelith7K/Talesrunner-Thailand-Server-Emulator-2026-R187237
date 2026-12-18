# R188607 Type155 — Server Mission / Emblem Persistence Crosswalk

- Date: 2026-12-18
- Branch: `work/r187237-room-inner-opcode-compat`
- Scope: read-only source audit of the current AgentServer mission and Emblem paths against the Client-side Type-3 / condition-state evidence.
- Verification: GitHub source inspection only. No C# / SQL / opcode / config edits, no build, DB runtime, packet capture, or live Client test.

## Source files inspected

| File | Blob SHA | Relevant source |
|---|---|---|
| `AgentServer/AgentServer.Packet/Mission.cs` | `2c00b4952e74e4e192347c8e242284b87ae79ac3` | `Handle_UpdateMission`, `Handle_CompleteMission`, `Handle_AcquireEmblem`, `emblem_AcquireEmblem`, `mission_ConditionDBCheck` |
| `AgentServer/AgentServer.Holders/MissionHolder.cs` | `3c37e93ddfa1c2ca76d1bab5ddc68a55bbbae9d2` | `ConditionDBCheck`, `UpdateByCondition`, mission condition metadata loading |
| `AgentServer/AgentServer.Packet.Send/AcquireEmblem_ACK.cs` | `5b888ca985c66b22206b0bbeaccf6dc31c0f7949` | Emblem acquisition ACK framing |

## 1. Mission progress request path

`Mission.Handle_UpdateMission` reads:
1. `kind` (LE Int32)
2. `missionNum` (LE Int32)
3. `count` (LE Int32)
4. `count` pairs of `conditionNum` / `value` (two LE Int32 values per entry)

It rejects non-positive counts and counts exceeding the remaining packet bytes. It then resolves the mission's condition group through `MissionHolder.ConditionGroupInfo`, validates every supplied condition number against the loaded definitions, rejects duplicate condition numbers, and passes the accepted dictionary to `MissionHolder.UpdateByCondition`. Per-condition ACKs are sent only when the corresponding persisted result is returned.

This is a concrete Client-reported mission-progress path with server-side definition validation and persistence delegation. It does not identify the Type155 Client State Map batch writer's packet source: the packet fields here are mission kind, mission number, condition number and value, and no proven data-flow maps any of them to the Client's 0x24-byte State Map source vector or its condition-type WORD.

## 2. Existing server special handling is for Condition Type 154, not proven Type 155

In `MissionHolder.UpdateByCondition`, the `kind == 15` branch checks whether any supplied condition definition has `definition.type == 154`. If so, it obtains the authoritative Individual Game Record distance through `TryGetIndividualRecordDistance`, fails closed when that read fails, and uses `distance / 100` as the achieved value. The persisted value is kept monotonic for accumulative definitions.

The inspected `ConditionDBCheck` separately enumerates a fixed set of condition types (12, 22, 26, 28, 37, 51, 75, 78, 94, 113); neither 154 nor 155 appears in that list.

Bounded conclusion: the current inspected mission persistence code contains a specific Type-154 / kind-15 rule. It does not contain a corresponding explicit Type-155 rule in these methods. This is not proof that no Type155 handling exists elsewhere in the repository, database, or other service; do not infer absence beyond the inspected paths.

## 3. Emblem acquisition is a separate stored-procedure path

`Mission.Handle_AcquireEmblem` reads one LE Int32 `emblemNum`, calls `emblem_AcquireEmblem`, and sends `AcquireEmblem_ACK(emblemNum)` only when the procedure reports `ret == 0`.

`emblem_AcquireEmblem` invokes `usp_emblem_AcquireEmblem` with:
- `userNum = User.UserNum`
- `emblemNum = emblemNum`
- `rankResult = true`

The inspected C# method does not construct or update the Client's 0x24-byte condition-state records, does not pass a condition type or condition key, and does not hydrate the Client's State Map. The stored-procedure definition is not present in the tracked `database/migrations` directory (which currently contains only the two MyRoom migrations); therefore the procedure's internal tables, side effects and transaction semantics remain unknown from this repository inspection.

The ACK serializer writes the Emblem acquire ACK opcode and the Emblem number. This is an acquisition confirmation, not evidence of the Type155 progress payload.

## 4. Mission condition metadata source

`MissionHolder.Mission_LoadConditionInfo` reads `EssenMissionConditionGroup` columns:
- `fdGroupNum`
- `fdConditionNum`
- `fdType`
- `fdOperatorType`
- `fdGoalPoint`
- `fdAccumulative`

The loaded `fdType` becomes `MissionConditionData.type`; condition definitions are indexed both by group and condition number. `Mission_LoadConditionGroupInfo` maps `EssenMissionConditionGroupList.fdMissionNum` to `fdGroupNum`.

This is a Server-side mission-definition schema. The Client Type-3 descriptor evaluator separately reads a WORD at descriptor +0 as its State Map condition-type selector and a DWORD at descriptor +0x1C as the record key. A mapping from the DB `fdType` to that Client descriptor WORD has not been demonstrated. Do not assume the two fields are interchangeable because both are called “type”.

## 5. Crosswalk and next proof obligations

| Domain | Confirmed | Still unknown |
|---|---|---|
| Client Emblem evaluator | Emblem manager resolves a Type-3 descriptor and reaches recursive condition evaluation / per-type State Map | Which Emblem rows/actions supply condition type 155 and the exact condition keys |
| Client State Map | Batch rebuild accepts 0x24-byte records; condition type is WORD +0; record key DWORD +0x06; progress-related DWORD +0x1A is read/mutated | Active dispatch owner, network field/vector provider, record semantics |
| Server mission progress | `Handle_UpdateMission` validates condition IDs and delegates persistence; kind 15 has explicit Type-154 Individual Record handling | Whether Type155 should arrive through this request, another packet, or a non-mission service |
| Server Emblem acquisition | `Handle_AcquireEmblem` calls `usp_emblem_AcquireEmblem` and conditionally ACKs | Procedure definition, DB ownership, relation to Emblem mission evaluation and Type155 State Map |
| DB definitions | Mission definition tables and columns are read in C# | Actual stored-procedure definitions and authoritative source for the Client's 0x24-byte records |

### Next work

1. Resume the Client binary analysis at the actual dispatcher for function-pointer-table entry 20 / target `0x141602530`; prove the table owner and the provider of R8.
2. Determine whether the source-record vector is populated from network data, a Client-side resource, or a server response; map each source field to its byte offset.
3. Crosswalk condition-type WORD +0 and key DWORD +6 to the Server mission definition / request path only after that producer is identified.
4. Inspect the actual database definition of `usp_emblem_AcquireEmblem` and relevant mission progress procedures when the authoritative SQL source is available.
5. Do not implement Type155 C#, SQL, or opcode behavior until the Client writer dispatch and Server authoritative source are proven.

## Explicit non-conclusions

- Emblem ID 155 is not the same namespace as Helper condition Type 155.
- The existence of `usp_emblem_AcquireEmblem` does not prove that it populates Client condition-state records.
- The kind-15 Type-154 special case does not prove that Type155 uses the same request or persistence path.
- No Type155 production implementation is justified by this source audit alone.

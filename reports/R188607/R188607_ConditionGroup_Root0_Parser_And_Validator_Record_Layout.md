# R188607 ConditionGroup Root +0x00 Parser and Validator Record Layout

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server research branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `f545933813dc80eae5285f6bd17018fe82ee47cc`

## 1. Root +0x00 writer identified

The writer is the ConditionGroup parser `0x14171DA90`, called by the main mission info loader `0x141722EB0` for:

`script/mission/EssenMissionConditionGroup.txt`

The path string is at `0x141F64C30`. Parser entry preserves the shared context pointer in `R12`.

At `0x14171E5EE`, the parser calls generic RB-tree insertion `0x14002A880` with:

- `RCX = R12` (shared context base; therefore the root at `context+0x00`).
- Key = DWORD `[record+0x04]`.
- Value = pointer to the parsed condition record.

The same parser then calls `0x141721760` to populate two secondary indexes. This is the previously unidentified writer for the validator's `context+0x00` lookup. Earlier notes that the root writer was unidentified are superseded by this report.

## 2. Resource schema and parsed record layout

External resource:

- Repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Path: `script/mission/essenmissionconditiongroup.txt`
- Blob SHA: `153ac214aa96134edf33c6b3d32bf4758f303804`
- Encoding: UTF-16LE
- Rows: 48,017
- Unique `fdConditionNum`: 48,017
- Unique `fdGroupNum`: 10,137
- Every data row has six columns.

Source schema:

`fdConditionNum,fdGroupNum,fdType,fdOperatorType,fdGoalPoint,fdAccumulative`

The parser allocates an 0x18-byte record and stores the fields in this in-memory order:

| Record offset | Source column | Parser evidence |
|---:|---|---|
| `+0x00` | `fdGroupNum` | Parsed token stored at `0x14171E114` |
| `+0x04` | `fdConditionNum` | Parsed token stored at `0x14171E05A` |
| `+0x08` | `fdType` | Stored at `0x14171E1CD` |
| `+0x0C` | `fdOperatorType` | Stored at `0x14171E28A` |
| `+0x10` | `fdGoalPoint` | Stored at `0x14171E347` |
| `+0x14` | `fdAccumulative` | String compared with `true` at `0x14171E46B–0x14171E483` |

The boolean comparison uses the literal `true` at `0x141CB6BC8`; the result is stored as a byte at record `+0x14`.

The parser's internal row-token vector has three leading internal tokens; the six source columns are read from the subsequent positions. The resulting record layout above is confirmed by the actual field stores, not inferred from the CSV header alone.

## 3. Index layout

For each parsed record pointer:

1. Primary condition map:
   - Root: `context+0x00`.
   - Key: `fdConditionNum` (record `+0x04`).
   - Value: pointer to the 0x18-byte condition record.
   - Inserted at `0x14171E5EE` via `0x14002A880`.

2. Secondary GroupNum index:
   - Root: `context+0x20`.
   - Key: `fdGroupNum` (record `+0x00`).
   - The helper `0x141721760` uses the record's first DWORD and inserts/associates it in the grouped collection.

3. Secondary ConditionNum index:
   - Root: `context+0x10`.
   - Key: `fdConditionNum` (record `+0x04`).
   - The same helper uses the record's second DWORD and inserts/associates it in the grouped collection.

The helper's exact index calls are:
- `context+0x20`: `0x141721877 -> 0x14014C710`, key from `[record]`.
- `context+0x10`: `0x14172189B -> 0x14014C710`, key from `[record+4]`.

## 4. Validator cross-check

The lookup helper `0x1417218C0` searches a tree by DWORD key and returns the value pointer stored at the matched node's `+0x28`.

The validator path beginning at `0x1417242E0` performs a lookup against the shared context root `+0x00`. It then reads:

- Record `+0x08`: `fdType`.
- Record `+0x0C`: `fdOperatorType` (available to the condition evaluation path).
- Record `+0x10`: `fdGoalPoint`.

One inspected branch requires `fdType == 1` and `fdGoalPoint == 1000000` (`0x141724384–0x14172439D`). A separate condition-evaluation path at `0x14171CEF0` reads the same record offsets and branches on `fdType == 0` and operator values 4–7.

Resource cross-check examples:

- `233,18,1,2,1000000,false` -> ConditionNum 233; GroupNum 18; Type 1; Operator 2; GoalPoint 1,000,000; Accumulative false.
- `11625,18,0,4,0,false` -> ConditionNum 11625; GroupNum 18; Type 0; Operator 4; GoalPoint 0; Accumulative false.

These examples align with the field offsets read by the validator. The exact business meaning of every Type/Operator value is not assigned by this report.

## 5. Updated shared context map inventory

The current parser/index evidence is:

| Shared context offset | Source / role |
|---:|---|
| `+0x00` | ConditionNum -> condition record pointer; `EssenMissionConditionGroup.txt` parser |
| `+0x10` | Secondary ConditionNum grouped index |
| `+0x20` | Secondary GroupNum grouped index |
| `+0x30` | ConditionGroupList parser |
| `+0x40` | MissionRewardInfo tree |
| `+0x50` | MissionInfo tree |
| `+0x60` | Initialized by constructor; writer/consumer still not identified |

This resolves the previously open `context+0x00` owner and record schema. It does not resolve the separate `context+0x60` root.

## 6. Verification boundary and next steps

- Static disassembly: parser, insertion helper, lookup helper, and validator field reads traced.
- External resource cross-check: completed against the listed blob.
- Server source validation: no production code changed.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- SQL/schema: not involved and not inferred.

Next:

1. Trace the remaining `context+0x60` root only if a relevant consumer is found; do not confuse it with the now-resolved `+0x00` root.
2. Continue the Reward Step ACK parser/wire framing and compare its first three record fields with the established reward record layout.
3. Confirm raw 1449 -> logical 1777 Guild Mission refresh mapping/direction before any RX approval.
4. Continue tracing the Reward Step grant/transaction path before implementing the new Server handler.

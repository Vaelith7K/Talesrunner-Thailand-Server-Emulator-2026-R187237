# R188607 Helper Condition — Client Evaluator Dispatch Reconnaissance

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`

## 1. Client manager routines identified

The Client binary contains the following `CTRGameMissionConditionManager` method strings and corresponding code references:

- `checkCompleteCondition`: string at VA `0x141F65340`; code reference in the `0x14172D8D0` routine.
- `getAchievedPoint`: string at VA `0x141F65400`; routine beginning at `0x14172DC30`.
- `_updateCondition`: string at VA `0x141F65568`; routine beginning at `0x14172D050`.
- Other manager strings identify `init`, `addProgressConditionList`, `reset`, and `removeProgressConditionList`; their full state-transition contracts are not established in this pass.

These functions are Client-side mission-condition evaluation and state-management code. Their existence does not prove that the Server has equivalent authoritative event sources.

## 2. Per-type evaluator dispatch

The `getAchievedPoint` routine at `0x14172DC30` dispatches on the condition record's `fdType` through a type-indexed jump table. The table covers values 2 through 157. The Helper resource set includes several types that take distinct code paths:

| Helper fdType | Client case target |
|---:|---:|
| 44 | `0x14172F4C5` |
| 65 | `0x1417321F4` |
| 152 | `0x14172DD56` |
| 153 | `0x141731FED` |
| 154 | `0x141732135` |
| 155 | `0x1417321CA` |

The cases are not one generic counter:
- Type 44 and type 65 perform condition-group lookups and iterate associated condition data, with calls into additional Client manager/state routines.
- Type 152 takes a short path that returns the DWORD at offset `+0x10` from the current condition-related object. The business meaning of this value is not assigned.
- Types 153, 154, and 155 call different Client subsystem routines and perform distinct calculations or lookups. Their gameplay semantics and authoritative Server equivalents are not yet proven.

The `_updateCondition` routine at `0x14172D050` receives a condition type, locates relevant condition data, calls `getAchievedPoint` on its update path, and updates the Client-side progress structures. Its preliminary type-indexed table at `0x14172D804` sets a control flag; it is not itself a semantic enum-to-event mapping.

## 3. Server validation implication

The existing Server `ConditionDBCheck` coverage still does not cover most Helper condition types. The Client evaluator confirms that at least types 44, 65, and 152–155 have distinct calculation paths, but it does not establish which Server gameplay events can safely reproduce those values.

Do not add a generic handler that accepts client-reported achieved points, and do not map these type numbers to Server events by numeric similarity or by the Client method's existence.

## 4. Exact next work

1. Trace the data/state dependencies called by each Helper type case, starting with 44, 65, and 152–155.
2. Identify which inputs originate from actual game-mode completion, inventory/account state, event counters, or other Client-only state.
3. For each type, locate an existing authoritative Server event/state equivalent; classify it as supported, partially supported, or unavailable.
4. Only then design a Server-owned Helper progress evaluator and atomic Reward Step claim transaction.

## Verification boundary

- Static disassembly only.
- No Server source changed.
- No opcode mapping approved.
- No SQL schema or procedure inferred.
- No build, runtime, packet capture, or live Client test performed.

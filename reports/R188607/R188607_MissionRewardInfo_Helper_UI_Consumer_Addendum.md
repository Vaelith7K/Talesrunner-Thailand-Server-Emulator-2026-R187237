# R188607 MissionRewardInfo Collection Helper UI Consumer — Addendum

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Repository branch: `work/r187237-room-inner-opcode-compat`
Branch HEAD before this documentation update: `cbc82caeca009ff7b5a7783d3f6362a54e04f342`

## Purpose

Continue the Worklog target to trace callers of the MissionRewardInfo accessor `0x141727570` and determine whether its 20-byte records enter the Collection Helper Reward Step path. This increment establishes a concrete Client-side Collection Helper progression/UI consumer. It does **not** establish that the same records are the authoritative grant source used by the Reward Step success transaction.

## Accessor contract

At `0x141727570`:

- `RCX` is an object whose `+0x08` member points to the shared Mission configuration context.
- `EDX` is sign-extended and used as the MissionID key.
- The accessor searches the ordered tree rooted at `context+0x40`.
- The associated vector is read from the selected node at `+0x28`.
- Vector element width is 20 bytes (`0x14)); the accessor copies the selected vector to the caller-provided output object in `R8`.
- It returns a boolean indicating whether a non-empty matching result was produced.

This is consistent with the shared-context report: MissionRewardInfo is indexed at `context+0x40`, independently of MissionInfo descriptors at `+0x50`.

## Collection Helper consumer callsite

A concrete callsite exists at `0x1400F81E4`, inside the Collection Helper progression/UI routine beginning at `0x1400F7630`:

1. Calls the Collection Helper manager singleton `0x141722140`.
2. Loads the MissionID from the routine's mission-ID array at `[r14+0x238] + r12*4`.
3. Calls `0x141727570` with that manager and MissionID, receiving the 20-byte record vector.
4. Iterates the vector with a `0x14` stride.
5. Copies only records whose DWORD at record offset `+0x10` equals the routine's selected/current step index.
6. Later branches on the first DWORD of each selected record:
   - `100` at `0x1400F84A6`
   - `0xB58` (decimal 2904) at `0x1400F851A`
7. In the class-100 branch, the second DWORD is passed to `0x140CC57C0` for a separate configuration lookup. The branch then follows an item/configuration presentation path. Do not infer the grant transaction from this UI-side use.

### Step-index dataflow clarification

The filter value at record `+0x10` is **not** the mapped AchievedPoint DWORD returned by StepInfo helper `0x1400F30F0`.

- The routine separately obtains the StepInfo existence result and mapped DWORD.
- It also obtains the next progress index from the per-MissionID progress tree through `0x1400F2FA0).
- It stores the selected/current step index in stack slot `[rsp+0x50]` at `0x1400F774D`.
- The record loop reloads that slot into `r14d` at `0x1400F8224` and compares it with record DWORD `+0x10` at `0x1400F8234`.

Therefore the Client consumer joins MissionRewardInfo records by MissionID and step index, while keeping the StepInfo mapped value as a separate value. This is compatible with the external resource schemas and removes the apparent mismatch that would result from treating the mapped AchievedPoint value as the reward-record selector.

## External configuration cross-check

Fetched from `Vaelith7K/TalesRunner-R188607-Server-Research` branch `main`:

- `script/mission/essenmissionrewardinfo.txt`, blob `254e3c29f064cb6b3764d1a50cf101227a540690`, UTF-16LE.
- Schema: `fdMissionNum,fdClass,fdRewardID,fdAmount,fdMissionStep`.
- `script/mission/levelmission/essenmissionstepinfo.txt`, blob `fabc22506918cc9015439e2a7cd5a8342c28642d`.
- `script/mission/levelmission/essencollectionhelpermissioninfo.txt`, blob `5f115adf89abef74c815b5898b1a74f920f99857`.

Recount against the 103 MissionIDs in Helper CategoryInfo:

- 640 MissionRewardInfo rows match those IDs.
- 320 rows have class 100; 320 rows have class 2904.
- The fifth source column contains step indices 1–10, matching the consumer's selected-step filter for the observed rows.
- Example MissionID 23693 has Helper StepInfo indices 1–10 and MissionRewardInfo rows with matching fifth-column step indices 1–10.

This is strong cross-validation that the 20-byte record's `+0x10` selector is the MissionStep field. The parser's complete source-column-to-record-offset mapping should still be retained as a separate parser-validation item; do not infer semantic labels for the other fields beyond the source header and observed use.

## What this proves

- MissionRewardInfo is not merely co-located with Helper data: a Collection Helper progression/UI routine retrieves it through the shared-context accessor.
- The routine filters those records by the selected MissionID and step index.
- Class values 100 and 2904 are consumed by separate Client UI branches.
- The class-100 branch uses the record's second DWORD as an input to an item/config lookup path.

## What remains unproven

- That the UI consumer is the same execution path as the Reward Step claim-success handler.
- That the records selected here are the authoritative grant instructions rather than UI/preview metadata.
- The business meaning and server grant semantics of class 2904.
- The exact success-ACK header packing and all 20-byte success-record field meanings.
- Whether class 100 can be granted atomically with server-owned progress persistence using the existing item-grant transaction path.
- Any Client SQL schema or stored procedure contract.

The Reward Step request builder `0x1400F8830` remains a separate method and is not shown in this trace to call `0x141727570` directly. Do not implement a mutating handler from this UI consumer alone.

## Remaining context-root investigation

The validator's second lookup still uses the tree rooted at `context+0x00`. Rechecking constructor `0x14171D6A0` confirms that it initializes ordered-tree roots at offsets `+0x00, +0x10, +0x20, +0x30, +0x40, +0x50, +0x60`.

Observed parser destinations remain:

- Condition Group parser / insertion helper `0x14171DA90 -> 0x141721760`: `context+0x20` and `context+0x10`.
- Condition Group List parser `0x14171E8E0`: `context+0x30`.
- MissionRewardInfo parser `0x14171F790`: `context+0x40`.
- MissionInfo parser `0x141720480`: `context+0x50`.

The separate `EssenMissionConditionGroupDesc` path (`0x14019C576 -> 0x1401A2060`) performs a lookup through shared `context+0x20`, but the inspected parser stores its result in its own object structure (including an object-local tree around `+0xA8)); it does not prove population of the shared `context+0x00` tree. The owner/parser that populates `context+0x00` remains unidentified.

## Verification boundary

- Static disassembly: completed against the SHA-verified R188607 executable.
- External Client resource cross-check: completed against the listed research-repository blobs.
- Server source validation: not performed in this increment.
- Production Server changes: none.
- SQL/schema changes: none.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.


## 2026-12-15 correction — shared ConditionGroup root +0x00

The earlier statement that the writer of shared `context+0x00` remained unidentified is superseded. The ConditionGroup parser `0x14171DA90` inserts ConditionNum -> condition-record pointer into `context+0x00` via `0x14002A880`. The exact 0x18-byte record layout and validator reads are documented in:

`reports/R188607/R188607_ConditionGroup_Root0_Parser_And_Validator_Record_Layout.md`

The remaining unclassified shared root is `context+0x60`, not `+0x00`.

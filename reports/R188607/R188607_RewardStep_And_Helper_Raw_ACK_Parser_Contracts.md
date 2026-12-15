# R188607 Reward Step and Collection Helper — Raw ACK Parser Contracts

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4`
Opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`
Server branch: `work/r187237-room-inner-opcode-compat`

## Scope and method

The generic Client receive dispatcher was located by tracing the `CTRNetEventHandler` vftable callback slots previously identified. The relevant dispatcher routine is at VA `0x1406C7380` (PE32+ ImageBase `0x140000000`). It reads the packet opcode as a 16-bit value, bounds-checks the opcode-derived jump-table index, and dispatches through a jump table based at VA `0x1406E5B88`. The three target opcodes resolve to exact case blocks in this routine.

The stream-reader wrappers were also traced to their common primitive `0x1402DF230`, which receives the requested byte width in `r8d`. Therefore the widths below are direct parser reads, not guesses based on callback argument types.

## 1. Reward Step success — raw836

- CSV row: `836,eServer_MISSION_GIVE_REWARD_STEP_ACK,b8 b4`.
- Dispatcher table index: `836 - 2 = 834`.
- Jump-table target: `0x1406CF461`.
- Callback slot: `CTRNetEventHandler` vftable offset `+0x788`, slot 241, function `0x1415EC0D0`.

Observed read sequence:

1. `0x1406BC170` requests exactly 8 bytes and writes them to the header object at stack address `[rsp+0x31B8]`.
2. `0x1406BC2C0` requests exactly 4 bytes and writes the value to the count object at `[rsp+0x31B0]`.
3. The parser initializes a vector and loops exactly the parsed count.
4. Each loop iteration calls `0x140761CB0`, which requests exactly `0x14` (20) bytes from the stream into one reward record.
5. The records are appended to a vector using a 20-byte stride.
6. It invokes vftable slot `+0x788` with the 8-byte header object and the vector.

**Proven raw framing:** 8-byte header, followed by a 4-byte count, followed by `count × 20-byte` records.

The parser reads all 20 bytes of each record. The downstream callback consumer still only interprets the first three DWORDs; the trailing eight bytes' semantics remain unknown. Neither header DWORD has proven business meaning. Do not name them MissionID/StepIndex solely because those values appear in the request.

## 2. Reward Step failure — raw1851

- CSV row: `1851,eServer_MISSION_GIVE_REWARD_STEP_FAILED_ACK,b8 b2`.
- Dispatcher table index: `1851 - 2 = 1849`.
- Jump-table target: `0x1406CF53B`.
- Callback slot: vftable offset `+0x790`, slot 242, function `0x1415EC170`.

Observed read sequence:

1. `0x1406BC170` reads exactly 8 bytes into the header object at `[rsp+0x3288]`.
2. `0x1402DDEB0` requests exactly 2 bytes for the failure status.
3. The parser loads the status using `movsx eax, WORD PTR [rsp+0x2624]`, sign-extending the 16-bit wire value into a 32-bit local.
4. It passes a pointer to that normalized 32-bit status separately from the 8-byte header to callback slot `+0x790`.

**Proven raw framing:** 8-byte header followed by a signed 16-bit failure status. The callback's 32-bit failure-value object is a sign-extended representation of the 16-bit wire field; it is not a DWORD taken from the header.

The two header DWORDs' meanings remain unassigned. The Client error UI consumes the separately normalized status value.

## 3. Collection Helper user-list success — raw312

- CSV row: `312,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK,b4`.
- Dispatcher table index: `312 - 2 = 310`.
- Jump-table target: `0x1406D01A5`.
- Callback slot: vftable offset `+0x830`, slot 262, function `0x1415ECB20`.

Observed read sequence:

1. `0x1406BC2C0` requests exactly 4 bytes for the entry count.
2. The parser initializes an ordered tree/map container.
3. For each count entry, `0x1406BAD10` reads one 4-byte value into the first local and a second `0x1406BAD10` reads another 4-byte value.
4. The first value is passed by address as the map key to `0x1400E8A30`; the second value is written to the mapped-value location returned by that insertion helper.
5. The completed map is passed to callback slot `+0x830`.

**Proven raw framing:** 4-byte count followed by `count × (4-byte key + 4-byte value)` entries. The parser inserts the first DWORD as key and the second DWORD as value into an ordered map. This is the wire source for the tree/map object previously observed by `0x1400F3600`.

The exact semantic name of the key/value pair should remain conservative; the downstream Helper manager treats the resulting structure as mission-keyed state, but this parser evidence alone does not justify inventing any additional value semantics.

## 4. Collection Helper user-list failure — raw2051

- CSV row: `2051,eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_FAILED_ACK` (no fixed body descriptor).
- Dispatcher table index: `2051 - 2 = 2049`.
- Jump-table target: `0x1406D026F`.
- Callback slot: vftable offset `+0x838`, slot 263, function `0x1415ECB40`.

This case reads no packet-body fields before invoking the failure callback with the event-handler object. This matches the CSV's empty fixed-body descriptor. No status DWORD or other payload field is established for this failure ACK.

## 5. Evidence boundary

- Generic receive dispatcher: identified at `0x1406C7380`; opcode jump-table base `0x1406E5B88`.
- raw836 success framing: proven 8-byte header + 4-byte count + 20-byte records.
- raw1851 failure framing: proven 8-byte header + signed 16-bit status, normalized to signed 32-bit callback value.
- raw312 user-list framing: proven 4-byte count + count pairs of 32-bit key/value.
- raw2051 user-list failure: no body fields read by its case.
- Callback vftable associations remain consistent with the RTTI analysis.
- No semantic names are assigned to the Reward Step header DWORDs or trailing reward-record DWORDs.
- No Server source, opcode approvals, SQL, or runtime configuration changed.
- No Release build, runtime test, packet-capture test, or live Client verification was performed.

## Exact next work

1. Revalidate Server receive dispatch and opcode-manifest candidate rows against these exact Client parser contracts; keep approvals empty until the complete Server request/grant design is safe.
2. Trace authoritative Helper condition event producers and server-owned state transitions. The existing generic kind-15 progress path still accepts client-supplied achieved-point values and is not sufficient authorization for rewards.
3. Identify verified item-100 and point-2904 grant/persistence paths and an atomic, replay-safe step-claim boundary without inferring Client SQL procedures.
4. Only after those requirements are met, implement request handling, success/failure serializers, mapping, and tests as one coherent change set.


## 2026-12-15 follow-up — Reward Step raw1651 is unmapped and collides with a logical ACK enum

- Client raw1651 is confirmed by the Client sender as `eServer_MISSION_GIVE_REWARD_STEP_REQ` with a 12-byte body after opcode. However, `R188607OpcodeTable.cs` contains no entry whose raw wire value is 1651 and `R188607OpcodeTable.ApprovedRxEntries` is empty.
- `OpcodeRxResolver.Resolve` returns an unmapped wire value unchanged. Therefore, under the normal R188607 manifest resolver, raw1651 remains logical value 1651.
- Server `Opcodes.cs` assigns logical 1651 to `eServer_DOLIMPAN_RECEIVE_REWARD__ACK`; the R188607 table maps raw505 to that logical ACK. `ClientConnection` has a handler for `eServer_DOLIMPAN_RECEIVE_REWARD_REQ`, but no case for the ACK enum as an incoming request and no Helper Reward Step dispatch case. `PackedAckMap` has no mapping for logical 1651, and `LobbyUnhandledHandle` has no matching case.
- Thus the Reward Step request is not currently routed to a dedicated handler. With no approved RX mapping, it falls through as the colliding logical ACK value and reaches the generic unknown-opcode path. Do not add a raw1651 mapping until a distinct logical enum target, collision analysis, packet body validation, and explicit activation approval are established.
- This is separate from the Helper user-list request: raw615 -> logical1747 is represented in the candidate table and currently answered by the zero-count raw312 ACK stub.
- No mapping, enum, dispatch, source, SQL, or config changed. No build/runtime/live Client test.


## 2026-12-15 follow-up — Reward Step ACK TX mappings are also absent

- The active `R188607OpcodeTable.cs` has no candidate `Entry` for Client raw836 (`MISSION_GIVE_REWARD_STEP_ACK`) or raw1851 (`MISSION_GIVE_REWARD_STEP_FAILED_ACK`). `Opcodes.cs` has no dedicated logical enum for either packet name/value, and `R188607OpcodeTable.ApprovedTxEntries` is empty.
- `ClientConnection.SendAsync` resolves logical opcodes through `Profile.Tx.Resolve`; with no approved TX pair, an unrecognized logical value remains unchanged. Therefore adding only a packet serializer with a guessed logical/wire opcode would not establish correct Client wire output.
- The raw836 success and raw1851 failure parser contracts remain statically proven on the Client side, but Server-side enum, TX mapping, serializer, and handler are all absent. Do not choose logical targets or activate mappings without the collision/evidence review required by the protocol-profile system.


## 2026-12-15 Server legacy MissionGiveReward path is distinct from Helper Reward Step

Current Server source confirms:

- Legacy `Mission.Handle_MissionGiveReward` reads exactly two DWORDs (`missionKind`, `missionNum`), hardcodes `challengeState=5`, and calls `usp_mission_GiveRewardEx`.
- `usp_mission_GiveRewardEx` receives userNum, missionKind, missionNum, pLucky, challengeState, strengthenItemNum=-1. C# reads MissionNum rows from result set 1 and rewardType/rewardID/amount/playTime from result set 2.
- Legacy `MissionGiveReward_ACK` serializes missionList count, (kind,missionNum) pairs, reward count, then 20-byte reward rows (type,id,count,int.MaxValue,0).
- The new Client Reward Step request is 12 bytes: unresolved pointer-derived DWORD, MissionID, StepIndex. The new ACK parser contract is fixed 8-byte header + count + 20-byte rows (success) or 8-byte header + signed 16-bit status (failure). It is not the legacy ACK layout.
- Server `MissionInfo` stores only mission-level `challengeState` and condition points; there is no per-step claimed-state field. No StepInfo/step-claim loader was found.

The legacy stored procedure has no StepIndex parameter and its SQL body is absent. Shared 20-byte reward-row width does not prove that it can grant Helper per-step rewards. Do not route raw1651 to the legacy handler or reuse `usp_mission_GiveRewardEx` without procedure-body and idempotency proof.


## 2026-12-15 failure status selector crosswalk (Client-side)

The raw1851 callback passes its separately sign-extended Int16 status to Client UI routine `0x141727200`. That routine dispatches status values 0–39 through a jump table and selects localized message resource IDs. Static disassembly gives:

| Wire status (signed Int16) | Client message resource ID | Note |
|---:|---:|---|
| 0 | 0x416 | |
| 1 | 0x427 | |
| 2 | 0x502 | |
| 3 | 0x41B | |
| 4 | 0x419 | |
| 5 | 0x500 | |
| 6 | 0x41A | |
| 7 | 0x420 | |
| 8 | 0x41B | Same message ID as status 3 |
| 9 | 0x425 | |
| 10 | 0x504 | |
| 11 | 0x421 | |
| 12 | 0x424 | |
| 13 | 0x505 | |
| 14 | 0x41E | |
| 15 | 0x41D | |
| 16 | 0x413 | |
| 17 | 0x414 | |
| 18 | 0x418 | |
| 19 | 0x4FF | |
| 20 | 0x503 | |
| 21 | 0x4FD | |
| 22 | 0x501 | |
| 23 | 0x41A | Same message ID as status 6 |
| 24 | 0xB3C | |
| 25 | 0x3C6 | |
| 26–29 | no dedicated lookup in the observed switch | Default/empty-string path |
| 30 | 0x506 | |
| 31–37 | no dedicated lookup in the observed switch | Default/empty-string path |
| 38 | 0x507 | |
| 39 | special branch | Bypasses the normal lookup and clears the local message string |

The message resource text itself is not present in the research repository snapshot, so these IDs cannot yet be assigned human-readable meanings such as “already claimed” or “insufficient progress”. Do not choose a failure status based on intuition. This table only maps Client status numbers to Client message resource IDs.

# R188607 Reward Step ACK — 20-byte Records and Helper Reward Cross-check

Date: 2026-12-15
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Server branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `41175239f5cf971bdfb78eb4175257b1c2201214`

## 1. Success ACK wrapper and header use

Client opcode CSV:

- `836,eServer_MISSION_GIVE_REWARD_STEP_ACK,b8 b4`
- `1851,eServer_MISSION_GIVE_REWARD_STEP_FAILED_ACK,b8 b2`

Success wrapper `0x1415EC0D0` receives:

- `RDX`: pointer to the 8-byte fixed header.
- `R8`: vector of success reward records.

It computes the vector record count as `(end - begin) / 0x14`, proving 20-byte record stride. It reads the second header DWORD at `[RDX+4]` for the success log, clears the in-flight flag, triggers the Helper user-list refresh request (raw615), and passes the reward vector to `0x141666610`.

Failure wrapper `0x1415EC170` receives the 8-byte header in `RDX` and a parsed failure value in `R8`. It reads the first DWORD of the failure value and the second header DWORD at `[RDX+4]`, logs them, and forwards the failure value to `0x141727200`.

The request builder sends MissionID and StepIndex as its second and third request DWORDs. The ACK's second header DWORD is therefore consistent with the requested StepIndex and is consumed as such by both success/failure wrappers. The first header DWORD is consistent with MissionID, but the success wrapper does not directly consume it; keep that first-header semantic provisional until the packet parser is traced.

The failure wire descriptor is `b8 b2`; the parser widens/normalizes the status value before the wrapper reads it as a DWORD. Do not infer a 4-byte wire status from the wrapper's register read.

## 2. Success reward record contract

The consumer `0x141666610` iterates the ACK vector with a 0x14 (20-byte) stride. For each record it reads:

- DWORD `+0x00`
- DWORD `+0x04`
- DWORD `+0x08`

It passes those three values to `0x141666400`. It does not read record DWORDs `+0x0C` or `+0x10`.

The first three fields therefore have the same shape as the Client's MissionRewardInfo configuration records:

`fdClass, fdRewardID, fdAmount`

The ACK record's trailing eight bytes are ignored by this consumer. This does not prove their semantic values, only that the inspected success consumer does not use them.

## 3. Helper resource cross-check

Resources from `Vaelith7K/TalesRunner-R188607-Server-Research`:

- Helper CategoryInfo: 103 unique MissionIDs.
- Helper StepInfo: 320 unique (MissionID, StepIndex) rows.
- MissionRewardInfo: 640 rows matching those Helper MissionIDs.

Exact pair-level result:

- Every one of the 320 Helper StepInfo pairs has exactly two MissionRewardInfo rows.
- No StepInfo pair is missing a reward pair.
- No extra reward pair exists outside the Helper StepInfo pair set.
- Every pair contains exactly classes `100` and `2904`.
- Class 100 rows have amount 1 in all 320 cases.
- Class 2904 rows use RewardID 0 and carry the per-step amount.

The Client Helper UI consumer at `0x1400F7630` filters MissionRewardInfo records by MissionID and selected StepIndex. It routes class 100 through an item/configuration lookup and class 2904 through the `MSG_POINT_BY_ACHIEVE` display path.

This makes the resource rows a strong candidate for the two success reward records returned for a claimed Helper step. It still does not prove the authoritative grant transaction or the persistence target for class 2904.

## 4. Existing Server reward row serializer compatibility

Existing Server source:

- `AgentServer/AgentServer.Structuring.Item/ExchangeItemInfo.cs`: fields `type`, `id`, `count`.
- `AgentServer/AgentServer.Packet.Send/MissionGiveReward_ACK.cs`: writes each reward row as five Int32 values:
  1. `type`
  2. `id`
  3. `count`
  4. `int.MaxValue`
  5. `0`

This is exactly 20 bytes per row, and its first three fields align with the Client Reward Step success consumer's class/rewardID/amount reads. The existing serializer is therefore a strong reusable **row-format** reference.

Do not reuse the entire legacy `MissionGiveReward_ACK` packet header: it writes a different mission-list/count structure and uses the old logical ACK opcode. Do not reuse `usp_mission_GiveRewardEx` as the new grant transaction; its SQL contract is not proven equivalent to Reward Step.

The new ACK may use the same 5-Int32 row shape, but its two trailing DWORD values are not yet proven. The legacy constants `int.MaxValue, 0` are structurally accepted by the old ACK serializer, but should not be copied into the new ACK until the new packet parser/consumer confirms they are irrelevant for every class.

## 5. Server implementation status

- The current Server has no Reward Step request/ACK/failed-ACK enums or dispatch handler in the inspected legacy opcode/dispatch files.
- The current Server has no dedicated Reward Step ACK packet class.
- Existing `ExchangeItemInfo` and `MissionGiveReward_ACK` provide a reusable 20-byte row-format reference only.
- The RewardInfo source is available externally, but the current Server `MissionHolder` has no loader for it.
- The new Client's SQL schema/procedure and authoritative grant transaction remain unknown.
- Class 2904 is visibly presented by the Client as `MSG_POINT_BY_ACHIEVE`; the server-side persistence target for this amount remains unknown.

## 6. Corrections to older report status

- `R188607_MissionRewardInfo_Helper_UI_Consumer_Addendum.md`: its earlier statement that the shared `context+0x00` writer was unidentified is superseded by `R188607_ConditionGroup_Root0_Parser_And_Validator_Record_Layout.md`.
- `R188607_MissionGiveRewardStep_Request_Record_And_Sidecar_Addendum.md`: its earlier raw1449 uncertainty is superseded by `R188607_GuildMission_Refresh_Sidecar_Raw1449.md`. Raw1449 is the Guild Mission user-list request and remains separate from Helper raw615.

## 7. Verification boundary and next steps

- Static Client disassembly: success/failure wrappers, 20-byte ACK consumer, and first-three-field reads traced.
- External resource validation: all 320 Helper step pairs have exactly two reward rows, classes 100 and 2904.
- Server source validation: existing 5-Int32 reward row serializer confirmed.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- SQL: no new Client schema or stored procedure inferred.
- No Server source, opcode approval, SQL, or config changed.

Next:

1. Trace the packet parser to prove the first ACK header DWORD and exact count/entry framing.
2. Confirm the trailing two ACK DWORDs for each reward class.
3. Identify the server-owned persistence/grant target for class 100 and class 2904 without assuming the legacy stored procedure.
4. Add the Reward Step handler only after the authoritative reward source and transaction boundary are established.


## 2026-12-15 correction — ACK header DWORD semantics remain unresolved

The earlier wording that the second ACK header DWORD is StepIndex is withdrawn.

What the disassembly proves:

- Success and failure wrappers read/log `DWORD [header+4]`.
- The success wrapper computes reward count from the 20-byte vector and passes the vector to the reward consumer.
- The failure wrapper reads a normalized failure-value object and forwards that value to the Client failure handler.
- Neither wrapper passes `header+4` into the reward-record consumer as a StepIndex.

The request payload order is `[MissionInfo descriptor +0x0C, MissionID, StepIndex]`. If the 8-byte ACK header echoes the first two request DWORDs, `header+4` would be MissionID; that is plausible but not proven. The ACK parser must be traced before assigning either header DWORD a semantic name. The only confirmed fact is that the second header DWORD is read/logged by the wrappers.

The failure CSV descriptor remains `b8 b2`; the wrapper's DWORD read is from the parser-provided failure-value object and does not change the 2-byte wire descriptor.


## 2026-12-15 addendum — class 2904 is the Helper Shop point category

Client Helper Shop queries the local user-point manager with type 2904; Server generic USERPOINT_VER2 read path can query a supplied rewardGroup and returns type/total/current. This is a read-path compatibility clue only; the new Reward Step point grant transaction remains unproven. See `reports/R188607/R188607_HelperPoint_2904_UserPoint_Path.md`.

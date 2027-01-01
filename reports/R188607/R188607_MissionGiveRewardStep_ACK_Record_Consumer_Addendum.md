# R188607 MissionGiveRewardStep ACK Record Consumer — Addendum

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `ee22c1fe255453b70656f78c0ba266bab93e6288`

## 1. Success callback

The success callback begins at `0x1415EC0D0` and uses the log string:

`CTRCollectionHelperMissionManager::onRecvMissionGiveRewardStepOK (%d)(%d)`

It:

- Clears the in-flight flag at Helper manager offset `+0x38`.
- Reads the DWORD at `RDX+0x04` for the first log parameter.
- Computes the count of returned records from the vector passed in `R8`, using a 20-byte stride.
- Refreshes Helper state through the existing Client refresh path.
- Passes the server-supplied vector to `0x141666610`.

The wrapper does not call the MissionRewardInfo accessor. It consumes a vector supplied by the ACK parser.

## 2. ACK vector consumer and field use

`0x141666610` iterates the vector with a 20-byte stride. For each record it extracts:

- DWORD `+0x00` as the class/type selector.
- DWORD `+0x04` as a second identifier.
- DWORD `+0x08` as a third value.
- DWORDs `+0x0C` and `+0x10` are not read by this consumer.

It calls `0x141666400` with those first three values. That function dispatches on the first DWORD and has multiple class-specific paths.

For the item-oriented classes, `0x141666400`:

- Uses the second DWORD in an item/configuration lookup through `0x140CC5800`.
- Uses the third DWORD in the subsequent update path.
- Updates a Client-side item/state map through `0x141667790`.
- For one item metadata subtype (`[itemInfo+0x20] == 4`), it expands the configured item list and applies per-entry updates; otherwise it forwards the record's third DWORD as the amount.

For class `0xB58` (decimal 2904), it takes a separate branch through `0x141667670`. The exact server-side grant semantics of this class remain unproven.

## 3. Relation to MissionRewardInfo configuration records

The previously established MissionRewardInfo parser layout is:

| Record offset | Config field |
|---:|---|
| `+0x00` | `fdClass` |
| `+0x04` | `fdRewardID` |
| `+0x08` | `fdAmount` |
| `+0x0C` | zero reserved |
| `+0x10` | `fdMissionStep` |

The ACK consumer reads the same first three field positions and ignores the last two positions. This is strong structural evidence that the ACK records use the same leading reward tuple (class, reward ID, amount) as the MissionRewardInfo configuration records.

It is **not** proof that the entire ACK record is copied verbatim from the config row: the ACK consumer does not inspect `+0x0C` or `+0x10`, and the network parser/serializer path has not yet been traced far enough to establish those two fields.

Keep these two sources distinct until the ACK parser confirms the full record layout:

1. MissionRewardInfo configuration vector, selected client-side by MissionID and StepIndex.
2. Server-supplied success-ACK vector, consumed after the Reward Step response.

## 4. Failure callback

The failure callback begins at `0x1415EC170` and uses:

`CTRCollectionHelperMissionManager::onRecvMissionGiveRewardStepFailed (%d)(%d)`

It:

- Clears the same in-flight flag at manager offset `+0x38`.
- Reads the DWORD at `RDX+0x04` for one log parameter.
- Reads the first DWORD from the failure payload passed in `R8`.
- Passes that value to `0x141727200`, which builds a localized message using the Client's error/resource lookup path.

The Client opcode CSV identifies the failure ACK as native opcode 1851 with a `b8 b2` fixed-field descriptor. Do not assume the 32-bit value read by the wrapper is the raw 16-bit wire field; the packet parser's widening/structure layout still needs verification.

## 5. Wire boundary

The Client opcode CSV lists:

- Success: native opcode 836, `eServer_MISSION_GIVE_REWARD_STEP_ACK`, descriptor `b8 b4`.
- Failure: native opcode 1851, `eServer_MISSION_GIVE_REWARD_STEP_FAILED_ACK`, descriptor `b8 b2`.

The success callback interface receives an 8-byte header pointer and a vector object. The vector's record count is derived from its begin/end pointers using the 20-byte record stride. The CSV descriptor and callback signature are consistent with a fixed header/count followed by variable records, but the exact byte-level count placement and serialization still require tracing the Client packet parser.

The DWORD at success/failure header offset `+0x04` is logged, but its semantic label is not assigned here.

## 6. Server implementation implications

- The success ACK must supply at least the class, reward ID, and amount tuple in each 20-byte record for the observed Client consumer.
- Do not send MissionRewardInfo config rows blindly as ACK records until the grant/selection path is proven; the Client ACK vector is the authoritative post-response update input.
- The legacy Server `Mission.Handle_MissionGiveReward` implementation is not validated as a producer of this new ACK.
- The Server currently has no Reward Step-specific enum/dispatch handler in the inspected legacy source.
- No SQL schema or stored procedure is inferred by this report.

## 7. Verification boundary and next steps

- Static disassembly: completed against the SHA-verified Client.
- External resource cross-check: completed for MissionRewardInfo.
- Server source validation: Reward Step-specific handler gap remains.
- Build: not run.
- Runtime test: not run.
- Live Client verification: not run.
- No production Server code, opcode approval, SQL, or config changed.

Next:

1. Trace the Client packet parser that constructs the success/failure callback arguments and prove the exact ACK wire framing.
2. Trace the writer/owner of validator shared context `+0x00`.
3. Confirm raw 1449 -> logical 1777 Guild Mission refresh mapping and direction before approving it.
4. Map MissionInfo descriptor `+0x0C` in the request.
5. Trace the actual Server grant transaction and persistence contract before implementing the Reward Step handler.


## 2026-12-15 class-2904 ACK branch refinement — no client-side amount application

A direct disassembly of `0x141666400` (called by the success ACK vector consumer `0x141666610`) resolves the class-2904 branch:

- The consumer passes class, RewardID, and amount as EDX/R8D/R9D.
- For class `0xB58` (2904), `0x141666400` branches to `0x1416665DF`, sets EDX to the class value, and calls `0x141667670`. The RewardID and amount registers are not forwarded to this call.
- `0x141667670` performs a lookup/insert in the Client UserPoint manager's ordered tree keyed by that group ID. The inspected path does not add the reward amount to the point balance.
- The separate Client raw1127 request builder `0x141678750` sends the UserPoint group ID (one DWORD) to refresh/query the balance; Helper Shop callsites pass group 2904.

**Updated conclusion:** the Reward Step success ACK's class-2904 row is not itself applied as a local point increment by the observed Client consumer. The Client ensures/refreshes the UserPoint group record; the durable balance must be updated by the Server-side claim transaction before the subsequent balance query. The ACK tuple's amount is still part of the server-supplied record format, but its exact UI/notification role is not assigned. This strengthens the need for a real server-side class-2904 write transaction; it does not identify one.

# Task 32 — Guild Match Raw TX Trace and ACK Submission Diagnostics

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Target server profile:** R187237  
**Scope:** Correct the missing server-to-client Guild Match trace visibility and make the 1642 response path diagnosable. No opcode values or packet body layouts were changed.

## 1. Root cause found

`ClientConnection.EncryptPacket(byte[], bool applyOuterOpcodeTranslation)` previously called `GuildMatchProtocolTrace.Tx(...)` only inside the `applyOuterOpcodeTranslation` block.

The Guild Match success response uses `SendAsyncRaw()`, which calls:

```csharp
EncryptPacket(payload, false)
```

Therefore raw ACK 646 bypassed the only Guild Match TX trace call. The trace file could contain only C->S rows even when the server had prepared and submitted ACK 646. The earlier conclusion that an empty S->C trace meant no ACK had been sent was not justified.

## 2. Changes made

| File | Change |
|---|---|
| `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` | Preserve the existing mapped TX trace path and add a separate raw-wire TX trace path when outer translation is disabled. Change `SendAsyncRaw` to return whether its write command was submitted to the connection actor. |
| `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` | Replace the ambiguous `ACK_SENT` milestone with `1642_ACK_WRITE_SUBMITTED` / `1642_ACK_WRITE_NOT_SUBMITTED`; record explicit `1642_ACK_REJECTED` reasons for malformed body, no guild, missing mode, or unavailable/mismatched guild data. |
| `tools/tests/guildmatch_get_guild_info_ack_acceptance.js` | Add assertions for raw TX trace coverage and distinct ACK submission/rejection diagnostics. |

The success ACK remains unchanged: raw opcode 646, two 32-bit fields (`matchType`, `failedReason=0`), and the existing sequence byte. No speculative failure ACK 1518 was added.

## 3. Diagnostic meaning after this change

- `1642_ACK_REJECTED`: handler intentionally returned without submitting the success ACK; detail contains a fixed rejection reason.
- `1642_ACK_WRITE_NOT_SUBMITTED`: the raw-send method rejected the call or caught an exception before submitting the write command.
- `1642_ACK_WRITE_SUBMITTED`: the write command was submitted through the connection actor's `Tell` call. This is **not** proof of socket delivery or client acceptance.
- S->C trace row for opcode 646: the plaintext packet passed to the encryption/send path was captured before encryption. It establishes the opcode and body bytes the server prepared, not client receipt.

## 4. Validation status

- Source assertions were extended to cover the raw TX branch and ACK outcome labels.
- GitHub Actions runs triggered by these commits failed before reporting any job steps; the Jobs API returned an empty `steps` array. These runs do not establish a compile or test failure and do not establish a successful build.
- No runtime client acceptance is claimed. A local build and a new Friendly War / Zone War click test are still required.

## 5. Next runtime interpretation

After deploying the updated AgentServer, inspect `guildmatch_r187237_trace.tsv` and `guildmatch_r187237_events.tsv` for the same connection:

1. C->S opcode 1306 with mode 9 or 4.
2. C->S opcode 1642.
3. Event `1642_ACK_WRITE_SUBMITTED` or a specific `1642_ACK_REJECTED`.
4. S->C opcode 646 with the exact plaintext body and sequence.
5. Whether the client then emits MAKE_ROOM raw opcode 448.

If 646 appears in S->C but the client still does not send 448, the next investigation is the client-side interpretation of ACK 646 (field order/value or callback/state transition), not RoomServer creation. If the ACK is rejected, the event now identifies the server-side gate.

# R188607 — Misleading R187237 GuildMatch Room Forwarding Log Prefix (2027-01-02)

## Finding

The `R187237 GuildMatch` prefix in the user's AgentServer log was a hard-coded legacy label in generic RoomServer socket forwarding diagnostics. It did **not** identify the active protocol profile and was not emitted by an R187237-only GuildMatch handler.

Source: `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`.

### Exact source evidence before correction

1. RoomServer-to-Agent receive callback, around line 319:
   - The log was guarded only by `CurrentAccount != null && CurrentAccount.GuildNum > 0`.
   - It detected whether the payload was an `RMI1` inner envelope, extracted its opcode, then logged the generic receive/forward path using the hard-coded text `R187237 GuildMatch ROOM_FORWARD_RECEIVED`.
   - Immediately after logging, the same callback stripped the 4-byte `RMI1` envelope header for inner packets and called `SendAsyncRoomInner`; ordinary outer packets went to `SendAsync`.
   - No R187237 profile predicate guarded this diagnostic.

2. Agent-to-Client inner write, around line 514:
   - `SendAsyncRoomInner` logged the hard-coded `R187237 GuildMatch ROOM_SOCKET_WRITE_SUBMITTED` when `CurrentAccount.GuildNum > 0`.
   - The actual write path encrypts/framed the supplied inner payload and submits it to the client socket. The diagnostic is not a GuildMatch handler dispatch.

3. Agent-to-Client outer write, around line 566:
   - The ordinary byte-array `SendAsync` path used the same legacy label and the same `GuildNum > 0` condition.
   - This confirms the label was applied to generic outer traffic too, not only GuildMatch-specific packets.

Therefore any logged-in guild member receiving or sending ordinary RoomServer packets could trigger these messages. The condition did not test RoomKind 79, GuildMatch state, or R187237 profile. That is why an R188607 Atelier session could show the legacy prefix.

### Cross-profile dispatch check

The source has explicit profile checks for protocol-specific dispatch:
- R188607 GuildMatch routes are gated by `isR188607Profile` (raw 561, 1378, and 191 in the inspected receive-dispatch region).
- R187237 packed room and GuildMatch routes are separately gated by `isR187237Profile` (including raw 1885, 80, 1642, 1306, 295, and 1469 in that region).

The misleading forwarding log statements were outside those R187237-only dispatch branches. This source inspection found **no evidence that the prefix itself means R188607 traffic was dispatched through an R187237 GuildMatch handler**. It does not prove every other protocol path is correct; it only resolves the origin and meaning of these three log statements.

## Correction committed

Commit: `7529ab6659010d247ad14fa03c661753de89eebd`

Changed the three generic diagnostics to profile-neutral names:
- `ROOM_FORWARD_RECEIVED`
- `ROOM_SOCKET_WRITE_SUBMITTED` (inner)
- `ROOM_SOCKET_WRITE_SUBMITTED` (outer)

Each now includes the actual `Profile.ProfileId` and `CurrentAccount.GuildNum`, so future logs distinguish the selected profile from the guild-membership condition that enables the diagnostic.

Read-back verification from the branch confirmed all three replacements and no remaining `R187237 GuildMatch ROOM_` string in this source file.

## Relationship to the 15:46:32 Atelier trace

- The three inner packets logged with received sizes 23/7/10 and write payload sizes 19/3/6 still have a consistent 4-byte envelope-header removal explanation.
- The generic forwarding diagnostics show that bytes entered the AgentServer forwarding callback and were submitted toward the client; they do not prove RoomServer handler completion or Client acceptance.
- The `GuildNum > 0` condition explains why the log lines appeared; it does not establish that the Atelier room was a GuildMatch room.
- The separate `usp_HuMongPickBoard_GiveItem` argument-count error remains a Logout stored-procedure/callsite mismatch and is not evidence of an Atelier GuildMatch dispatch failure.

## Proof boundary / next action

Confirmed: origin of the misleading prefix, exact condition that triggers it, generic inner/outer forwarding behavior, and profile-gated R188607/R187237 dispatch branches.

Not yet proven: whether RoomServer processed the specific Atelier entry packets and which response caused the subsequent disconnect. The decisive next evidence remains the RoomServer log for the same connection/room and timestamp (15:46:30–15:46:34), correlated by opcode and room ID.

No DB, packet layout, opcode map, or Client behavior was changed. No Release build or live-client test was performed after the diagnostic label correction.

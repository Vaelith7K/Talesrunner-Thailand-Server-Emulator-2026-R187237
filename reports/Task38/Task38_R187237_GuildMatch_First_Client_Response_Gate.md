# Task 38 — R187237 GuildMatch First Client Response Gate

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Reconcile the observed Friendly War waiting-room trace with the client evidence and remove unsupported assumptions from the GET_PARTY_ID route.

## 1. Runtime sequence actually established

The supplied 2026-12-08 capture establishes this order on one connection:

1. C->S raw 1642, empty body: `GUILDMATCH_GET_GUILD_INFO_REQ`.
2. S->C raw 646, body `09-00-00-00-00-00-00-00`, submitted through the raw-send path (event timestamp 17:35:23.224Z).
3. AgentServer submits the automatic RoomKind 79 room-create request (event timestamp 17:35:23.248Z).
4. C->S raw 1306, 8-byte value 4: `GUILDMATCH_PROTOCOL` (protocol dump timestamp 00:35:23.250 local).
5. RoomServer/AgentServer submit the standard room-entry response chain, including room-inner 669.
6. No subsequent raw 80, 1459, 1469, 295, or 448 request is present in the supplied time window.
7. The client remains at the visible “กำลังเตรียม” state.

The trace proves server-side packet preparation / actor queue submission, not socket delivery or client callback acceptance. It also does not prove that the absence of raw 448 is a defect: the current implementation creates the waiting room automatically after raw 1642.

## 2. GET_GUILD_INFO ACK 646 evidence boundary

The R187237 CSV says ACK 646 has descriptor `b4 b4`, i.e. two 4-byte fields. The client binary static strings recorded in Task22 include:

- `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo`
- `CTRNetEventHandler::onRecvGuildMatchGetGuildInfo`
- `eServer_GUILDMATCH_GET_GUILD_INFO_ACK onRecvGuildMatchGetGuildInfo (%d)(%d)`
- `CTRNetEventHandler::onRecvGuildMatchGetGuildInfoFailed`

These are consistent with a two-integer success callback, but they do not by themselves prove field read offsets, field semantics, signedness, valid values, or callback state transitions. The generic string mentioning `eGuildMatchType` and `eFailedReason` is suggestive, not a substitute for the actual callback instructions.

The current server body `09-00-00-00-00-00-00-00` corresponds to little-endian values 9 and 0. The later raw-1306 value 4 shows that the client emitted another GuildMatch protocol packet after the ACK was queued; it does not prove that the room/lobby UI accepted all subsequent state transitions.

## 3. GET_PARTY_ID correction

The CSV descriptor for ACK 1991 is `b8`. It establishes an 8-byte body only. It does **not** prove that the body is two int32 fields (room ID and result), even though the legacy serializer writes those values.

Task37's initial raw-1991 serializer was therefore speculative. The current branch has been corrected:
- raw 80 remains intercepted before the legacy switch;
- the empty request body is validated;
- the current room is inspected for diagnostics;
- ACK 1991 is withheld with reason `ack_1991_body_semantics_unverified`;
- the speculative serializer and its project compile entry have been removed;
- the acceptance test now enforces fail-closed behavior.

Raw 80 was not present in the supplied runtime capture. Do not describe this latent route as the cause of the current stall.

## 4. Current safe implementation state

- Raw 1642 handler still sends the provisional raw 646 response with two int32 values (mode, zero failure value) and then submits the existing RoomKind 79 room-create pipeline.
- Raw 1306 remains a diagnostic mode cache; no legacy search/action dispatch is activated.
- Raw 80 is explicitly intercepted but ACK 1991 is withheld.
- Raw 1459, 1469, and 295 remain guarded according to their body-evidence gates.
- No generic opcode mappings were added for these GuildMatch routes.

## 5. Next decisive reverse-engineering target

The next work item is the R187237 client receive callback for raw 646, not more room packet logging. Recover the function containing the client log string at file offset `0x00E112A0` (Task22) and determine:

1. exact reads from the ACK body (offset, width, signedness);
2. branch conditions for success/failure;
3. whether the callback merely records a result or triggers another request / UI transition;
4. whether the UI waits for an additional room or party message after the callback.

Then inspect the request writer for raw 80 and the receive callback for raw 1991. Only activate ACK 1991 after the client reader proves its body.

A disassembler/decompiler view or instruction-level xref output from the exact R187237 executable is required for this step. The opcode CSV and static strings alone cannot supply the missing semantics.

## 6. Validation status

- Source reconciliation: completed.
- Raw-80 route: fail-closed and covered by static acceptance assertions.
- ACK 646: still provisional; no client parser proof.
- ACK 1991: not emitted.
- Build: not verified. Recent GitHub Actions jobs have failed before exposing runner steps; no successful compile/test is claimed.
- Runtime fix: not claimed. The supplied client still stalls at “กำลังเตรียม”.

# Task 37 — R187237 GuildMatch GET_PARTY_ID Raw Route

**Repository:** `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
**Branch:** `work/r187237-room-inner-opcode-compat`  
**Scope:** Complete the isolated R187237 raw-wire route for GET_PARTY_ID without enabling a broad RX/TX opcode mapping.

## Evidence

The tracked R187237 opcode manifest defines:

| Wire opcode | Name | Body |
|---:|---|---|
| 80 | `eServer_GUILDMATCH_GET_PARTY_ID_REQ` | empty |
| 1991 | `eServer_GUILDMATCH_GET_PARTY_ID_ACK` | `b8` |

The active AgentServer dispatch previously intercepted raw 1642, 1306, 295, 920, 1459 and 1469, but not raw 80. The legacy enum switch contains `eServer_GUILDMATCH_GET_PARTY_ID_REQ = 798`; because raw 80 was not in the approved RX translation list and had no raw interception, a R187237 raw 80 request did not reach `Handle_JoinGuildMatch`.

The existing legacy response serializer writes the GuildMatch room ID, integer success value 1, and the packet sequence byte. The current R187237 CSV `b8` contract supports exactly the two 4-byte body fields (room ID and result); the sequence byte remains the transport packet sequence.

AgentServer's room-list parser already stores the RoomServer-provided `GuildMatchRoomID` on the specific AgentServer `NormalRoom` entry. The account's `CurrentRoomId` identifies that room session. The static `Rooms.GuildMatchRoomID` field is a global allocator/counter and is not the current user's room ID.

## Changes

1. Added raw opcode 80 interception in `ClientConnection.HandleReceived` before the legacy enum switch. No general RX mapping was approved or enabled.
2. Added `Handle_GetPartyIdRequest`:
   - requires an empty request body;
   - requires a logged-in guild member already in a room;
   - resolves `Rooms.GetRoom(account.CurrentRoomId)`;
   - requires RoomKindID 79, a positive per-room GuildMatchRoomID, and a non-empty guild name;
   - submits raw ACK 1991 with the current room's ID and result 1 through `SendAsyncRaw`;
   - records distinct reject / submitted / not-submitted diagnostics.
3. Added `GuildMatchGetPartyIdAck.cs`, serializing raw opcode 1991, two int32 fields, and the sequence byte.
4. Added the serializer to the explicit .NET Framework AgentServer project compile list.
5. Added a static acceptance test and wired it into the existing Windows CI workflow.

## Validation

Eight source-level checks passed against the committed branch:
- raw 80 interception before the legacy switch;
- empty-body validation;
- current room lookup and RoomKindID 79 guard;
- no use of the global room ID counter;
- raw 1991 serializer fields;
- CSV request/ACK descriptors;
- explicit project compile inclusion;
- acceptance test wired into CI.

The GitHub Actions run for the workflow update failed before any steps were reported; the job API returned an empty step list and the log artifact was unavailable. This is not a successful build and does not establish a compiler or test result.

## Runtime limitation

The previously supplied runtime capture did **not** contain raw 80. Therefore this change closes a confirmed missing dispatch route if/when the Client sends raw 80, but it does not by itself prove that this is the cause of the current `กำลังเตรียม` stall. It must not be described as a runtime fix until a subsequent capture shows:

1. RX raw 80 with an empty body;
2. ACK raw 1991 submitted with the GuildMatchRoomID belonging to that user's current RoomKind 79 room;
3. Client proceeds beyond the waiting-room preparation state.

Do not add 80→798 to the general approved RX map or 706→1991 to the general approved TX map: the dedicated raw handler deliberately isolates this GuildMatch-specific route.


## Correction — fail-closed follow-up

The initial Task 37 implementation treated the `b8` descriptor as two `int32` fields based on the legacy serializer. That inference was not justified: `b8` establishes an 8-byte width, not two field boundaries or semantic values. The legacy serializer is not proof of the R187237 client reader.

A follow-up correction therefore:
- retains the explicit raw-80 interception so the request cannot fall through to an unrelated legacy opcode;
- validates and diagnoses the empty request/current RoomKind 79 room;
- withholds ACK 1991 until the R187237 receive parser or authoritative response capture establishes its field layout;
- removes the speculative `GuildMatchGetPartyIdAck` serializer and its project compile entry;
- changes the acceptance test to require fail-closed behavior.

**The original implementation section above is historical; the current branch state is fail-closed and does not emit ACK 1991.** Task 37 must not be cited as evidence that the GET_PARTY_ID response is implemented or runtime-correct.

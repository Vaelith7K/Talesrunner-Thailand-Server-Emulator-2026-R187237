# Task52 — R187237 GuildMatch RegistMatch → SearchingPartyStart Chain

## Scope

Reconstruct the client/server transition immediately before the SearchingPartyStartACK callback. This report combines client disassembly, R187237 opcode manifest, AgentServer dispatch, RoomServer inner dispatch, and the existing serializers. It does not activate a new opcode mapping or change packet behavior.

## Client identity

- File: trgame_unpacked.exe
- Size: 49,935,360 bytes
- SHA-256: caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922
- ImageBase: 0x140000000

## 1. Client sends the room-inner RegistMatch request

Client function 0x14068E910 constructs a packed room request:

- outer wire opcode: 1885 (packed room envelope);
- inner room wire opcode: 1348 (eRoom_GUILDMATCH_REGIST_MATCH_REQ);
- body begins with a 16-bit mode from BX;
- next it writes an 8-byte value from the client object at offset +0x9450;
- when mode == 3, it additionally writes a 32-bit zero;
- sends through the normal client packet-send helper at 0x1406705A0.

This is a client-side sender, not a server guess. The full meaning of the 8-byte field is not established by this pass. The existing RoomServer handler reads mode (Int16) and then one Int32; it ignores the remaining request bytes.

R187237RoomOpcodeTranslator maps inner wire 1348 to legacy RoomOpcodes value 996, named eRoom_GUILDMATCH_REGIST_MATCH_REQ.

## 2. RoomServer responds with RegistMatch ACK

RoomServer dispatches eRoom_GUILDMATCH_REGIST_MATCH_REQ to RoomServerHandle.Handle_StartGuildMatching.

That handler:

1. reads the 16-bit mode;
2. reads one additional Int32;
3. counts ready non-master players, excluding Attribute == 3;
4. computes canStart as readyNonMasterCount + 1 == GuildMatchPartyMemberCount;
5. broadcasts GameRoom_StartGuildMatching(mode, canStart).

GameRoom_StartGuildMatching serializes:
- inner room opcode eRoom_GUILDMATCH_REGIST_MATCH_ACK;
- 16-bit mode;
- one-byte boolean canStart.

R187237RoomOpcodeTranslator maps legacy 1613 to client room wire 300 for eRoom_GUILDMATCH_REGIST_MATCH_ACK.

The configured GuildMatchPartyMemberCount is loaded from the database setting tblserversettinginfo. Its actual value is not present in the repository, so this report does not assume the value.

## 3. Client callback 0x141523420 sends outer SearchingPartyStart_REQ

The callback function at 0x141523420 has the diagnostic onRecvGuildMatchRegistMatchOK() and is in the observed GuildMatch callback-pointer sequence (slot 15).

Its relevant behavior:

- receives mode in EDX and a boolean-like canStart value in R8B;
- applies the GuildMatch UI/room-kind guards;
- only enters the request-send branch when canStart is true and mode is nonzero;
- constructs outer client wire opcode 1459 (0x05B3);
- writes the 16-bit mode immediately after the opcode;
- submits the request through the client send helper.

Therefore the outer 1459 request body is exactly 2 bytes: one little-endian Int16 mode, followed by the normal frame sequence byte outside the body.

This aligns with the existing AgentServer GuildMatchHandle.Handle_LookingForGuildMatch, which reads an Int16 mode and forwards RM_LookingForGuildMatch to RoomServer.

## 4. Existing AgentServer route currently blocks that request

ClientConnection currently intercepts raw wire 1459 before the legacy logical-opcode switch and sends it to GuildMatchR187237Handle.Handle_UnmappedStageRequest. That handler records the milestone and deliberately withholds the request.

The existing legacy switch already has a handler case for eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ, and GuildMatchHandle.Handle_LookingForGuildMatch already implements the Int16 mode → RM_LookingForGuildMatch route. However, the raw 1459 interception prevents that handler from being reached.

The client opcode manifest identifies:
- wire 1459 = eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ;
- logical 1216 = eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ.

The pair exists in the full name-matched manifest but is not currently in ApprovedRxEntries. Any change must preserve the project's fail-closed mapping/dispatch policy rather than silently activating the whole manifest.

## 5. Existing server ACK serializer and missing TX approval

RoomServer/RoomServer.Packet.Send/LookingForGuildMatch.cs already serializes:
- logical opcode 620 (eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK);
- Int16 mode;
- byte value 1.

The full R187237 opcode manifest identifies wire 1150 = eServer_GUILDMATCH_SEARCHING_PARTY_START_ACK, logical 620. Client callback slot 12 is the SearchingPartyStartACK callback and receives the mode/boolean argument pair expected by the ACK serializer.

However, logical 620 → wire 1150 is not currently present in ApprovedTxEntries. It is not enough for the pair to exist in the name-matched All manifest; the runtime TX resolver only uses the approved list. No TX activation is made in this task.

## 6. What the current runtime trace does and does not tell us

The prior trace contains no visible outer raw 1459 and no server write for inner 300. However, the old diagnostic path only logged incoming packed-room frames as a generic debug line and did not put the inner wire opcode into guildmatch_r187237_events.tsv. Consequently, the absence of a 300 server write does not distinguish:
- client never sent inner 1348;
- AgentServer received 1348 but RoomServer did not dispatch it;
- RoomServer dispatched it and calculated canStart=false;
- client received inner 300 but did not enter the callback due another guard.

Task53 adds metadata-only inbound tracing for inner 1348 and logs the exact RoomServer readiness calculation. It records no packet body.

## 7. Current best-supported chain

1. Client sends outer 1885 containing inner 1348.
2. AgentServer forwards the packed inner packet to RoomServer.
3. RoomServer translates 1348 → 996 and handles RegistMatch_REQ.
4. RoomServer sends inner 300 with mode + canStart.
5. Client callback onRecvGuildMatchRegistMatchOK runs.
6. If canStart is true and mode is nonzero, Client sends outer 1459 with a 2-byte mode body.
7. AgentServer should route 1459 to the existing Handle_LookingForGuildMatch path.
8. RoomServer sends logical outer ACK 620 with mode + byte 1.
9. The R187237 client must receive wire 1150 to enter the SearchingPartyStartACK callback.

The client sender at 0x14068E910, callback body at 0x141523420, RoomServer handler, and serializers independently support the sequence and field contracts. However, the exact receive-dispatch edge that invokes callback slot 15 from inner wire 300 has not yet been recovered; the semantic connection is strongly indicated by the callback diagnostic and matching mode/canStart fields, but is not claimed as a proven dispatcher xref. Steps 7–9 expose two current runtime gates (raw 1459 withheld; TX 620→1150 not approved). The actual live traversal of the chain is not yet observed.

## 8. Safe changes made in this investigation

Only diagnostic instrumentation was added:
- AgentServer records metadata-only event ROOM_INNER_REGIST_MATCH_REQ_REACHED when it receives inner wire 1348 inside outer wire 1885.
- RoomServer logs readyNonMasterCount, requiredPartyMembers, mode, and canStart when Handle_StartGuildMatching runs.
- No packet body is logged by the new event.
- No raw dispatch, resolver approval, serializer, or gameplay state transition was changed.

## Decision / next action

The next runtime evidence should determine whether inner 1348 reaches AgentServer/RoomServer and what canStart evaluates to. Only after that should the operator decide whether to authorize:
- RX route 1459 → logical 1216 (or the equivalent explicitly guarded raw handler);
- TX route logical 620 → wire 1150.

Do not emit ACK1150 under an unapproved mapping and do not bypass the resolver gate. Keep unrelated unknown ACKs fail-closed.

## Validation limits

Static client disassembly, source inspection, opcode manifest inspection, and metadata-only instrumentation changes. No C# build, automated test execution, packet capture, or live client acceptance is claimed.


## Follow-up diagnostics committed (Task53)

Task53 adds metadata-only AgentServer tracing for packed-room inner wire 1348 and a RoomServer readiness log showing readyNonMasterCount, requiredPartyMembers, mode, and canStart. It does not capture the request body or change dispatch/translation behavior. See [Task53](../Task53/Task53_R187237_GuildMatch_RegistMatch_Trace_Instrumentation.md).


## Correction after implementation review (Task54)

The earlier statement in section 4 that raw 1459 should reach `Handle_LookingForGuildMatch` was incorrect. The R187237 raw/logical route was rechecked against the actual AgentServer switch and both GuildMatch handler implementations:

- raw 1459 resolves to logical 1216 (`eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ`);
- the existing ClientConnection logical 1216 case calls `GuildMatchHandle.Handle_PickGuildForMatch`;
- that handler reads Int16 mode and forwards `RM_PickGuildForMatch`;
- RoomServer's `Handle_PickGuildForMatch` increments `RandomSearchTime`, sends `CannotFindGuildForMatch` (logical retry opcode 411), and cancels the search after seven attempts;
- it does **not** send logical 620.

The distinct `Handle_LookingForGuildMatch` route belongs to logical `eServer_GUILDMATCH_OBSERVER_ENTER_ROOM_RESERVATION_REQ` (1733). Its RoomServer emitter writes logical 620 with Int16 mode + one-byte status; TX mapping 620 → 1150 translates that ACK at the AgentServer egress boundary. Therefore TX 620 → 1150 is a separate ACK mapping and must not be described as the direct response to raw 1459.

Task54 authorizes and activates RX 1459 → 1216 and TX 620 → 1150, and removes raw 1459 from the withhold gate. The actual 1459 route now follows the existing logical 1216 handler. See [Task54](../Task54/Task54_R187237_GuildMatch_SearchingParty_Start_Activation.md) for the exact change and remaining boundaries.

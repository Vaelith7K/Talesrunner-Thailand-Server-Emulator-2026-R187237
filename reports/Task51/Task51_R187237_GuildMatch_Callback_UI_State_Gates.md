# Task51 — R187237 GuildMatch Callback UI-State Gates

## Scope

Trace the preconditions and UI-state writes in callback slots 12, 22, and 23 after Task50 identified their concrete interface implementations. This is static analysis of the same unpacked R187237 client. No server code or packet serializer is changed.

## Input identity

- File: trgame_unpacked.exe
- Size: 49,935,360 bytes
- SHA-256: caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922

## Shared room-kind gate

The three callback bodies inspect the room-kind DWORD at context offset +0x174. The disassembly accepts:

- 0x4F and 0x50 (decimal 79 and 80);
- 0x8F and 0x90 (decimal 143 and 144);
- 0xB9 and 0xBA (decimal 185 and 186).

The latter four values are implemented by a range check from 0x8F through 0xBA followed by a bit-test mask 0xC0000000003, which selects offsets 0, 1, 42, and 43. The callbacks then require the associated room/account state DWORD at offset +0xD4 to equal 10 before entering the GuildMatch interface path.

This is relevant to the observed RoomKind 79 waiting room: 79 is explicitly in the callback's accepted room-kind set. It does not prove that any callback was actually dispatched during the user's run.

## Slot 12 — SearchingPartyStartACK

Function: 0x141524160.

- Receives an integer in EDX and a boolean-like byte in R8B; both are preserved and forwarded to the interface method at +0x18.
- Requires a non-null callback context object, non-null room/UI object, accepted room kind, and state DWORD +0xD4 == 10.
- Performs the runtime cast from CTRGameRoomUIBase to CGuildMatchRecvInterface.
- Calls interface vtable offset +0x18.
- After the interface call, if the boolean argument is true, writes DWORD 5 at returned UI state offset +0x90; otherwise sets byte +0xA9 to 1.
- The callback emits the diagnostic onRecvGuildMatchSearchingPartyStartACK.

The concrete +0x18 implementations in both standard and Occupation GuildMatch UI classes contain their own SearchingPartyStartACK diagnostics (Task50).

## Slot 22 — semantic event unresolved

Function: 0x141524260.

- Requires non-null callback context and UI object.
- Applies the same room-kind allowlist and state DWORD +0xD4 == 10 gate.
- Calls a state helper and sets byte +0xAC to 1.
- Performs the runtime cast and invokes interface vtable offset +0x20.
- Does not contain a direct event-name diagnostic in the callback body.

Task50 found that the +0x20 implementation is different by concrete UI type:
- standard GuildMatch Party: onRecvGuildMatchSearchingPartyRetry diagnostic;
- Occupation GuildMatch Party: diagnostic "recv GuildMatchArea Point Info !!".

Therefore slot 22 is a mode-dependent UI callback path. Do not assign a single network event name from one implementation alone.

## Slot 23 — SearchingMatchStop

Function: 0x141524320.

- Requires non-null callback context and UI object.
- Applies the same room-kind allowlist.
- Calls state helpers to clear byte +0xAC and byte +0xA9, and writes DWORD 1 at UI state offset +0x90.
- Requires room/account state DWORD +0xD4 == 10 before the GuildMatch interface call.
- Performs the runtime cast and invokes interface vtable offset +0x28.
- Emits the SearchingMatchStop diagnostic.

This path is consistent with a stop/cleanup transition in the GuildMatch UI, but the exact meaning of each state field is not named in the binary.

## Relevance to the current waiting-room investigation

- The client's GuildMatch callback family explicitly supports RoomKind 79, so the current room kind is not excluded by these callback guards.
- The client has distinct callback/UI transitions for SearchingPartyStartACK and SearchingMatchStop.
- Slot 22 is a polymorphic path with standard-party retry behavior and Occupation area-point-info behavior.
- These callbacks are downstream of packet receive dispatch. This analysis does not identify the incoming wire opcodes, body layouts, or whether the current server is expected to send any of these events immediately after room entry.
- The user's trace showing the room-entry inner packets followed by no further GuildMatch request remains compatible with a missing server-to-client event, but this report does not prove that such an event is required or identify its opcode.

## Engineering decision

Do not add a guessed SearchingPartyStartACK, slot-22 event, or SearchingMatchStop packet to the server. First identify the receive-dispatch registration/opcode and wire body, or capture a successful reference-client exchange. Keep ACK646 unchanged, raw80 fail-closed, and ACK1991 withheld.

## Validation limits

Static disassembly and .pdata function-boundary checks only. No server source changed. No C# build, automated test, runtime packet capture, or live client acceptance test is claimed.

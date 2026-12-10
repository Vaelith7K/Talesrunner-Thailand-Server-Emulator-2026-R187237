# Task89 — R187237 Raw295 minimum-frame and password-boundary validation fix

## Problem found

Task87 established the Client's standalone Raw295 body:
- 3 x Int32 fields;
- Int16 password length;
- password bytes;
- trailing Int64 PartyID;
- final packet sequence byte.

AgentServer's `ClientConnection.HandleReceived` constructs `PacketReader(data, 0)`, consumes the 2-byte opcode with `ReadLEUInt16()`, then dispatches the same reader. `PacketReader.Remaining` is `Size - Offset`, and the backing packet includes the final sequence byte.

Before this task, `Handle_EnterRoomForGuild` checked `Remaining < 15` and bounded the password with `Remaining - 15`. That did not reserve the complete 8-byte PartyID trailer plus sequence byte. A truncated frame could pass the preliminary check even though the Client's known Raw295 sender always emits the full trailer.

## Change

In `AgentServer/AgentServer.Packet/GameRoomHandle.cs`, the parser now defines:

```csharp
const int fixedHeaderAndTrailerBytes = 12 + 2 + 8 + 1;
```

It rejects:
- frames with fewer than 23 bytes remaining after the opcode;
- negative password lengths;
- password lengths larger than `Remaining - 23`.

The parser still reads only the three Int32 fields, password length, and password. It deliberately leaves the trailing PartyID opaque and unread. No equality check, authorization rule, or PartyID interpretation was added.

## Acceptance coverage

Updated `tools/tests/guildmatch_party_id_raw_dispatch_acceptance.js` to load Task88 and assert:
- the complete Raw295 room-entry response/lifecycle findings remain documented;
- the 23-byte fixed header/trailer calculation is present;
- the parser enforces the minimum and password bounds;
- the parser does not call `ReadLEInt64()` or infer PartyID semantics.

Static connector checks passed for the changed source, acceptance assertions, receive-reader offset, and `PacketReader.Remaining` definition. Boundary arithmetic was checked for password lengths 0, 1, 4, and 12; valid frames pass and a one-byte-short frame rejects in each case.

## Limits

The full Node acceptance suite was not run against a local checkout, and no C# build or live Client test is claimed. The GitHub Actions environment previously had no assigned runner, so this change remains uncompiled in this workflow. Client testing remains deferred until a real build is available.

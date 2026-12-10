# Task60 — R187237 SEARCHING_PARTY_START_REQ Raw 1459 Body Verification

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Executive finding

The CSV row for raw 1459 (`eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ`) has no body descriptor, but direct Client disassembly proves the request writes a **2-byte Int16 field** after the opcode.

Sender function VA: `0x141523420`  
Function's diagnostic name: `CTRNetEventHandler::onRecvGuildMatchRegistMatchOK()`

The packet construction path:

| VA | Operation |
|---|---|
| `0x141523420` | Function entry |
| `0x141523442` | Save incoming `r8b` flag |
| `0x141523446` | Save incoming `edx` argument into `ebx` |
| `0x14152355B` | Obtain packet/network buffer |
| `0x141523580` | Write UInt16 opcode `0x05B3` = 1459 at packet header offset +8 in the internal buffer |
| `0x1415235AB` | Write the saved `bx` value as a 16-bit field immediately after the opcode |
| `0x1415235C6` | Submit through network send helper `0x1406705A0` |

The body field is therefore exactly **Int16**, and the body length constructed here is 2 bytes. The CSV's empty descriptor was incomplete for this request and must not be used as proof of an empty body.

## 1. Guard / call context

The sender checks a current room context and permits RoomKind 79 (0x4F) in the relevant branch. It also has a guarded alternative room-kind range and a secondary predicate. The packet is emitted on the `r8b != 0` branch; the alternate branch does not execute this same 1459 packet construction.

The sender function's diagnostic string identifies the callback as `onRecvGuildMatchRegistMatchOK()`. This ties the request path to the client-side GuildMatch registration-success flow. It does not establish the exact business meaning of the 16-bit argument beyond its width and source register.

## 2. Existing Server path compatibility

Current branch configuration:

- `R187237OpcodeTable`: raw 1459 → logical 1216.
- Logical 1216 is `eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ`.
- `ClientConnection` allows raw 1459 through the single RX translation boundary rather than consuming it in the unmapped-stage gate.
- `GuildMatchHandle.Handle_PickGuildForMatch` reads one Int16 from the Client packet.
- AgentServer forwards that Int16 through `RM_PickGuildForMatch`.
- RoomServer `Handle_PickGuildForMatch` consumes the forwarded Int16.

Thus the existing 2-byte parser shape is compatible with the Client sender's verified width. No raw 1459 handler rewrite is required on the basis of this body finding.

The field's exact semantic name should remain conservative until more caller evidence is available. The legacy code calls it `mode`; the Client evidence here proves only a 16-bit argument passed through the registration-success sender.

## 3. Important distinction from raw 1469

Raw 1459 is not the same request as raw 1469:

- 1459: UInt16 opcode + Int16 body field; existing logical parser consumes Int16.
- 1469: UInt16 opcode + Int16 status + Int64 PartyID; legacy Int16 + Int32 parser is incompatible and remains fail-closed.

Do not use the 1459 compatibility result to justify enabling 1469.

## 4. Source change

No runtime code change was required. The existing 1459 route and parser are retained. This report corrects the incomplete CSV-only body assumption with direct binary evidence.

## Validation boundary

Static disassembly and source inspection only. No live Client test, C# build, Node test execution, or Actions success is claimed.

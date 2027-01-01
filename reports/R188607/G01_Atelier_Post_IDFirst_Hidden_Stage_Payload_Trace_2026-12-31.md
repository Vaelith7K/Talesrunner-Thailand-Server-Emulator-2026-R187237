# G01 Atelier — Post-ID-first hidden-stage result and raw2117 payload trace

Date: 2026-12-31  
Target: R188607 / EventType34 / TypeID47 (2025 Atelier)  
Branch: `work/r187237-room-inner-opcode-compat`

## 1. New live result

The user retested after the raw2117 serializer was corrected to the Client-proven ID-first row order and reports that the ten Atelier stage buttons **still do not appear**.

This moves the investigation beyond the earlier claim that the previous strings-first interpretation alone explained the blank stage list. It does not by itself prove which executable revision the running AgentServer used; no running-process build hash or new post-correction runtime packet capture was supplied with this visual result.

## 2. Important limitation in the previous 12:27 trace

The earlier 12:27:35 line showed:
- logical ACK 2125 → raw wire 2117;
- mapping applied;
- payloadBytes=93 and frameBytes=103;
- TCP write submission on the same connection as the PartyType148 gate.

The 93-byte length is **not a discriminator for field order**. Reordering an Int32 row ID and three strings preserves the total byte count. That earlier length therefore cannot establish that the corrected ID-first serializer was the code actually running.

## 3. Diagnostic added

Updated `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` so the R188607-only SeasonChannelSchedule TX log now includes `logicalPayloadHex`, generated from the original logical payload byte array via `BitConverter.ToString(payload)`.

The trace remains limited to logical `eServer_SEASON_CHANNEL_SCHEDULE_ACK` and is emitted after `Tcp.Write` is queued. It records the pre-encryption logical packet (therefore the first two bytes are logical opcode 2125, not raw wire opcode 2117); the body bytes are the exact bytes constructed by the current Serializer before outer TX mapping/encryption.

For the active single-row ServerSetting case, the expected leading logical bytes are:

```
4D-08             logical opcode 2125 (0x084D), little-endian
01-00-00-00       rowCount = 1
01-00-00-00       rowId = 1
13-00              Start string byte length = 19
...` 
```

The expected following field sequence is Start bytes, UInt16 length 19 + End bytes, UInt16 length 39 + RoomKinds bytes. The complete record must decode as:
`rowId=1` → `Start` → `End` → `RoomKinds=392,393,394,395,396,397,398,399,400,402`.

Do not compare the first two logged bytes to 2117; the log is deliberately pre-mapping. The separate fields `logical=2125 raw=2117 map=true` continue to describe the outer TX mapping.

## 4. Acceptance verification

Updated `tools/tests/r188607_season_channel_schedule_wire_layout_acceptance.js` to require the targeted payload-hex field and `BitConverter.ToString(payload)` source.

Executed the committed test body in a V8 harness against the exact GitHub-readback contents for all six files it reads:
- result: **PASS 23/23**;
- this is V8 in-memory source acceptance, not a Node process launched from a checkout;
- no C# Release build, GitHub Actions run, deployed AgentServer build identity, or post-instrumentation live Client test is claimed.

Commits:
- payload trace: `0617cef6407481059cbec3ab723bf89e71f07059`
- acceptance check: `774732ec34b07be5b6f1840b32e2443d225aaa57`

## 5. Current proof boundary and next decision

Already established:
- raw957 PartyUserInfo path reaches the Type47 gate with PartyType148/SubPartyType0 in the earlier capture;
- ServerSetting row id1 contains all ten Atelier RoomKinds;
- earlier raw2117 was submitted through `Tcp.Write`;
- Client raw2117 parser reads rowId first, then three strings;
- raw2117 parser wrapper forwards the row vector to parser/list object `+0x30` receiver virtual slot `+0xC0` only when that receiver pointer is non-null.

Still unknown:
- whether the currently running AgentServer actually emitted the corrected ID-first payload;
- whether the R188607 Client received/decrypted and parsed that payload;
- whether parser/list object `+0x30` is non-null at callback time;
- the concrete receiver vtable and implementation at `+0xC0`;
- whether the Schedule consumer updates the TypeID47 selector/stage UI.

Next runtime discriminator: rebuild/restart the current AgentServer source, open EventChannel once, and preserve the exact `R188607 SeasonChannelSchedule TX submitted ... logicalPayloadHex=...` line. Decode the first 10 bytes and field lengths before pursuing more native code:
- correct ID-first prefix: `4D-08-01-00-00-00-01-00-00-00-13-00`;
- if the payload differs, fix the server build/configuration or serializer path first;
- if it matches and buttons remain hidden, stop changing Server row values/RoomKinds and move to Client listener attachment and virtual `+0xC0`. Further exact-address work requires the exact R188607 executable or a complete IDA/Ghidra disassembly export to be available in the active analysis workspace; do not invent addresses from the existing report.

## 6. No speculative changes

No DB rows, RoomKind values, PartyType logic, Schedule row ID, date values, GUI resources or Client binary were changed. PartyInfo and TodayGame ACK bodies remain separate paths; there is no proven dependency tying either ACK to the visibility of the ten stage buttons.

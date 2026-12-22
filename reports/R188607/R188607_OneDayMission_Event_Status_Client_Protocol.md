# R188607 OneDayMission Event Status — Client Request/ACK Parser Contract

- Recorded: 2026-12-23
- Server repository: Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237
- Server branch: work/r187237-room-inner-opcode-compat
- Client research repository: Vaelith7K/TalesRunner-R188607-Server-Research
- Client Research revision: 9be91d63932e102f3f6e887f44d81dd665279d94
- Client binary: trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4
- Client resource: script/mission/essenonedaymissiongroupinfo.txt, blob SHA fc65b24709cf6cd6723a913d2d442d693f4abc55
- Evidence level: direct static Client executable disassembly and resource inspection, Server source inspection, and GitHub source/readback assertions. No Node test execution, Windows build, deployed DB query or live Client test is claimed.

## 1. Request mapping and Client builder

The R188607 opcode manifest names raw 1123 as eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_REQ, mapped to logical 205. The Client builder is at 0x140703250 in the SHA-256-identified executable.

Disassembly confirms:
- 0x140703516 writes outer opcode 0x0463 (1123, UInt16).
- 0x140703541 writes one Int32 value 6 immediately after the outer opcode.
- 0x14070355B calls Client network send helper 0x1406E8F90.

Therefore the application request body in this builder is one Int32 selector with value 6. The semantic name of this selector is not established; do not relabel it a mission group, PGNum or DB key merely because the old Server handler calls it group.

## 2. Success ACK raw756 parser

The receive dispatcher maps raw opcode 756 to branch 0x1406CFC4D. That branch constructs a record, calls parser helper 0x140761FA0, then calls CTRNetEventHandler vtable offset +0x7E0 (slot 252).

Parser helper 0x140761FA0 and its string helper 0x1406BC330 establish this exact body layout after outer raw756:

Wire schema: type:Int32, value:Int32, flag:Byte, valueA:Int64, valueB:Int64, stringLength:UInt16, stringBytes.

| Field | Offset in ACK body | Wire type | Client behavior / evidence |
|---|---:|---|---|
| type | 0x00 | Int32 | First record value; callback validates it before storing. |
| value | 0x04 | Int32 | Copied to OneDayMission manager +0x54; business meaning unresolved. |
| flag | 0x08 | Byte | Normalized as byte == 1, then copied to manager +0x58. |
| valueA | 0x10 | Int64 | Copied to manager +0x60; meaning/unit unresolved. |
| valueB | 0x18 | Int64 | Copied to manager +0x68; meaning/unit unresolved. |
| stringLength | 0x20 | UInt16 | Read by 0x1406BC330; parser rejects lengths above 0xFF35. |
| stringBytes | 0x22 | Byte array of stringLength bytes | Stored as the record string and copied to manager +0x70. Encoding/business meaning is not established by this pass. |

The fixed minimum payload is 4 + 4 + 1 + 8 + 8 + 2 = 27 bytes when stringLength=0. This corrects the earlier assumption that the existing 27-byte Server response had an unmeasured or incompatible size: its size is exactly the parser fixed minimum when the trailing string is empty.

## 3. Callback accepted values and UI path

The slot-252 callback target is 0x1415EC610 (CTRNetEventHandler OneDayMission status consumer). It accepts type==3, or type values 4, 5, and 6; other values return without applying the record. Accepted values are copied into the CTROneDayMissionManager singleton record fields:

| Manager offset | Value copied from ACK |
|---:|---|
| +0x50 | type |
| +0x54 | value |
| +0x58 | normalized flag |
| +0x60 | valueA |
| +0x68 | valueB |
| +0x70 | string |

When type==6, the callback enters an additional UI path. It checks OneDayMission UI/controller pointers and state bits (including controller state +0x7C == 3 and a flag on the UI pointer at +0x5120) before calling UI update routine 0x1413CC990. This is a special type-6 branch, not proof that request selector 6 should be echoed into response type.

Important distinction: the request Int32 selector 6 and the response first Int32 type are on opposite sides of the protocol. The Client parser proves the response field is a type discriminator; it does not prove that the request selector must be copied into it.

## 4. Failed ACK raw1625 parser

Raw opcode 1625 maps to logical 1400 (eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_FAILED_ACK). Its receive branch begins at 0x1406CFCA1, reads an Int16 via helper 0x1402DDEB0, sign-extends it, and invokes vtable offset +0x7E8 (slot 253). The target seen at 0x1415EC6E0 is a short jump to the OneDayMission manager getter. The semantic meaning of the signed Int16, status/error enumeration, and resulting UI effect remain unresolved.

Do not use raw1625 as a generic fallback for raw756 or invent an error code.

## 5. Why the existing 27-byte Server placeholder is unsafe for R188607 selector6

The existing OnedayMission_EventStatusAck writes its constructor first Int32 argument, then ns.Fill(23). For a selector-6 request, the old UnknownHandle.Handle_FF5602 echoes 6 into the first Int32. The Client consequently sees:

| Parsed field | Placeholder value |
|---|---:|
| type | 6 |
| value | 0 |
| flag | false |
| valueA | 0 |
| valueB | 0 |
| stringLength | 0 (empty string) |

The byte framing is parser-compatible, but none of those response values is backed by an authoritative R188607 OneDayMission state source. More importantly, type 6 is accepted and can enter the Client special UI path. The old response must therefore not be described as a valid empty status or as proof that the mission state is complete.

## 6. Server change applied

Added AgentServer/AgentServer.Packet/OneDayMissionEventStatusR188607Handle.cs. ClientConnection now intercepts only logged-in R188607 raw1123 frames whose first Int32 after the outer opcode is selector 6, before logical205 dispatch. The adapter expects the normal 7-byte decrypted frame (UInt16 opcode + Int32 selector + trailing sequence byte), logs ConnectionId/Session and the measured response schema, then returns without ACK or DB lookup.

If the matching raw1123/selector6 request has a malformed frame length, it is also withheld rather than falling through to the old placeholder. Other selectors, other profiles and the shared logical fallback remain untouched. The opcode table and logical enum values were not changed.

## 7. Resource cross-reference — not a Server response contract

CTROneDayMissionManager has a load path for script/mission/EssenOneDayMissionGroupInfo.txt (the tracked Research filename is lowercase script/mission/essenonedaymissiongroupinfo.txt). The file header is fdMissionNum,fdKind,fdRootNum,fdRareType,fdImageType,fdStateInfo; detailed raw fields and distribution are documented separately in R188607_OneDayMission_Event_Status_Configurable_Parameters.md.

The numeric fdKind set (3–6) overlaps the callback accepted response type values (3–6), but this numerical overlap alone does not prove that fdKind is the ACK type or that the file contains the user's live status values. The resource is a Client-side mission catalogue; the authoritative per-user Server state, response field derivation and any DB transaction remain unproven.

## 8. Remaining evidence before enabling a real response

- Establish what request selector 6 selects and whether it is a fixed request mode, page context or another key.
- Determine the business meanings and valid value ranges of ACK type, value, flag, valueA, valueB and string.
- Tie fdKind to ACK type only with a direct Client data-flow or equivalent Server contract, not numeric overlap.
- Identify an authoritative R188607 per-user mission-status data source and any schedule/eligibility gates. No Server SQL object or 2021 DB behavior is used as an implementation contract here.
- Determine raw1625 signed-Int16 error semantics and when failure versus success response is expected.
- Run the manual workflow, Windows Release build, DB/runtime validation and live R188607 Client tests when available.

See R188607_Lobby_Event_Control_Separation_Type47.md and R188607_OneDayMission_Event_Status_Configurable_Parameters.md.
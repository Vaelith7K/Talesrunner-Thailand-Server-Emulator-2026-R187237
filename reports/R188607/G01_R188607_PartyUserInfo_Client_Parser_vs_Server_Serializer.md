# G01 — R188607 PartyUserInfo Client Parser vs Server Serializer

Date: 2026-12-28  
Scope: G01 Lobby Event only  
Client artifact: Library `trgame_unpacked(1).exe`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
ImageBase: `0x140000000`

## 1. Server files inspected

- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs`, blob `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`.
- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`, blob `b86830822ffa69fa0b026a6ad04ca3d5b6b12d67`.

The handler sends PartyUserInfo on the already-joined path, after a successful PartyJoin, in the standalone PartyUserInfo request handler, and during login replay for accounts with a positive effective PartyType. No duplicate handler is needed.

## 2. Client parser entry and common header

Disassembly at Client VA `0x14079CC00` shows the success parser reads:

| Relative body offset | Width | Meaning established by use |
|---:|---:|---|
| 0 | 4 | status/result; nonzero branches to failure callback |
| 4 | 2 | PartyType, written to manager +0x9788 |
| 6 | 2 | SubPartyType, written to manager +0x978A |
| 8 | 4 | first top-level record count |

The parser then processes a nested first collection. It is not a flat fixed-width array of five 32-bit values.

## 3. First collection shape observed in disassembly

For each first-level record, the parser reads in this order:

1. one-byte eventType/key;
2. one 32-bit value;
3. one 32-bit value;
4. one 32-bit nested-record count;
5. for each nested record, two one-byte values;
6. one additional one-byte value after the nested loop, used in the Client's map/key construction.

After the first top-level collection finishes, the parser reads two further 32-bit values, then a second top-level 32-bit count. This is followed by a second nested collection: each second-level entry starts with a one-byte key and a 32-bit child count, and its child loop consumes pairs of one-byte values. The parser passes both constructed collections, the two footer values and PartyType to an event-manager callback through vtable slot +0x2158.

This describes the read widths/order visible at `0x14079CC00`; semantic names for the nested keys/values and footer fields are not yet proven.

## 4. Current Server serializer shape

Current `CompetitionEvent_PartyUserInfo.cs` writes:

- opcode;
- status Int32 = 0;
- PartyType Int16;
- SubPartyType Int16;
- first count Int32;
- for every `CompetitionPartyUserInfo`: eventType byte, point Int32, accPoint Int32, rewardLevel Int32, ReceivedSeasonPassRewardLevel Int32, trailing Int32 zero;
- one final Int32 zero.

### Empty case

When the first count is zero, the serializer writes three zero Int32 values after the count. This aligns with the Client's subsequent reads of two Int32 footer values and a second top-level count of zero. This is structural parity for the empty branch only; it does not prove callback/UI acceptance.

### Non-empty case

The current flat row is not structurally compatible with the parser's observed first-collection grammar:

- After eventType + point + accPoint, Client expects a nested count DWORD.
- The current serializer puts rewardLevel in that position.
- Client then consumes nested entries as pairs of bytes, followed by one additional byte per first-level record.
- The current serializer instead writes ReceivedSeasonPassRewardLevel as a DWORD and then another DWORD zero.
- The Client subsequently expects two DWORD footer values and a second top-level count, with a separate nested grammar.

Therefore, for non-empty rows, the current serializer's field names/widths do not establish a valid Client wire layout. If rewardLevel is positive, the Client can interpret it as a nested count and consume subsequent bytes as nested records, shifting the remainder of the packet. Do not use the current comments or the apparent five logical fields as proof of compatibility.

## 5. What is and is not concluded

Confirmed:
- PartyUserInfo is dispatched through existing Server paths; it is not a missing-handler issue.
- Client header widths are status DWORD, PartyType WORD, SubPartyType WORD, followed by a DWORD collection count.
- Client parses nested structures and a second collection, not the current flat five-value row.
- Empty serializer branch's three trailing DWORD zeros align with the parser's two footer DWORD reads and second collection count zero.

Not yet proven:
- Semantic names for both nested collection grammars and their key/value bytes.
- Exact meaning and source of the two footer DWORDs.
- Exact database result-set schema needed to populate both Client collections.
- Whether current live users receive non-empty PartyUserInfo data, and whether the current serializer is the direct cause of the Event page/Map blank.
- Client callback/UI success, build status and live runtime behavior.

No Server source, DB row, stored procedure, or Client resource was changed in this investigation. No Release build, deployed DB test, Server startup, or live Client test was performed.

## 6. Next exact investigation

1. Trace Client callback target loaded from manager vtable +0x2158 at `0x14079D1FA–0x14079D247`; identify the expected semantics of the two constructed collections and footer values.
2. Trace the two nested collection builders around `0x14079CD20–0x14079CE21` and `0x14079D070–0x14079D1EE`, including the meaning of the one-byte keys and child pairs.
3. Inspect the deployed `usp_competitionEvent_partyUserInfo` definition and representative result sets. Do not infer the procedure's full result schema from the five C# properties alone.
4. Only after the schema is proven, update the R188607 PartyUserInfo serializer (profile-isolated if shared profile behavior requires it), add source acceptance tests for both empty and populated layouts, and run a consolidated Release build.
5. Separately continue the EventType-34 DB seed work: PartyJoin currently passes `useCompetitionEvent=34`, while the supplied `GameDataCompetitionEventInfo` rows did not contain fdEventType 34. Do not seed PartyType 149 or SubPartyType values without authoritative current Atelier evidence.

Related prior report: `reports/R188607/G01_R188607_PartyJoin_Client_Contract_and_DB_Seed_Requirements.md`.

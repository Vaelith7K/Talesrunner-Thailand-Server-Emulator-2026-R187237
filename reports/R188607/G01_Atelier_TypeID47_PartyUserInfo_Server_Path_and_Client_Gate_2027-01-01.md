# G01 — TypeID47 PartyUserInfo server path and Client gate implication

Date: 2027-01-01
Target: TalesRunner R188607 / 2025 Atelier
Repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
Branch: `work/r187237-room-inner-opcode-compat`

## Scope

Read-only verification of the current R188607 Server path after the A1-10 Client analysis. This pass does not alter Server code, DB data, Client resources, opcodes, or ACK layouts.

## Exact current source readback

- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`
  - Blob SHA: `41444a574655c31448886aeb5eff4312806e4c36`
- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs`
  - Blob SHA: `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`
- `AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs`
  - Blob SHA: `ddbecad132ca012ba637dbf0f5b00163478fe84e`

### R188607 request handler order

`Handle_PartyUserInfo` takes the active EventType from `ServerSettingHolder.ServerSettings.useCompetitionEvent`. For R188607 it:

1. Re-resolves membership with `TryLoadExistingPartyForEvent(user, activeEventType, ...)`; it does not trust a stale account PartyType from another event.
2. Writes the resolved PartyType/SubPartyType to the account, or clears both to zero if no active membership is found.
3. Calls `competitionEvent_partyUserInfo(user, partyType, activeEventType, ...)` and makes its active SubPartyType authoritative.
4. Emits `TraceR188607Type47GateWrite(..., "Handle_PartyUserInfo_REQ")`.
5. Queues `CompetitionEvent_PartyUserInfo` first.
6. Only when PartyType > 0, queues PlayerCount and Season Channel Schedule after the PartyUserInfo ACK.

This matches the expected bootstrap dependency: PartyUserInfo is the packet that supplies the Client's TypeID47 PartyType field; PlayerCount and Schedule are follow-on data, not substitutes for it.

### PartyUserInfo ACK wire body

The current serializer writes, in order:

- logical ACK opcode
- status/result Int32 = 0
- PartyType Int16
- SubPartyType Int16
- row count Int32
- for each row: EventType byte, point Int32, accumulated point Int32, reward level Int32, received season-pass reward level Int32, extra Int32 = 0
- final Int32 = 0

For an empty row list it still writes three trailing Int32 zeros after the row count (the source comment records a live empty ACK size of 26 bytes).

The Client raw327 parser evidence already recorded in the PartyType report shows it stores PartyType and SubPartyType immediately after status=0, before parsing the nested event rows. Therefore a later nested-row parse failure would not undo those two header stores, provided the Client actually receives and enters this parser. Do not conflate nested-row grammar with the initial TypeID47 PartyType gate.

### LOGIN_OK remains intentionally zero

The current `LoginUserInfo.cs` serializer deliberately writes zero in the UInt16 slot the R188607 Client stores at manager+0x9788. Its adjacent comment says LOGIN_OK does not carry Account.PartyType and warns not to reuse the following HackAlarm guard bytes. Do not change these bytes.

## Runtime evidence boundary

Prior user-supplied diagnostics showed the Server queued PartyUserInfo with PartyType 148 / SubPartyType 0 for EventType 34. That proves the Server-side handler selected and queued the expected header values; it does not prove raw327 reached the Client or that the Client parser executed before the EventChannel click.

Static Client call order already established:
- outer Lobby scene entry calls raw957 before CTRLobbyUI construction;
- raw327 parser stores PartyType/SubPartyType at manager+0x9788/+0x978A;
- TypeID47 root load later requires PartyType 148 or 149;
- the root loader then requires a non-null GUI root and readiness bit `(rootUI+0x18)&0x2`.

## Next discriminator

One same-session Client trace must capture the value and order, not another Server queue log:

1. Confirm raw957 request and raw327 response in the same fresh login.
2. At Client raw327 parser `0x14079CC00`, verify status=0 and the value written at `0x14079CC5D` to manager+0x9788.
3. On the subsequent EventChannel click, inspect the value read at TypeID47 root gate `0x140D3F574`.
4. If it is 148/149, inspect the GUI loader return stored at owner+0x30 and readiness predicate `0x140D3FFF0`; if not, trace the intervening writer/reset between raw327 and the click.

No further Server/DB changes are justified until this Client-side discriminator is observed. Do not repeat PlayerCount/Schedule work, edit raw2117, or start QuickJoin/race investigation while the TypeID47 root is not proven visible.

## Verification

- GitHub source readback only.
- No C# build, Actions run, Client debugger/live test, DB query/mutation, or resource repack was performed.

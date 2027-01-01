# G01 — TypeID47 PartyType: LOGIN_OK field, Lobby bootstrap request, and PartyUserInfo ACK

Date: 2027-01-01  
Protocol target: TalesRunner R188607  
Client: `trgame_unpacked(1).exe`, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Emulator repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`  
Branch: `work/r187237-room-inner-opcode-compat`  
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

## Executive result

The Client's PartyType gate for the Atelier TypeID47 root is not populated by LOGIN_OK in the current emulator serializer. The R188607 Client does parse a UInt16 PartyType from LOGIN_OK, but the Server intentionally writes zero in that field. The Client then sends PartyUserInfo Request raw957 during the outer Lobby-entry/bootstrap routine, before the `CTRLobbyUI` singleton is constructed. Its response is PartyUserInfo ACK raw327 / logical358; the Client parser for that ACK writes PartyType and SubPartyType into the same manager fields used by TypeID47.

This is the intended ordering:
`LOGIN_OK(raw2; PartyType=0)` → `PartyUserInfo Request(raw957)` → `PartyUserInfo ACK(raw327; PartyType/SubPartyType)` → user selects Event Channel → TypeID47 factory and root gate.

The static call sequence makes raw957 a proven pre-`CTRLobbyUI` request site. It does **not** establish that a particular runtime request/ACK completed before the user's Event Channel click. That final timing/receipt boundary requires a Client trace or a correlated fresh-login capture.

## 1. LOGIN_OK parser writes PartyType

The main Client network dispatcher is `0x1406C7380`. It reads the wire opcode, subtracts 2, and dispatches through table `0x1406E5B88`. Raw2 maps to the LOGIN_OK parser `0x1407902C0`.

Inside `0x1407902C0`:
- `0x140790660`: prepares destination `manager+0x9788`.
- `0x140790667`: sets read width to 2 bytes.
- `0x140790670`: calls the packet-read helper `0x1402DF230`.

Thus LOGIN_OK does contain a UInt16 that is stored into the PartyType field used later by TypeID47.

## 2. Current Server LOGIN_OK serializer sends zero there

Current branch file:
- `AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs`
- Blob SHA: `ddbecad132ca012ba637dbf0f5b00163478fe84e`.

After `WriteCoupleBlockThenRelay`, the serializer emits:
```csharp
ns.Write(2018008620);
ns.Write(0);
ns.Write(value: true);
ns.Write(0);
ns.Write((byte)0);
```

Its adjacent R188607 comment explicitly identifies the Client's UInt16 read into `CNetClientManager+0x9788` and says these two zero bytes are intentional; LOGIN_OK does not carry `Account.PartyType`. The next eight bytes are the HackAlarm guard and are also deliberately left zero.

**Consequence:** after LOGIN_OK parsing, the Client PartyType field is zero. This is not a parser guess and should not be “fixed” by repurposing the guard bytes. The active EventType party membership is established by the later PartyUserInfo exchange.

## 3. Earliest identified raw957 sender runs before CTRLobbyUI construction

Client request helper:
- `0x14070D7D0` writes opcode `0x3BD` = decimal **957** (PartyUserInfo Request) and submits the packet.

The decisive pre-Lobby UI callsite is in outer scene-entry routine `0x1415D9890`:
- `0x1415DA0C0`: obtains the Client network manager.
- `0x1415DA0C8`: calls raw957 sender `0x14070D7D0`.
- `0x1415DA10E`: calls `0x14123B720`, which initializes/constructs the `CTRLobbyUI` singleton at `0x142B3DDD0).
- The same path then invokes the new Lobby UI's virtual initialization/update callback.

Therefore this raw957 request is sent before the main Lobby UI singleton is constructed. It is not the raw957 refresh that TypeID47 sends after its own root is loaded.

A second Lobby UI initialization route also exists:
- CTRLobbyUI initialization caller `0x14123D618` invokes helper `0x141513A10`.
- The helper tests a byte flag at `[rcx]`, returns if it is zero, and clears the flag before performing its work.
- When that flag is set, it also sends raw957 at `0x1415148CB`.
This is a conditional additional Lobby refresh/request path, not proof that it fires on every construction.

## 4. TypeID47's own raw957 is too late to satisfy its initial PartyType gate

TypeID47 root loader is `0x140D3F510`. It reads Client manager `+0x9788` and applies the strict PartyType interval 147 < value < 150 at approximately `0x140D3F574`. Only PartyType 148 or 149 continues into the Atelier root GUI load.

After the PartyType check and successful root GUI load/binding, this routine sends raw957 at `0x140D3F737`. That request is a post-root refresh. It cannot supply the PartyType prerequisite for the first invocation of the loader.

The TypeID47 event method `0x140D40350` has another conditional raw957 call at `0x140D403BA`; it is also downstream of TypeID47 creation.

Do not mistake the separate `IEventChannelRenewalDialog` caller `0x1401C6690` for the TypeID47 path. It belongs to the older EventChannelRenewal UI family.

## 5. PartyUserInfo ACK raw327 is the Client writer after LOGIN_OK

R188607 manifest file:
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs`
- Blob SHA: `72baf3793eeb60ab2081f0cf73f8970483d88a76`.

Manifest entry:
```text
eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK, raw=327, logical=358
```

The Client network dispatcher table maps raw327 (index 325 after subtracting 2) to parser `0x14079CC00`.

Parser sequence:
1. `0x14079CC3D` reads the 4-byte result/status.
2. `0x14079CC47` branches away unless status is zero.
3. `0x14079CC5D` reads a UInt16 directly into `manager+0x9788` (PartyType).
4. `0x14079CC72` reads a UInt16 directly into `manager+0x978A` (SubPartyType).
5. Only after both fields are stored does it begin reading the event/party collection count and nested records.

That ordering matters: a later parse problem in the event collection does not undo the PartyType/SubPartyType stores that already occurred. The Server's non-empty PartyUserInfo row format still needs its own independent grammar/ACK audit; do not conflate that data-shape issue with the earlier PartyType gate.

A second Client writer is PartyJoin ACK raw1661 / logical401, parser `0x14079D460`. It also writes PartyType/SubPartyType before reading party rows, but it is not the normal first-login bootstrap path.

## 6. Current Server response behavior

Current branch files:
- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`, blob `41444a574655c31448886aeb5eff4312806e4c36`.
- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs`, blob `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`.

For R188607, `Handle_PartyUserInfo`:
- Uses active EventType `ServerSettingHolder.ServerSettings.useCompetitionEvent`.
- Resolves active event membership with `TryLoadExistingPartyForEvent`.
- Uses the result's PartyType and active SubPartyType; if no active membership is found, it sets both to zero.
- Logs `R188607 Type47 gate writer queued` with status=0, PartyType and SubPartyType.
- Sends `CompetitionEvent_PartyUserInfo`.

The serializer writes status 0, PartyType Int16, SubPartyType Int16, then its event row count/data. This agrees with the Client header parser field order. The prior user-supplied Server diagnostics reported PartyType 148 for EventType34. That is Server-side queue/serializer evidence; it does not alone prove the Client received raw327 or executed `0x14079CC00`.

## 7. Relation to EventChannelListInfo / builder — pointer identity corrected

This report also records the final correction to the preceding dataflow report `G01_Atelier_EventChannelListInfo_to_TypeID47_Builder_Dataflow_2027-01-01.md`:

- CTRLobbyUI singleton address: `0x142B3DDD0`.
- Its member `+0x2D00` is exactly `0x142B40AD0), the startup EventChannelListInfo parser result.
- The parser result is therefore the same object/member passed by CTRLobbyUI method `0x14123C0A0` into its builder at `0x14123CA78`.
- The actual builder call for Event Channel state 9 occurs at `0x14123F886` and calls `0x1410620D0`.
- Correction: CTRLobbyUI vtable `+0x88` method `0x14123E870` is the cleanup route; it calls builder destructor `0x141062000`, not builder `0x1410620D0`. Do not reuse the earlier mistaken +0x88 builder-call description.
- The TypeID47 pre-factory `useCompetitionEvent=34` condition at `0x141058C50` is already satisfied by the previously observed Client-visible setting value. The remaining PartyType gate is separate.

## 8. Exact next discriminator

The decisive test is to correlate, in one fresh R188607 login and the same Client session:

1. Break at `0x14070D7D0` and record the caller return address. The pre-`CTRLobbyUI` candidate call is `0x1415DA0C8`.
2. Confirm Server receives raw957 and queues the PartyUserInfo ACK with PartyType 148 / SubPartyType 0 (or the correct active value).
3. Break at Client parser `0x14079CC00` when raw327 arrives. Inspect status at `0x14079CC47`, then the value just written to `manager+0x9788` after `0x14079CC5D`.
4. Only then click EventChannelBtn and break at the Event Channel builder `0x14123F886`; confirm row 2025Atelier / TypeID47.
5. On entry to TypeID47 root callback, inspect the PartyType gate at `0x140D3F574`. It must see 148 or 149. Then inspect `loadGUI` return, owner+0x30, and readiness bit `(rootUI+0x18)&2`.

Interpretation:
- If Client never receives raw327 before the click, the bootstrap request/response ordering or Server response route is the issue.
- If raw327 parser runs with status=0 and stores 148, but the TypeID47 gate later sees zero, inspect for another writer/reset between parser and click.
- If the TypeID47 gate sees 148/149 but root is still blank, PartyType is not the blocker; continue at the root loader return and readiness predicate.
- If PartyType is correctly stored and root is ready, continue to Atelier child/data initialization; keep the nested PartyUserInfo collection grammar as a separate question.

## Scope / verification boundary

- All results above are static analysis of the SHA-verified Client and current GitHub source inspection.
- No live debugger session, fresh Client test, Release build, GitHub Actions run, SQL/DB mutation, Server source edit, Client binary/resource edit, or repack was performed in this pass.
- Existing Server TX/queued log evidence must not be described as proof of Client receipt or parser execution.
- Do not alter LOGIN_OK guard bytes, PartyType DB, PlayerCount, Schedule, raw2117, opcode tables or Atelier MapInfo based on static call order alone.

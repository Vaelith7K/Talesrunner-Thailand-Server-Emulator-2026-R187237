# G01 Atelier TR Auction GetAuctionInfo Runtime and Client ACK Contract — 2027-01-01

## Executive result

The latest Client session proves that TypeID47 sends TR Auction `GetAuctionInfo` command 4 as part of its native initialization path. The active R188607 Server recognizes and captures this request on a dedicated raw-opcode route, but deliberately sends no ACK. The Client parser expects nested ACK command 5 with a conditional field and two trailing values.

This is an established missing response for the TR Auction data module. It is **not yet proven** to be the cause of the entire Atelier/Event page being blank: the Client sends the request asynchronously and proceeds through the initialization routine; no live UI-ready observation is available here.

## Runtime packet evidence

Source: Library file `diagnostics-20270101.log` (2027-01-01).

At the end of the active session:
- `01:30:55.979`: RX raw 2169 -> logical 2177, mapped, payloadBytes=12.
- `01:30:55.988`: TX raw 2169 / logical 2177, mapped, payloadBytes=14.
- `01:30:55.989`: RX raw 2170 -> diagnostic logical 2170, `map=False`, payloadBytes=7, frameBytes=16.
- The same packet history then records RX raw1199 -> logical1805, followed by TX logical1723, then the Client closes the TCP connection at `01:30:59.052`.

The 7-byte decrypted payload length is consistent with 2-byte raw opcode + 4-byte nested command + 1-byte TCP sequence. The Client request builder below confirms the nested command is 4.

## Why raw 2170 must remain unmapped in the shared RX table

Client opcode table `tools/trgame_client_opcodes_R188607.tsv`:
- wire 2170 = `eServer_TR_Auction_PROTOCOL`.
- wire 2162 = `eServer_THANK_OFFERING_PROTOCOL`.
- wire 2169 = `eServer_ItemCollection_PROTOCOL`.

Server R188607 map:
- raw2162 -> logical2170 (`eServer_THANK_OFFERING_PROTOCOL`).
- raw2169 -> logical2177 (`eServer_ItemCollection_PROTOCOL`).
- no shared raw2170 row.

This is intentional, not a missed mapping:
- `ClientConnection.cs` first resolves/logs the RX wire opcode.
- Before the shared logical opcode switch, an R188607-only branch intercepts raw `2170` and calls `TRAuctionR188607Handle.HandleProtocol(...)`, then returns.
- The generic logical opcode 2170 remains Thank Offering, correctly reached from raw2162.
- Existing acceptance test `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` asserts that raw2170 is intercepted before shared dispatch, raw2162 stays mapped to Thank Offering, and raw2170 is not added to the shared map.

Therefore do **not** add raw2170 -> logical2170 or any other broad mapping. The diagnostic `map=False` on this raw packet is expected for the special route. It must not fall through to Thank Offering.

## Exact Client request builder and TypeID47 callsite

Client binary: `trgame_unpacked(1).exe`, SHA-256:
`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

- `0x140759B70` is the native `CNetClientManager::request_GetAuctionInfo` builder (its method-name string is referenced at `0x140759B80`).
- It initializes the outer protocol ID to `0x087A` (=2170) at `0x140759BB7`.
- It writes nested command `4` at `0x140759BE6`.
- No request arguments are serialized by this builder before the send call at `0x140759C03`.
- TypeID47 initialization calls this request builder at `0x14016D07C`.

Control-flow detail:
- The TypeID47 path first looks up Parent control `Sylinder` at `0x14016CF2C`.
- If that control is absent, the branch goes to `0x14016D074`.
- If present, it attempts to load the dedicated Sylinder child; a null child also branches to `0x14016D074`. The successful child path continues and converges at `0x14016D05F`, then falls through to `0x14016D074`.
- The common path at `0x14016D074` calls `request_GetAuctionInfo` at `0x14016D07C`.

Thus command 4 is initiated during TypeID47 initialization whether the Sylinder control/child is absent or the child path succeeds. The presence of raw2170 is not evidence that the user clicked an Auction button, and its presence alone does not prove Sylinder loaded.

A second native callsite to the same request builder exists at `0x140184E6C`; its UI context has not been fully named in this pass.

## Exact Client ACK command-5 parser contract

The Client's TR Auction nested ACK dispatcher is at `0x1407BCF20`; it reads a 32-bit nested command and dispatches commands 5–24.

For command 5 (the response to request command 4):
- Branch target: `0x1407BCF7D`.
- Read `status:int32`.
- If status is exactly 1 or 6, read an additional `int64`.
- Then read `state:int32`.
- Then read `time:int64`.
- Pass status, optional int64, and the state/time pair to the Auction client-manager callback at vtable slot offset `+0x3340`.

Equivalent field-shape notation:

```
nestedCommand = 5 : int32
status        : int32
optionalValue : int64  // present only when status == 1 || status == 6
state         : int32
time          : int64
```

The disassembly proves field widths and the conditional read. It does **not** prove the semantic meaning of each status/state value, or the authoritative source/meaning/time domain of `optionalValue`, `state`, and `time`. Do not infer a success status or fill these with zeroes without a DB/data contract.

## Current Server behavior

`AgentServer/AgentServer.Packet/TRAuctionR188607Handle.cs`:
- `Handles(2170)` is profile-specific and accepts raw opcode 2170 only.
- Request command 4 maps to expected ACK command 5.
- It records the expected Client parser shape and packet bytes.
- It explicitly does not call `SendAsync` or `SendAsyncRaw`; the log reason is `auction-server-data-contract-pending`.
- Existing test `tools/tests/r188607_tr_auction_raw_dispatch_acceptance.js` enforces the no-guessed-ACK boundary.

This explains why the request is captured but no command-5 reply follows. This is a known incomplete TR Auction data path, not an RX mapping defect.

## Client-side Atelier Auction resource configuration

Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`:
- `script/eventchannelrenewal/auction/eventchannelauction.data`, blob `9b83d371e68576dd5a3ae503de37c10928998119`:
  - `SelectIndex = "2"`, selecting the Atelier entry.
  - Atelier GUI paths include `2025_Atelier_AuctionPopup_Ready.gui`, `2025_Atelier_AuctionPopup.gui`, `2025_Atelier_AuctionPopup_BiddingPopup.gui`, `2025_Atelier_AuctionPopup_EndPopup.gui`, and `2025_Atelier_AuctionPopup_ExitPopup.gui`.
  - `JoinWaitTime=5`, `BiddingTime=10`, `BreakTime=5`.
  - The guide path still references the shared `2022_Dimension_GuidePopup.gui`.
- `script/eventchannelrenewal/auction/eventchannelauctionresult.data`, blob `2ffae9a24164b94f9e777c7d245575acc72a5b7d`:
  - `SelectIndex="2"`, with Atelier ResultPopup / ItemDlg / ReturnPopup resource paths.

These are Client presentation/timing configuration and resource-selection facts. They do not supply the current Auction state, status, deadline/time values, active item rows, or a DB schema for command 5. The separate `script/essenauctioncommission.txt` is not treated as the TR_Auction GetAuctionInfo data contract.

## Proof boundary

**Confirmed**
1. Runtime Client sent raw2170 with a 7-byte decrypted packet in the 2027-01-01 session.
2. Client opcode source names raw2170 as TR Auction; the special Server branch intercepts it before the generic Thank Offering path.
3. Client TypeID47 initialization calls `request_GetAuctionInfo`, which serializes outer 2170 and nested command4 with no request arguments.
4. Client expects ACK command5 and the conditional status/optionalValue/state/time layout stated above.
5. Current R188607 Server adapter captures command4 but sends no ACK.
6. Research Atelier auction configuration selects index2 and points at the 2025 Atelier Auction GUI files.

**Not confirmed**
1. Semantic meaning of command-5 status / optional value / state / time.
2. Authoritative deployed database tables/routines/views/triggers/events and the active Auction record/deadline.
3. Whether the missing ACK blocks only Auction UI state or any broader TypeID47 UI readiness.
4. Whether the full Event page blank symptom is caused by this path.

## Next exact action

1. Run the new read-only discovery file `database/diagnostics/G01_Atelier_TR_Auction_Data_Model_Discovery_ReadOnly.sql` in Navicat against the active game DB; capture every result set.
2. Use the returned table/routine definitions to identify the authoritative active Auction status, state, optional field, time/deadline and clock domain.
3. Continue Client disassembly of the callback at vtable slot `+0x3340` to determine what UI state is updated for each ACK field.
4. Only when Client semantics and active DB source agree, implement a profile-specific command-5 ACK. Do not modify the shared RX table.
5. In the next Client run, confirm the special adapter logs raw2170 command4 and then confirm a command5 ACK is submitted; keep the full-page root/child readiness checkpoints separate.

## Changes in this pass

- Added only a SELECT-only DB discovery script and documentation.
- No Server packet behavior, opcode maps, database contents/schema, Client binary, GUI resource, or PKG was changed.
- No build, DB query execution, repack, debugger run, or live Client test was performed.

# G01 — Type47 RootReady Packet Correlation and Child GUI Failure Boundary

Date: 2027-01-01 (Asia/Bangkok)
Target Client: R188607
Client executable: `trgame_unpacked(1).exe`
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`
Emulator branch: `work/r187237-room-inner-opcode-compat`

## Executive result

The previous assumption that the TypeID47 root may never pass its Ready gate is no longer the leading explanation. Static Client control flow plus the live packet sequence strongly corroborate that the TypeID47 callback reached its post-RootReady section. The unresolved boundary is now **child GUI creation / binding / post-load visibility**, especially SelectMode and Sylinder.

This does not prove that pixels were rendered on the user's screen, and it does not prove the child GUI pointers are non-null. It proves the Client-side TypeID47 initialization path progressed beyond the root readiness predicate.

## 1. Client control flow: RootReady is a real gate

Client vtable/entry facts:
- Type47 primary vtable `0x141CDA0D0` routes `+0x08` to `0x14016CCC0`.
- Type47 callback `0x14016CCC0` calls the base root loader `0x140D3F510` at `0x14016CCDF`.
- It then invokes the Type47 readiness predicate through vtable `+0x18`; the target is `0x140D3FFF0`.
- `0x140D3FFF0` returns false for a null root pointer at owner `+0x30`; otherwise it tests bit `0x2` in DWORD `rootUI+0x18`.
- The false path in `0x14016CCC0` exits to the common epilogue at `0x14016D31F` before the later Type47 feature requests.
- The true path continues at `0x14016CD22` and reaches the Type47-specific child/data initialization sequence.

Therefore a request emitted from the later code at `0x14016D07C` is a post-RootReady signal when attributed to the Type47 callback.

## 2. Exact post-RootReady request pair matches the live log

The same Type47 callback emits two consecutive protocol requests:

1. At `0x14016D05F`, it calls `0x1407592B0` with `EDX=0x17` (23) and `R8B=0`. The request builder uses opcode constant `0x879` (2169) and nested command 2. This is the Atelier My Atelier collection request with group 23.
2. At `0x14016D074`, it calls `0x140759B70`. The builder uses opcode constant `0x87A` (2170) and nested command 4 with no extra command arguments. This is `request_GetAuctionInfo`.

Live Server diagnostic history for connection `99f88337-000001` on 2027-01-01 matches this order:

| Time | Direction | Raw / logical | Payload |
|---|---|---|---:|
| 16:24:03.048 | Client → Server | 2169 / 2177 | 12 bytes |
| 16:24:03.060 | Server → Client | 2169 / 2177 | 14 bytes |
| 16:24:03.062 | Client → Server | 2170 / 2170 | 7 bytes |
| 16:24:03.063 | Client → Server | 1199 / 1805 | 3 bytes |
| 16:24:03.071 | Server → Client | 1330 / 1723 | 130 bytes |

The 2169→2170 order and lengths match the Type47 builder sequence. There is another Client callsite for `request_GetAuctionInfo` at `0x140184E6C`, so raw2170 in isolation is not globally unique. However, the immediately preceding Type47-specific collection-group-23 request and the same-session response pattern strongly attribute this observed packet pair to the Type47 callback.

**Conclusion:** the current session strongly corroborates that the Type47 callback passed its RootReady predicate. Stop treating PartyType/root pointer/root readiness as the leading unresolved blocker unless a newer contradictory capture appears.

## 3. Why this still does not prove the child panels loaded

### SelectMode
- Type47 initialization constructs the SelectMode controller from `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui` and stores it at owner `+0x60`.
- The base root loader resolves the parent control named `SelectMode` and invokes the controller's vtable `+0x80` method (`0x140D4DE80`).
- The controller calls the generic GUI loader at `0x140D4DEFA` and stores the returned pointer at controller `+0x10`.
- The controller has a null-return branch after that call. The parent root loader does not use this child pointer as the RootReady predicate; no propagation of this child failure to the parent root was proven.
- The Research SelectMode resource (`c6bdd72e24dea33d10919ac6c2435a5c26891358`) is version 6 and contains `Join_1`–`Join_10`, `DisJoin_1`–`DisJoin_10`, `JoinMapTitle1`–`JoinMapTitle10`, and Info buttons.

A null SelectMode child can therefore leave a RootReady Atelier object without the Join list.

### Sylinder
- Type47 callback looks up the parent control `Sylinder` from the loaded root.
- If the control is not found, execution skips to the common post-Sylinder label at `0x14016D074`.
- If found, the callback attempts the dedicated Sylinder load through `0x1400C46F0` / generic loader `0x1400C4730`, and stores the returned pointer at owner `+0x248`.
- If that pointer is null, execution also skips to `0x14016D074` and still sends the later Auction request.
- Only after a non-null Sylinder child does the callback proceed to resolve/bind `MyAtelierBtn`.
- The Research Sylinder resource (`11a812345b23471a2e1f31dc38959a283b0ac932`) is version 6 and contains `TierImg`, `TierName`, and `MyAtelierBtn`.

Thus the observed raw2170 request does **not** prove Sylinder loaded. Sylinder lookup/load can fail without preventing the post-RootReady request pair.

## 4. Parent GUI and direct child paths

The Research Parent resource (`5282d6ebec169a4de6b76452642d3c81837b2216`) is version 6 and contains controls including `SelectMode`, `Sylinder`, `SeasonPassBtn`, `ExchangeBtn`, `AuctionAdmitBtn`, `AuctionTimer`, `AuctionResultBtn`, `AuctionBtn`, `CollectionBtn`, and `MissonCount`.

The same Parent embeds `SubDlgRouteJ/N` strings pointing to 2024 Nightmare SelectMode/Sylinder files. This is a real static inconsistency, but the Type47 code independently supplies dedicated Atelier child paths and directly calls the child loaders. Do not patch these route strings until runtime proves that the generic route values override or interfere with the explicit controller loads.

## 5. Other initialization data already reaches the Server

The same connection shows the following separate feature requests/responses:
- raw957 / logical65 PartyUserInfo request, then raw327 / logical358 ACK with PartyType148; PlayerCount raw694 and Schedule raw2117 are queued.
- raw1280 / logical598 PartyInfo request, then raw1409 / logical60 ACK.
- raw1682 / logical301 TodayGame request, then raw1453 / logical1088 ACK.
- raw2169 / logical2177 My Atelier collection request, then raw2169 ACK.
- raw2170 / logical2170 TR Auction command4 request; no command5 ACK was sent by the current Server path.
- raw1199 / logical1805 NewSeasonPass UserInfo request, then raw1330 / logical1723 ACK, `payloadBytes=130`, with four rows (Kinds12/13/14/19).
- Later raw762 / logical716 request and raw1926 / logical1287 response are also present before the remote closes the connection.

There is no raw207 Join request in this connection history. QuickJoin has not yet been reached.

The separate raw865 / logical1464 traffic is `eServer_COMMUNITY_SERVER_PROTOCOL` in the opcode/diagnostic evidence and also appears during ordinary login in earlier captures. It is not an Atelier-specific request and should not be pursued as the Event Tab blocker.

## 6. Client resource/data cross-check

- `Atelier_roominfo.txt` (`e4de55a02815115cf80631a8c03d3fd855dd3290`) contains ten entries `Join_1`–`Join_10`; RoomKinds are 392–400 and 402. The configured MapNums are 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, and 5318. These ten RoomKinds match the current PlayerCount and Schedule lists.
- `Atelier_SeasonPassData.data` (`db3930977a41add0f80788bf43e36a3d42616807`) declares `NewSeasonPassKind=19`, `NewSeasonPassGroup=1`, and `HARVEST_ITEM_TYPE=386`. The Server UserInfo ACK now contains Kind19.
- `Atelier_MyAtelierCollectionData.data` (`38c3aac03da4566b097f218723e800dfdb4e3031`) declares CollectionGroup23, CollectionType187, `GetRewardIndividual=true`, and `Schedule_Start=2023-06-01 00:00:00` / `Schedule_End=2027-09-13 06:00:00`. This schedule is still active on 2027-01-01.
- The Type47 code also loads `Atelier_Leaflet.txt` and `2025_Atelier_TeamJoinStart.gui`. Leaflet data has page sequence dates from 2023-06-14 through 2023-07-04; the last page references items132340,132338,132379. No explicit expiry column was identified, so do not infer that the Leaflet panel is disabled just because its last page date is in 2023.
- The Research TeamJoinStart GUI is version6 (`0d030cf96dcc13a2e12f1bd8652e9165ca711474`) and contains PrevBtn/NextBtn plus PrevBtnDis/NextBtnDis and DisMent1–3. The native TeamJoinStart handler also looks up a `TimeMent` control, which was not found in this resource's extracted control strings. This may affect one label/state widget; the null-control branch skips the update and does not establish a root failure.

## 7. Next exact runtime discriminator

Do not spend another test session re-proving PartyType, useCompetitionEvent, PlayerCount or Schedule. Capture only the child-load results:

1. **SelectMode:** break at `0x140D4DEFA`, record RAX on return, then inspect controller `[owner+0x60]+0x10`; also confirm that the parent `SelectMode` control lookup succeeded. If non-null, confirm Join_1–Join_10 exist and the child is attached/visible.
2. **Sylinder:** break at the Sylinder lookup in Type47 callback and at `0x1400C4730`; record the control-lookup result, RAX, and owner `+0x248`. If non-null, confirm lookup of `MyAtelierBtn` succeeds and the handler is attached.
3. If both child pointers are non-null, inspect their control visibility/activation state and the root's actual display/handoff rather than reworking the root gate.
4. Audit TR Auction command5 separately. Its currently known Client layout is `status:int32`, optional `int64` only for status1/6, then `state:int32` and `time:int64`; value semantics remain unproven. Do not fabricate a status/state/time response.

## 8. Change and verification boundary

- Client executable SHA-256 rechecked against the established R188607 binary.
- Research GUI/data resources inspected; exact blob SHAs are recorded above.
- Existing Server packet history re-correlated to the Type47 callback sequence.
- No Server source, DB row, opcode map, Client binary, or GUI resource was modified.
- No Release build or live Client debugger session was run in this pass.
- RootReady is strongly corroborated from the matching post-gate request sequence; actual screen rendering and SelectMode/Sylinder child success remain unverified.
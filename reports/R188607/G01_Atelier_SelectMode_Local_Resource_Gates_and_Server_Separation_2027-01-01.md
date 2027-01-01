# G01 Atelier SelectMode — local RoomInfo gates and Server-state separation

Date: 2027-01-01  
Target: TalesRunner R188607  
Client: `trgame_unpacked(1).exe`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research repo: `Vaelith7K/TalesRunner-R188607-Server-Research`, main  
Emulator branch: `work/r187237-room-inner-opcode-compat`

## Scope and method

This is a static read of the supplied x64 Client binary and checked resource descriptors. No live process, debugger, source symbols, PDB, server build, DB mutation, or packet fabrication was used. Addresses below are VAs for the verified Client image base `0x140000000`.

The purpose is to distinguish the Client's local construction of the Atelier SelectMode controls from Server-supplied room status and post-click joining. This prevents treating missing room/map DB entries or unrelated ACKs as the cause of an initially empty page without evidence.

## Confirmed Client resource contract

The Type47 constructor at `0x14016C050–0x14016C08A` passes the following local resources into SelectMode controller constructor `0x140D4DA10`:

- GUI: `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui`
- Room table: `script/EventChannel/Winter2025/Atelier_roominfo.txt`
- Auxiliary map/drop configuration: `script/EventChannel/Winter2025/Atelier_mapDropList.data`

The constructed SelectMode controller is retained at Type47 owner `+0x60`. Its constructor stores the RoomInfo path at controller `+0x98`, initializes the child GUI pointer at `+0x10` to null, and initializes the local row/list containers at `+0x58`, `+0x68`, and `+0x78`. The outer controller's update-enable byte at `+0xBC` is initialized to 1. A separate nested object at outer `+0xD0` has its own `+0xBC` byte initialized to 0; these are different objects and must not be conflated.

Research resources checked against those paths:

| Resource | Research blob | Static result |
|---|---|---|
| Parent `2025_Atelier_Lobby.gui` | `5282d6ebec169a4de6b76452642d3c81837b2216` | v6; Frame controls `SelectMode`, `Sylinder` exist |
| SelectMode child | `c6bdd72e24dea33d10919ac6c2435a5c26891358` | v6 Dialog; `Join_1..10`, `DisJoin_1..10`, `JoinMapTitle1..10` exist |
| Sylinder child | `11a812345b23471a2e1f31dc38959a283b0ac932` | v6 Dialog; `MyAtelierBtn`, `TierImg`, `TierName` exist |
| RoomInfo | `e4de55a02815115cf80631a8c03d3fd855dd3290` | ten rows, Join_1 through Join_10 |
| MapDropList | `0a6cb7ab8b2f3012e7d208210e36a46aa45de153` | JSON root and expected map/drop UI keys present |

The ten RoomInfo rows map to RoomKinds `392–400,402`; their MapNum values are `5314,5315,80301,80302,5316,5317,5314,5314,5314,5318` respectively. The child GUI has matching Join controls. The separate `Atelier_roomentryinfo.txt` contains only the Join_2 distance condition; it is not a page-wide activation gate.

## Static execution order and failure gates

1. Parent root loader `0x140D3F510` invokes the SelectMode controller vtable `+0xB8` at `0x140D3FB32`.
2. SelectMode initializer `0x140D4DE80` calls the generic GUI loader `0x1413E1CA0` at `0x140D4DEFA`. It stores the returned pointer at controller `+0x10`.
3. If that GUI-loader result is null, the initializer enters its cleanup path at `0x140D4E91A`; the RoomInfo parsing and row-population calls are not reached.
4. If the child GUI pointer is non-null, the initializer calls the RoomInfo load method through vtable `+0x130` at `0x140D4DF76`. The implementation is `0x140D4A440`.
5. `0x140D4A440` passes the stored local path to ResourceManager/file helper `0x14020A920` and returns its Boolean result. This is a local resource read path; the function does not construct or wait for a Server request/ACK.
6. Only when that Boolean is true does the initializer call vtable `+0x158` at `0x140D4DF8F`. The implementation is `0x140D4A600`, which traverses the Client ResourceManager table (manager `+0x88`) and materializes local structures into the controller's row/list containers `+0x68`, `+0x78`, and `+0x58`.
7. After local setup, the initializer invokes the controller vtable `+0xB8` again at `0x140D4E867`. The corresponding update path runs `0x140D4EA20` / `0x140D4EC00`.

This gives two explicit local prerequisites for the SelectMode population path: child GUI load must return non-null, and the RoomInfo ResourceManager read must return true. A Server response cannot supply the contents of `Atelier_roominfo.txt` in this code path.

## What Server data does in the adjacent update path

The later `0x140D4EA20` update helper first requires its outer controller update byte `+0xBC` to be nonzero and the child GUI pointer `+0x10` to be non-null. The outer controller constructor sets that byte to 1. It then reads the live room collection from the Client's room manager at `+0x9778` and matches live room entries against the local control/row data. On a match it updates room values and state fields (including the live count/status-related fields on the local entry).

This is an overlay/update of room state on controls already described by local GUI and RoomInfo resources. An empty live room collection can leave no live-room overlay to apply; this helper does not create the ten base Join controls from the Server list.

Relevant runtime evidence already recorded for the same G01 work:
- PartyUserInfo diagnostic reports PartyType 148 / SubPartyType 0, within the Client Type47 accepted range 148–149.
- useCompetitionEvent 34 was logged ClientVisible.
- Schedule and PlayerCount replies were already checked; PlayerCount included all Atelier RoomKinds 392–400/402.
- The latest provided diagnostic session has no raw207 QuickJoin request. Therefore no button click/join attempt was demonstrated by that session.
- Missing `usp_getRoomKindID` / `essenroomkindid` or Atelier MapInfo values can block later room creation/join after a click. They are not the source of the local static Join_1..Join_10 controls.

## Ruled out / not justified by current evidence

- Do not add a guessed ACK to make the local RoomInfo table appear.
- Do not change PartyType, useCompetitionEvent, Schedule, PlayerCount, opcode mapping, or the already checked ACK serializers.
- Do not add QuickJoin MapInfo rows until a raw207 request is observed and authoritative values are sourced.
- Do not treat missing TR Auction command5 response as proof that the entire Atelier page is blank; its parser contract is a separate Auction-panel concern.
- Do not patch Parent SubDlgRouteJ/N just because their strings point to an older GUI; Type47 passes explicit 2025 Atelier child paths.

## Proof boundary

Static analysis confirms the intended control/data path and its local success gates. It does **not** prove which branch the installed Client took during the user's run, whether the packaged Client's actual resource bundle resolves each path at runtime, or whether the parent window was ultimately made visible. The repository Research blobs match the expected static contract, but were not byte-compared to the user's installed package file container.

Accordingly, this report does not claim a final root cause. The evidence shifts the investigation away from Server ACK/DB room-list speculation and toward the Client's Parent/child GUI activation chain and local ResourceManager resolution. Continue reading those conditions statically from the existing executable; no user-side debugger step is required for the next research batch.

## Changes and validation

- Documentation only: this report and the G01 continuity/task notes.
- No Emulator source, DB, opcode table, Client binary, or GUI resource was changed.
- No build, live Client run, or debugger session was performed.

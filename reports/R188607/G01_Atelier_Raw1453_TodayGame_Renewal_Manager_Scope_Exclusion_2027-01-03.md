# G01 R188607 Atelier — raw1453 TodayGame belongs to EventChannelRenewal manager, not a proven Atelier gate

Date: 2027-01-03  
Target Client: R188607  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
ImageBase: `0x140000000`

## Purpose

Resolve whether the malformed-looking raw1453 / logical1088 TodayGame ACK is part of the conditions that activate or populate the TypeID47 2025 Atelier channel. The Client is treated as complete. This trace is limited to the business/data consumer and its model ownership; it is not a GUI/render/resource diagnosis.

## Client receive and consumer chain

- raw1453 is dispatched to parser `0x140795280`.
- The parser reads an outer DWORD row count and invokes row parser `0x140762200` for each record.
- On completion it invokes receiver vtable slot `+0x2178`; the concrete callback wrapper is `0x141626240`.
- RTTI identifies the receiver object's class as `CTREventChannelRenewalManager`. Its accessor is `0x1401E9D00`, returning the state object at `0x142B045F0`.
- The callback copies the parsed TodayGame vector into that manager's sub-object at offset `+0x80`. The update occurs independently of the optional CTRLobbyUI listener path.
- A second model accessor `0x140150F00` returns the `CTRRewardItem_MultiViewDlg` singleton at `0x1428EB050`. The callback looks up key `0x4E21` (decimal 20001) in this separate model and, when present, applies the parsed row data through `0x1401C7C90`.
- The apply function consumes row records with stride `0x88` (136 bytes), processes their child integer-ID list at row offset `+0x60`, and updates state held by that Renewal/RewardItem model. The Client helper `0x140761820` parses the child list as a DWORD count followed by that many Int32 values.

## Resource cross-check

Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`:

| Resource | Blob SHA | Direct evidence |
|---|---|---|
| `script/eventchannelrenewal/eventchannelcategory.data` | `f278dc36b71b9d577c5f0fff3fed1851f01e187f` | Class `20001` is named `로비` (“Lobby”) in the Renewal category catalogue. |
| `script/eventchannelrenewal/map/eventchanneltodaylist.data` | `ec631440b21dd30a61c7b596253e9f8c445c4862` | The active entry points to the 2023 Dimension TryOut SchedulePopup / MapDlg GUI and its item-ID list. |
| `script/eventchannelrenewal/eventchanneldata.data` | `004ac561da69279b16b1d4b0989e06493ca57cea` | The data set contains the 2022 JSCompany, 2022 Dimension and 2023 Dimension TryOut entries. |
| `script/eventchannel/eventchannelgameroomui.data` | `59292289933525e04f2045dc4351014e89d68094` | Entry 8 is the 2025 Atelier room UI, with `TeamIndex1=148` and RoomKinds 392–400. |
| `script/eventchannel/winter2025/atelier_roominfo.txt` | `e4de55a02815115cf80631a8c03d3fd855dd3290` | Defines the ten Atelier Join entries and their RoomKind/MapNum pairs, including Join_10 / RoomKind402. |

The Client therefore exposes two distinct data families in the supplied resources: EventChannelRenewal's category/today-list data and the ordinary EventChannel 2025 Atelier room configuration. The raw1453 receiver is owned by the Renewal manager; Atelier's TypeID47 entry is separately keyed by TeamIndex1 148.

## Scope conclusion

**No direct dataflow was found from the raw1453 callback or the Renewal key-20001 model into the TypeID47 Atelier root eligibility gate** at `0x140D3F510`, which reads the Client's PartyType word and applies the strict range `147 < PartyType < 150`. The current evidence places raw1453 in the EventChannelRenewal / RewardItem data path, not as the direct activation condition for the Atelier RoomKind list.

This is a scoped exclusion, not a claim that raw1453 is unused by all EventChannel Renewal features or that no indirect dependency exists anywhere in the Client. Do not patch raw1453 to make Atelier Join entries active unless a direct consumer/call dependency is later proven.

## Keep the packet-layout defect separate

The current Server `CompetitionEvent_TodayGameInfo.cs` emits a row with nestedCount 56 in a short 61-byte packet. The Client's row parser would require at least 56 × 11 = 616 bytes for that nested section before the remaining fields. That is an independent Client/Server packet-contract mismatch and deserves its own correction when the Renewal TodayGame feature is in scope. This trace does **not** establish that changing that serializer will activate Atelier, and no serializer change is made here.

## Evidence boundary and changes

Confirmed by static Client disassembly and Research resource readback:
- raw1453 callback target and Renewal manager RTTI type;
- unconditional merge into Renewal manager state at +0x80;
- separate key-20001 lookup in the RewardItem MultiView model;
- key 20001's “Lobby” label in the Renewal category data;
- separate TeamIndex1=148 Atelier resource entry and RoomInfo list.

Not proven:
- semantic names for every raw1453 row field and child ID;
- whether all Renewal features use the same today-list model;
- any hidden indirect call from Renewal data into TypeID47;
- runtime receipt/acceptance of the malformed TodayGame ACK.

No Server source, DB row, stored procedure, Client executable/resource, opcode mapping or production configuration was changed. No build, automated test, Server startup or live Client test was performed.

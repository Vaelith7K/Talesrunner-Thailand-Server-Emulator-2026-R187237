# CURRENT G01 NEXT ACTION — prove SelectMode and Sylinder child GUI success after Type47 RootReady (2027-01-01)

**Primary goal:** fix the Lobby Event → 2025 Atelier page that appears blank / does not expose its controls. Current evidence strongly corroborates that the Type47 RootReady gate has already passed; stop treating PartyType/root pointer as the leading blocker.

## New proof from the latest Client binary + runtime log
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- Type47 callback `0x14016CCC0` calls root loader `0x140D3F510`, then readiness helper `0x140D3FFF0`.
- The post-ready branch is required to reach Type47's sequential requests: `0x14016D05F → 0x1407592B0` (logical 2169 / inner2 / group23) and `0x14016D074 → 0x140759B70` (logical 2170 / command4).
- Latest connection `99f88337-000001` shows raw2169 at 16:24:03.048, raw2169 ACK at .060, raw2170 at .062, raw1199 at .063, and SeasonPass ACK raw1330 at .071. This strongly attributes the request pair to the Type47 post-RootReady path. A second raw2170 callsite exists, so do not claim the packet is globally unique.
- RootReady pass does not prove visible rendering or child pointers.

## Exact remaining child checks
1. SelectMode: Type47 creates controller at owner `+0x60`; base root loader resolves parent control `SelectMode` and invokes its vtable `+0x80` (`0x140D4DE80`). At `0x140D4DEFA`, record RAX and controller `[owner+0x60]+0x10`. Confirm parent control lookup succeeded, returned child pointer is non-null, and Join_1–Join_10 are attached/visible.
2. Sylinder: Type47 callback resolves parent control `Sylinder`; at `0x14016CF7D` it calls the dedicated child loader `0x1400C46F0` / `0x1400C4730`, then stores the returned pointer at owner `+0x248`. Record lookup result, RAX, and owner `+0x248`. If non-null, confirm `MyAtelierBtn` lookup and handler attachment.
3. If either child returns null, inspect the exact Client GUI loader diagnostic and the child path/control tree. The Type47 parent can remain RootReady when a child lookup/load fails.
4. If both children are non-null, investigate visible/active state of the root controls and the event-channel selection/display handoff.
5. Audit TR Auction command5 separately; the current Server withholds it. Its Client ACK layout is status:int32, optional int64 for status1/6, state:int32, time:int64; semantic values remain unknown. Do not fabricate an ACK.

## Client/Server resource cross-checks
- `Atelier_roominfo.txt` has ten Join_1–Join_10 rows for RoomKinds392–400/402; these align with Server PlayerCount/Schedule.
- `Atelier_MyAtelierCollectionData.data` Group23 / CollectionType187 has Schedule_End 2027-09-13 06:00:00, so it is not expired on 2027-01-01.
- SeasonPass Kind19/Group1 appears in Client config and in the four-row Server UserInfo ACK.
- Leaflet pages have effective dates 2023-06-14 through 2023-07-04 but no explicit end date; do not treat as expired without proving the Client's date-selection rule.
- raw865/logical1464 is `eServer_COMMUNITY_SERVER_PROTOCOL` and occurs in ordinary login; it is not Atelier.

## Do not change
- No PartyType, useCompetitionEvent, PlayerCount, Schedule, raw2117, ACK serializer, or opcode-map edits.
- No DB MapInfo rows until raw207 exists and authoritative values are sourced.
- Do not patch Parent SubDlgRouteJ/N without proving the generic route metadata overrides the explicit Type47 direct child paths.
- Keep the Kind19 test row and rollback ledger until the separate SeasonPass UI test concludes.

Reports: `reports/R188607/G01_Atelier_Type47_RootReady_Packet_Correlation_and_Child_GUI_Failure_Boundary_2027-01-01.md`; resource configuration: `reports/R188607/G01_Atelier_Client_Resource_Schedule_and_Leaflet_Config_2027-01-01.md`.
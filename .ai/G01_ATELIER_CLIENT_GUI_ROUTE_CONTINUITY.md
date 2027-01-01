# G01 Atelier — Client GUI route continuity

Updated: 2027-01-01
Active target: R188607
Active branch: `work/r187237-room-inner-opcode-compat`

## Current concrete finding

The Client resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` (Research main blob `5282d6ebec169a4de6b76452642d3c81837b2216`) wires its `SelectMode` frame through `SubDlgRouteJ` to the old path:

`gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui`

But the Client also contains the dedicated `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui` (blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`), whose internal dialog name is `2025_Atelier_SelectModeDlg` and which has Join_1..Join_10. The currently referenced Nightmare file has internal name `2021_EmotionIsland_SelectModeDlg` and Join_1..Join_9.

Comparison: 2025 Spring's lobby parent routes SelectMode to its own 2025 Spring dialog.

Detailed evidence: `reports/R188607/G01_Atelier_Client_GUI_Route_Check_2027-01-01.md`
Commit: `20b51536be6bb0a677792b5d83974e22b5adb45f`

## Client room contract already read

`atelier_roominfo.txt` defines Join_1..Join_10:
- MapNum: 5314, 5315, 80301, 80302, 5316, 5317, 5314, 5314, 5314, 5318
- RoomKind: 392, 393, 394, 395, 396, 397, 398, 399, 400, 402
- ItemMode=3 (NotCheck), TeamMode=0 (Single), RoomMode=RoomKind.

`atelier_roomentryinfo.txt`: Join_2 requires running distance >= 0.

`atelier_mapdroplist.data`: RandomInfoBtn rotates RoomKinds 398,399,400.

`eventchannelgameroomui.data` entry 8: TeamIndex1=148; SingleTeamCountRoomKind=392..400 (402 is omitted from this count list but remains configured as Join_10).

## Keep separate from server blocker

Earlier user DB output shows no `essenroomkindid` or enabled `essencompetitionevent_playercount` rows for RoomKinds 392..400/402. This blocks empty-room creation after QuickJoin reaches AgentServer; it does not establish why the Client SelectMode screen is not opening.

The Jan 1 diagnostics ring had no QuickJoin raw207, so no actual QuickJoin attempt/server failure was observed in that capture.

## Next work — simple evidence-first sequence

1. Validate that the running Client uses the exact Atelier parent GUI above. If yes, the SelectMode route should point to the Atelier-specific dialog and the Client resource pack needs to be reloaded/rebuilt for a UI test.
2. Do not add EventChannel ACKs or change Schedule fields for this symptom.
3. After the correct dialog is visible, click a Join button and confirm QuickJoin raw207. Then resolve DB RoomKind metadata from authoritative Server sources; do not copy Client RoomMode to Server GameMode.

## Verification boundary

Static resource inspection only. No Client repack/runtime test, DB mutation, C# build, or Server deployment is claimed.


## Update — 2027-01-01 runtime + full Atelier parent-child route findings

### What changed since the first report

The Jan 1 diagnostics show PlayerCount is now correctly loaded and sent:
- Cache count 45; Atelier RoomKinds392–400/402 all Min=1/Max=8.
- ACK logical1624/raw694, 550 bytes; parsed count45 and all ten target tuples are present.
- Season schedule ACK contains the ten Atelier IDs.
- No raw207 is present in the 64-entry packet history, so QuickJoin has not reached AgentServer in that test.

### Second static resource mismatch

The Atelier parent `gui3/2025_atelier/lobby/2025_atelier_lobby.gui` routes:
- `SelectMode` through `SubDlgRouteJ` to the 2024 Nightmare SelectMode file (previously documented).
- `Sylinder` through `SubDlgRouteN` to the 2024 Nightmare Sylinder file.

The Atelier-specific Sylinder child exists and contains `TierImg`, `TierName`, and `MyAtelierBtn`; the referenced Nightmare child is internally named `2023_Blossom_Lobby_SylinderDlg` and instead contains SeasonPass/Gauge controls.

### Current next step

Treat the map-selection issue as a Client GUI route/load problem until a visible Atelier SelectMode dialog is opened. Expected child paths are the two Atelier-specific files:
- `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`
- `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`

This is based on the Research resource snapshot, not yet a verified installed-package runtime. No Client pack, Server source, DB row, ACK, schedule or opcode was changed. Once the correct SelectMode appears, test only Join_1 and correlate raw207 with the now-provisioned RoomKind metadata. Keep races/GoalIn blocked by missing MapInfo.

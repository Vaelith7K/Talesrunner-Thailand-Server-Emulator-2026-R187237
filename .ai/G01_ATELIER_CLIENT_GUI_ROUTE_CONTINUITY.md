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

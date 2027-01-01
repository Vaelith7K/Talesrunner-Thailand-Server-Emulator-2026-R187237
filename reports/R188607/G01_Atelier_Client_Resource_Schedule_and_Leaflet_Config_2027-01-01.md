# G01 — 2025 Atelier Client Resource Schedule and Leaflet Configuration

Date: 2027-01-01 (Asia/Bangkok)
Target: R188607 / 2025 Atelier (TypeID47)
Research repo: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`

## Purpose

Record the tunable Client-side Atelier configuration values discovered while investigating the blank Event/Atelier Lobby page. This is documentation only; no date, reward, or Client resource value is changed.

## 1. Room selection configuration

Source: `script/eventchannel/winter2025/atelier_roominfo.txt`
Blob SHA: `e4de55a02815115cf80631a8c03d3fd855dd3290`

| Button | MapNum | RoomKind | RoomMode |
|---|---:|---:|---:|
| Join_1 | 5314 | 392 | 392 |
| Join_2 | 5315 | 393 | 393 |
| Join_3 | 80301 | 394 | 394 |
| Join_4 | 80302 | 395 | 395 |
| Join_5 | 5316 | 396 | 396 |
| Join_6 | 5317 | 397 | 397 |
| Join_7 | 5314 | 398 | 398 |
| Join_8 | 5314 | 399 | 399 |
| Join_9 | 5314 | 400 | 400 |
| Join_10 | 5318 | 402 | 402 |

All ten Client RoomKinds (392–400 and 402) match the PartyCount/Schedule rows already observed from the Server. These rows support the existence of the Join controls; they do not prove the SelectMode child GUI loaded or became visible.

## 2. New Season Pass configuration

Source: `script/eventchannel/winter2025/atelier_seasonpassdata.data`
Blob SHA: `db3930977a41add0f80788bf43e36a3d42616807`

- `NewSeasonPassKind=19`
- `NewSeasonPassGroup=1`
- `HARVEST_ITEM_TYPE=386`

The Server test has already shown Kind19 in the four-row UserInfo ACK. This resource record does not prove the Client rendered the SeasonPass panel.

## 3. My Atelier collection configuration

Source: `script/eventchannel/winter2025/atelier_myateliercollectiondata.data`
Blob SHA: `38c3aac03da4566b097f218723e800dfdb4e3031`

- `CollectionGroup=23`
- `GetRewardIndividual=true`
- One tab row: `Index=1`, `TabBtnName=TabBtn1`, `CollectionType=187`
- `Schedule_Start=2023-06-01 00:00:00`
- `Schedule_End=2027-09-13 06:00:00`

On 2027-01-01 the configured schedule has not reached its end date. The collection's group/type values match the observed Client raw2169 collection request (inner2/group23) and Server collection mapping (type187). This is not a likely date-expiry explanation for the current blank root page.

## 4. TeamJoinStart / Leaflet configuration

Sources:
- `script/eventchannel/winter2025/atelier_leaflet.txt`, blob SHA `3f4d61d154f53d85d0807b5a377ea65c35fe9998`.
- `gui3/2025_atelier/lobby/2025_atelier_teamjoinstart.gui`, blob SHA `0d030cf96dcc13a2e12f1bd8652e9165ca711474`.

The Leaflet data contains six sequential pages with effective dates:
- 2023-06-14 (page1)
- 2023-06-17 (page2)
- 2023-06-20 (page3)
- 2023-06-23 (page4)
- 2023-07-01 (page5)
- 2023-07-04 (page6)

Page6 references item numbers 132340, 132338 and 132379. The file has no explicit end-date field in the inspected rows. Do not classify it as expired solely because the last page's effective date is in 2023; the Client may retain the latest page.

The Type47 initializer stores the Leaflet path and the `2025_Atelier_TeamJoinStart.gui` path in its TeamJoinStart controller, then loads that GUI. The GUI is TRGUIDescFile version6, 5,027 bytes, and has PrevBtn/NextBtn/PrevBtnDis/NextBtnDis and DisMent1–3 controls. Native code also looks up `TimeMent`, which was not present in the resource's extracted control names. Its null lookup path skips the widget update; this is a possible label/state mismatch, not proof that the parent Event page fails to open.

## 5. Current conclusions

- The ten Join button rows and their RoomKinds are present in Client configuration and align with current Server PlayerCount/Schedule data.
- SeasonPass Kind19/Group1 is present in Client config and now appears in the Server UserInfo ACK.
- My Atelier Collection Group23/Type187 is within its configured schedule on 2027-01-01.
- Leaflet pages contain historical 2023 effective dates, but no explicit expiry was established; this may affect the leaflet information content only.
- The TeamJoinStart `TimeMent` lookup versus GUI control-name difference is a narrow child-widget candidate, not a demonstrated root blocker.

## 6. Safety boundary

No Client resource, Server code, opcode, DB row, schedule or reward was changed. No missing values have been fabricated. Any future change to Leaflet page dates, the TeamJoinStart control names, or collection schedule must be based on the intended official resource revision and a reversible comparison.
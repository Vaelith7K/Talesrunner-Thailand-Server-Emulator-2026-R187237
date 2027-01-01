# R188607 OneDayMission Event Status — Configurable Parameters

- Recorded: 2026-12-23
- Client repository: Vaelith7K/TalesRunner-R188607-Server-Research
- Client revision: 9be91d63932e102f3f6e887f44d81dd665279d94
- Source path: script/mission/essenonedaymissiongroupinfo.txt
- Source blob SHA: fc65b24709cf6cd6723a913d2d442d693f4abc55
- Client executable: trgame_unpacked(1).exe, SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8dff4382358b241713057a4
- Scope: static OneDayMission catalogue loaded by CTROneDayMissionManager; not assumed to be complete Server-side status/reward configuration.

## 1. Raw source schema

Header: fdMissionNum,fdKind,fdRootNum,fdRareType,fdImageType,fdStateInfo.

| Field | Raw format | Exact snapshot evidence | Meaning certainty / risks |
|---|---|---|---|
| fdMissionNum | Integer | 12,364 unique values, range 3829–28294 | Mission identifier by field name and unique row keys; Server DB key mapping unproven. |
| fdKind | Integer | 3: 1,349 rows; 4: 1,858; 5: 180; 6: 8,977 | Raw category discriminator. Exact enum descriptions are not established. |
| fdRootNum | Integer | 522 distinct values; -1 occurs 3,387 times | Root/parent-like field by name only. The -1 sentinel meaning is unresolved; do not infer null, no parent, unlimited or disabled. |
| fdRareType | Integer | 0: 12,154 rows; 1: 210 rows | Raw values only. Do not assume Boolean or assign rarity semantics without parser evidence. |
| fdImageType | Integer | 0/9,081; 1/210; 2/2,068; 4/27; 19/9; 22/7; 28/24; 29/20; 30/24; 31/14; 32/24; 33/24; 34/832 | Numeric image/render selector candidate by name; exact enum/render meaning is unresolved. |
| fdStateInfo | Quoted text / format string | 17 distinct strings | Client text values; exact source of the formatted number and callback/DB relationships remain unresolved. |

Snapshot totals: 12,364 data rows; fdMissionNum is unique. The file contains no date/time, timezone, active flag, probability, reward group, currency cost or claim-limit columns.

## 2. fdStateInfo raw text inventory

The most frequent exact strings in the checked-in snapshot are:

| Raw fdStateInfo text | Row count |
|---|---:|
| สำเร็จ | 5,835 |
| เข้าร่วม %d ครั้ง | 2,926 |
| %d ครั้ง | 1,068 |
| เล่น %d ครั้ง | 636 |
| ได้รับ %d ตัว | 576 |
| วิ่ง %d ครั้ง | 415 |
| เข้าร่วม | 212 |
| ชนะ %d ครั้ง | 208 |
| วิ่ง | 149 |
| เก็บเกี่ยว %d ครั้ง | 100 |
| เข้าร่วม%d ครั้ง | 73 |
| เล่น %d ครั้ | 72 |
| %d ตัว | 36 |
| ชนะ | 32 |
| ใช้ %d ครั้ง | 18 |
| ของขวัญ %d ครั้ง | 6 |
| เข้าร่ว | 2 |

These are exact Client resource strings, including truncated-looking spellings. Do not normalize or rewrite them based on linguistic assumptions. The %d token is visibly a format placeholder, but its runtime argument source is not established.

## 3. Raw numeric distributions

### fdKind

| Raw value | Count |
|---:|---:|
| 3 | 1,349 |
| 4 | 1,858 |
| 5 | 180 |
| 6 | 8,977 |

### fdRootNum

- Distinct raw values: 522.
- Exact -1 count: 3,387.
- Other values include root identifiers such as 4617, 4628, 4639, 4650, 4662 and 4673.
- The semantics of -1 and the root relationship are not inferred from distribution alone.

### fdRareType

| Raw value | Count |
|---:|---:|
| 0 | 12,154 |
| 1 | 210 |

### fdImageType

| Raw value | Count |
|---:|---:|
| 0 | 9,081 |
| 1 | 210 |
| 2 | 2,068 |
| 4 | 27 |
| 19 | 9 |
| 22 | 7 |
| 28 | 24 |
| 29 | 20 |
| 30 | 24 |
| 31 | 14 |
| 32 | 24 |
| 33 | 24 |
| 34 | 832 |

Do not infer enum meanings, Boolean semantics or eligibility from frequency distributions.

## 4. Client ownership and protocol cross-reference

CTROneDayMissionManager has a Client load path for EssenOneDayMissionGroupInfo.txt (Research tracks the lowercase filename). This proves the resource is loaded by the OneDayMission Client manager; it does not prove that every row is active or tied to raw1123/selector6.

Client ACK callback raw756 accepts response type3 and types4–6. The catalogue fdKind distribution also contains 3–6. This is numeric overlap only; a direct fdKind-to-ACK type mapping is unproven. The request selector6 likewise must not be assumed to be a row fdKind or group.

The related Request/ACK schema and raw callback path are documented in [R188607_OneDayMission_Event_Status_Client_Protocol.md](R188607_OneDayMission_Event_Status_Client_Protocol.md). The current R188607 Server raw1123/selector6 handler is fail-closed; this static catalogue is not a per-user status response source.

## 5. Change safety and unresolved items

- No schedule or timezone exists in this resource. Do not invent start/end times or assume local/UTC/server timezone.
- Preserve raw fdKind/fdRootNum/fdRareType/fdImageType values. In particular, do not infer that fdRootNum=-1 means null or unlimited.
- fdStateInfo strings are stored as text; do not replace them with guessed numeric state descriptions or assume the %d argument comes from ACK valueA/valueB.
- This report is based on the Client resource snapshot, not a live/deployed Server DB query.
- The authoritative per-user status values, success/failure status codes, response type/value mapping, Int64 field units, and any reward/claim transaction remain unknown.
- The raw1123 request selector6 and raw756 response type6 are different fields. Their numeric equality is not proof of the correct response mapping.

Cross-links: [G01 Lobby Event status](R188607_Lobby_Event_Control_Separation_Type47.md), [Client protocol report](R188607_OneDayMission_Event_Status_Client_Protocol.md), and the broader [PointGathering/Atelier/Auction configurable parameters](R188607_PointGathering_Configurable_Parameters.md).
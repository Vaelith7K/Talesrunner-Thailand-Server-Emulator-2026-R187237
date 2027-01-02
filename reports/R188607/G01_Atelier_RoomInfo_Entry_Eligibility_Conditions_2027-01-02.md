# G01 R188607 Atelier — Local stage-entry eligibility contract (2027-01-02)

## Purpose and scope

This report records only the Client-side conditions that govern entering an Atelier stage after selecting its local RoomInfo entry. It does not diagnose GUI rendering or modify Client/game resources. The purpose is to distinguish stage-card/list eligibility from room-entry/playability requirements on AgentServer and RoomServer.

Client binary provenance:
- \`trgame_unpacked(1).exe\`
- SHA-256: \`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4\`

Official/complete Research data:
- \`script/eventchannel/winter2025/atelier_roominfo.txt\`
- \`script/eventchannel/winter2025/atelier_roomentryinfo.txt\`

## 1. Ten local Atelier stage mappings

The RoomInfo file defines these ten entries:

| Entry | MapNum | RoomKind | RoomMode | TeamMode | Stepping |
|---|---:|---:|---:|---:|---:|
| Join_1 | 5314 | 392 | 392 | 0 | 1 |
| Join_2 | 5315 | 393 | 393 | 0 | 1 |
| Join_3 | 80301 | 394 | 394 | 0 | 1 |
| Join_4 | 80302 | 395 | 395 | 0 | 1 |
| Join_5 | 5316 | 396 | 396 | 0 | 1 |
| Join_6 | 5317 | 397 | 397 | 0 | 1 |
| Join_7 | 5314 | 398 | 398 | 0 | 1 |
| Join_8 | 5314 | 399 | 399 | 0 | 1 |
| Join_9 | 5314 | 400 | 400 | 0 | 1 |
| Join_10 | 5318 | 402 | 402 | 0 | 1 |

Other consistent fields:
- \`fdSubFrameNum=1\` for all ten.
- \`fdQuickJoinItemMode=0\` for all ten. Client logic maps this field into the default OFF mode (wire parameter value 4); it does not require an OLD/NEW item mode.
- \`fdItemMode=3\` for all ten; the file comment defines 3 as NotCheck.
- \`fdTeamMode=0\` for all ten; the file comment defines 0 as Single.
- \`fdStepping=1\` for all ten.

These values describe the local stage entry data sent into the Client's QuickJoin builder. They are not DB RoomKind metadata.

## 2. Client entry-condition file

The full entry-condition file contains one row:

\`\`\`
Join_2,1,0,0
\`\`\`

Its own file comment defines:
- condition type 0 = level limit;
- condition type 1 = running-distance limit;
- apply mode 0 = user may enter when current value is greater than or equal to the threshold;
- apply mode 1 = user may enter when current value is less than or equal to the threshold.

Therefore the only explicit Atelier per-button entry predicate is:

\`Join_2: running distance >= 0\`

This condition is non-restrictive for a normal nonnegative distance. No explicit row exists for Join_1 or Join_3–Join_10, so this file defines no additional per-button threshold for those entries. The file itself warns that these checks occur on the Client at button-click time and that the Server should be cross-checked separately.

## 3. Client call path and when these predicates are used

- The selected RoomInfo record is handled in Client method \`0x140D4F630\`.
- The entry-condition evaluator is called at \`0x140D4F78B\` → \`0x140D51ED0\`, with the selected record.
- The evaluator looks for a matching per-button condition; for type 1 it compares the current running-distance value against the configured threshold and uses the configured direction (>= or <=).
- This is the selected-button entry path. It is not a predicate used to construct all ten RoomInfo records or to populate their labels.
- The Client then resolves the selected RoomKind's MaxUser via \`0x140D530A0\` and submits the separate raw207 QuickJoin request through \`0x140739F50\`.

The Client's special level-200 check in this same QuickJoin method is conditional on RoomKind IDs \`0x1454\` (5204) or \`0x142B\` (5163). None of Atelier's RoomKinds 392–400 or 402 equals either value; this check does not apply to Atelier.

## 4. PlayerCount versus visible/enterable stages

The Client reads a MaxUser value for the selected RoomKind before building raw207. The lookup returns 0 if no matching capacity entry is found; the inspected caller still proceeds to the raw207 builder rather than returning early on MaxUser=0.

Thus, based on this callsite:
- Missing PlayerCount data is not proven to hide or suppress the ten local Atelier entries.
- It may produce a QuickJoin request with MaxUser=0; the current AgentServer parser reads the field but does not use it as a filter.
- The subsequent Server-side room-entry path still needs valid RoomKindInfo. Current \`Handle_RandomEnterRoom\` rejects a requested RoomKind if \`RoomHolder.RoomKindInfos\` has no matching entry. This is a later room-entry/playability gate, not the local RoomInfo card-eligibility rule.

Do not infer GameMode/Channel/PlayMode or Min/Max/Use values for these ten RoomKinds from the local CSV. No RoomKindInfo seed is specified by the Client RoomInfo file.

## 5. Relationship to the other EventChannel responses

Keep these separate:
- raw2117 / logical2125 SeasonChannelSchedule: active schedule and allowed RoomKind list; existing live row id1 already covers all ten Atelier RoomKinds.
- raw1453 / logical1088 TodayGame: separate counted data parser; current Server body is structurally malformed, but its dependency on the main ten-stage eligibility predicate is unproven.
- raw1409 / logical60 PartyInfo: 16-byte rows; Server stride matches the Client parser.
- raw991 / logical436 RoomList ACK: room-browser list, not Atelier local stage definition.
- raw207 QuickJoin: sent after a user selects a stage; separate from visibility.

The Client request raw1015 was separately traced to \`CTRRankPageDialogBase\` / \`CTRRankSportsDialogPage\` SearchBt in the ranking page, and its DWORD argument is page size 14. It is not the ten Atelier stage list source.

## 6. Conclusion / proof boundary

Confirmed Client-side entry rules:
- the ten RoomKinds and MapNums above are fixed local mappings;
- Join_2's only explicit requirement is running distance >=0;
- no explicit per-button condition is defined for the other nine entries;
- Client level-200 restriction does not target Atelier RoomKinds;
- MaxUser=0 does not short-circuit the Client's raw207 builder at the inspected callsite.

Still open:
- whether the complete Type47 page's active/preparing state is governed only by raw2117 schedule rows or by an additional Server-backed eligibility dataset;
- what exact DB values should populate RoomKindInfo and PlayerCount for the later room-entry flow. These must be recovered from an authoritative source or a controlled comparison, not guessed.

No Server code, DB rows, Client EXE or resources were changed for this report. No C# build or live Client test was performed.

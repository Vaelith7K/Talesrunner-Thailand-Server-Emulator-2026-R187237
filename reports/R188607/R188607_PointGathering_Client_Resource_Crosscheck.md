# R188607 PointGathering Client Resource Cross-Check — 2026-12-22

- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Client research repository: `Vaelith7K/TalesRunner-R188607-Server-Research` (main)
- Target: R188607 Client resources and Server PointGathering raw protocol adapter
- Scope: correlate the current Server capture-only raw2184 handler with the checked-in Client PointGathering data resources. This is static resource/source inspection only.

## 1. Server protocol state

The active Server has a profile-guarded raw outer opcode 2184 adapter. It parses the nested command as Int32 and records known request argument widths:

| Nested command | Request arguments after command | Total argument bytes |
|---:|---|---:|
| 0 | one Int32 | 4 |
| 2 | two Int32 | 8 |
| 5 | two Int32 | 8 |
| 7 | one Int32 | 4 |
| 9 | two Int32 | 8 |

The adapter returns handled and deliberately sends no ACK. Its comment states that the Client ACK-1 parser requires a nontrivial record list and nested item data. The route is intercepted before generic logical dispatch, and the raw opcode is not added to the shared opcode map. The capture-only behavior is correct as a safety boundary; request/ACK IDs alone do not establish response serialization.

The older `CompetitionEventHandle.Handle_PointGatheringMyInfo` is a separate logical Competition Event request. It reads one Int32 PG number and returns `PointGathering_MyInfoAck(pgNum, point, accPoint)` from `UserPointGathering`. This existing three-value counter ACK is not evidence that it matches the raw2184 nested command-0 ACK parser. Do not route raw2184 to that handler without a Client parser/body equivalence proof.

## 2. Client resource files present

The R188607 research repository contains the following PointGathering resources:

- `script/content/pointgathering/essenpointgathering.txt`
- `essenpointgathering_defaultreward.txt`
- `essenpointgathering_levelup.txt`
- `essenpointgathering_levelupreward.txt`
- `essenpointgathering_levelupsource.txt`
- `essenpointgathering_logic_pointadd.txt`
- `essenpointgathering_specialstepreward.txt`
- `essenpointgathering_specialsteprewardcharge.txt`
- `essenpointgathering_specialsteprewardchargelogic.txt`
- `essenpointgathering_stepreward.txt`
- `scriptpointgathering.txt`
- Team PointGathering resources under `script/content/teampointgathering/`.

The main resource schema is:
`fdNum, fdName, fdType, fdSourceItemNum, fdCount, fdBeginDateTime, fdEndDateTime, fdUsing, fdBoundsOver, fdRewardReceiveLimitCount, fdRewardCheckItemNum, fdLimitAccPoint`.

The checked-in Client data includes Atelier entries 82–88. Entry 82 is named 2025 Tales Atelier lottery board 1, has `fdUsing=true`, and its resource interval ends at 2026-12-22 07:00. Entries 83–88 are separate Atelier boards with different historical intervals and are not enabled in the checked-in resource. This is Client-side resource evidence only; it does not prove a matching Server DB row, per-user state, reward inventory, or that the current local time has passed the Client gate.

The resource contains other event IDs with `fdUsing=false`, including many old seasonal entries. Do not force-enable them. The Client resource's enabled flag and time bounds are part of the feature's local eligibility/configuration and should not be replaced by guessed Server rows.

## 3. Data-model implications

The PointGathering feature is data-driven and not reducible to a single current-point counter. The resource family separates:
- board/event identity and lifecycle fields;
- default reward group;
- level thresholds and level-up reward/source items;
- point-add probability/range logic;
- step and special-step rewards;
- charge/retry behavior;
- localized explanatory text;
- team-level PointGathering definitions and reward/rank data.

Therefore, a valid raw2184 command-0 response may need to serialize a Client-defined collection of board/progress/reward records, not just the two integers returned by the older Competition Event MyInfo ACK. The exact response fields and the command-to-resource-table mapping are still not established by this cross-check.

The existing `UserPointGathering(fdUserNum, fdPGNum, fdPoint, fdAccPoint)` usage proves only a per-user counter source for the older Competition Event path. It does not prove storage for retry counts, selected reward state, claimed rewards, special-step charges, or team progress. No new SQL or data writes are justified by the current evidence.

## 4. Work implications

1. Keep raw2184 capture-only until the R188607 Client nested ACK dispatcher and parser for each relevant command are traced field by field.
2. Trace the exact Client command-0 request caller from MissionBtn/LotteryBtn into the ACK parser and UI state update. Identify whether command0 asks for one PGNum or a broader user-info catalogue.
3. Crosswalk the parser's record fields to the Client resource tables listed above; static table presence alone is not a wire schema.
4. Inspect current R188607 Server DB table/procedure definitions before adding any persistence. Do not use 2021 procedures as the implementation contract.
5. Keep legacy Competition Event PointGathering handlers separate unless packet-level equivalence is proven.
6. Keep raw2184 interception profile-specific and before generic dispatch. Do not change global opcode mappings.

## 5. Evidence and verification boundary

- **Confirmed:** checked-in Client resource file names, field header, Atelier row 82 lifecycle values, other inactive historical rows, and the active Server capture adapter's request-width guards.
- **Confirmed:** older Competition Event MyInfo handler reads `UserPointGathering` counters and emits its own ACK class.
- **Not proven:** raw2184 ACK opcode/body, command-0 catalogue/progress semantics, command2/5/7/9 response bodies, authoritative R188607 persistence model, claim transaction rules, or UI completion.
- **Not performed:** Release build, DB runtime inspection, packet capture, or live R188607 Client test.

No production Server behavior was changed in this increment. The capture-only guard remains in place.


## 6. Important selection correction: enabled row 82 is not selected PGNum 87

The main resource contains two different Atelier entries that must not be conflated:

- PGNum 82: `2025 테일즈 아틀리에 뽑기판 1차` (2025 Tales Atelier lottery board 1), `fdUsing=true`, configured through 2026-12-22 07:00.
- PGNum 87: `아틀리에 이벤트 뽑기판` (Atelier Event Lottery Board), `fdUsing=false`, configured through 2026-02-11 06:00.

The already-traced R188607 PPv2 resource selection is **PGNum 87**. Therefore row 82 being enabled does not mean the MissionBtn/LotteryBtn UI is selecting row 82, and it does not justify substituting PGNum 82 into the raw2184 command-0 request. Conversely, the PGNum87 resource's expired/disabled state remains a real Client-side configuration constraint for the traced PPv2 path. The two entries may have different board/reward purposes; their IDs and reward tables must remain distinct.

This cross-check does not establish why the Client PPv2 still references PGNum87, whether another resource/version is loaded at runtime, or whether a server-side schedule is intended to override the Client resource. Resolve those questions by tracing the exact PPv2 PGNum read/use and live resource selection; do not silently switch the request to 82 or force-enable 87.


## 7. Regression gate added to the consolidated workflow

The existing manual compatibility workflow now invokes the focused R188607 acceptance scripts for:
- EventChannelRenewal raw request capture;
- PointGathering raw2184 dispatch isolation;
- TR Auction raw2170 dispatch isolation;
- My Atelier ItemCollection inner6 reward-claim isolation.

These are static source acceptance checks. They protect route ordering, profile isolation, known request/ACK command associations and the rule that incomplete response contracts must not produce guessed ACKs or DB mutations. Their inclusion in the workflow does not mean they have passed in GitHub Actions: the workflow is still manual and was not dispatched in this change.


## 8. Packet-frame accounting correction — 2026-12-22

A follow-up source audit found that the capture adapters for raw2184 PointGathering, raw2170 TR Auction, and EventChannelRenewal were counting the final TCP sequence byte as part of the nested request body. The already-existing R188607 ItemCollection inner6 adapter explicitly treats the decrypted frame as:

- 2-byte outer opcode;
- nested command and request arguments;
- 1-byte trailing sequence value.

The three adapters have now been aligned to compute `bodyBytes = packetBytes - 3`. This corrects the captured argument-width diagnostics: PointGathering command0's four-byte argument and TR Auction command12's two Int32 arguments are no longer reported one byte too long. The EventChannelRenewal body-size log is corrected by the same framing rule.

Focused static acceptance assertions were added for all three corrected calculations. These checks are wired into the manual workflow, but have not yet been executed by GitHub Actions or a local build in this increment. This is a diagnostic/validation correction only; it does not change ACK behavior, persistence, or the unresolved response contracts.


## 9. Detailed configurable-parameter inventory

The detailed raw-value inventory for PointGathering and the related Atelier panels is maintained separately at [`R188607_PointGathering_Configurable_Parameters.md`](R188607_PointGathering_Configurable_Parameters.md). Keep that parameter report separate from this protocol cross-check. It records exact Client resource paths/blob SHAs, schedule fields, active flags, PGNum-specific reward thresholds/groups, related Atelier Collection/Auction/Exchange settings, and unresolved date/time semantics. In particular, the PGNum87 resource row is `2026-02-11 06:00:00`; it does not itself prove a `12-02-2026` display.


## 10. Raw-2184 Client protocol deep dive — 2026-12-22

The earlier statement in §§3–5 that the raw2184 ACK opcode/body was not established is now partially superseded by a direct disassembly of the uploaded R188607 executable. The detailed parser and request analysis is recorded in the separate report [`R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md`](R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md).

New confirmed Client evidence:

- The unpacked executable SHA-256 is `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.
- The PointGathering outer receiver is raw 2184; its nested receive dispatcher is at `0x1407B5F30`.
- The Type47 Mission initializer and Lottery initializer both issue nested command 0 with one Int32 argument observed as zero.
- For these command-0 UI paths, the Client receive dispatcher has command-1 parser `0x1407B6290`. Its successful body is `status Int32 + header Int32 + recordCount Int32 + variable records`; each record has five Int32 fields, one UInt16, a count-prefixed Int32 key list, two bytes and a final Int32. The Client allocates an internal 0x58-byte record object and indexes it by the first Int32.
- The nested key list is resolved through a Client-side resource lookup. It is not yet proven to contain inventory item numbers or reward IDs.
- The Client receive dispatcher has additional parsers for selectors 2–9. Their structural read shapes and callback slots are recorded in the deep-dive report. Same-numbered outbound/inbound selectors must not be assumed to be a request/ACK pair.
- Other confirmed outgoing builders are command 2 (8 argument bytes), command 5 (8), command 7 (4), and command 9 (8). Their response pairings remain unresolved.

Server change in this increment: the R188607 raw2184 capture handler now logs `expectedResponseCommand=1` for request command 0. It records `-1` for other commands until their response pairings are proven. It still sends no ACK and performs no DB mutation.

Updated evidence boundary:

- **Confirmed:** Type47 command-0 caller path and the command-1 success/error parser schema described above.
- **Confirmed:** raw2184 receive selector dispatch for Client selectors 1–9 and the other parser read shapes at the level recorded in the deep-dive report.
- **Still unknown:** semantic names of command-1 row fields, the nested key domain, the authoritative R188607 progress catalogue, DB persistence, reward claim rules, and command 2/5/7/9 response pairing.
- **Not performed:** local/GitHub Actions acceptance execution, Release build, Server DB runtime inspection, packet capture, or live R188607 Client validation.


## 11. Type47 Mission page vs parent PPVer2 PGNum lineage (2026-12-22)

Do not treat the PPVer2 selection and the child Mission page configuration as one PGNum:

- Parent Type47 controller constructor calls Client loader `0x1402289A0` at `0x14016C2ED`, which reads `script/EventChannel/EventChannelPPVer2Data.data`. Research blob `554b99e1cdf11ab114a4cb92739d4beb857b9578` has ActiveIndex3/entry3: PGNum87, HarvestType386, PuzzleKind37.
- Mission page constructor `0x14020FD30` calls a different loader `0x140213AD0` at `0x14020FE8B`, which reads `script/EventChannel/DailyMission/EventChannelDailyMission.data`. Research blob `a888ce1f0d510fb910494b4290567e756b5f76c9` has ActiveIndex6/entry6: PGNum82, MissionType67, HarvestType386, PuzzleKind33.
- Both config rows share the Atelier GUI prefix and HarvestType386, but their parent/child owners, loaders, PGNum and PuzzleKind differ. The child Mission page is explicitly configured with PGNum82; parent PPVer2 is separately configured with PGNum87.
- Mission initializer `0x14020FF90` sends raw2184 nested cmd0/argument0=0. The argument value does not itself disclose the selected PGNum. The raw2184 cmd0→cmd1 parser pairing remains valid, but server resolution from arg0 to a board/progress context still needs to be proven.
- The Client step-reward resource lists PGNum82 thresholds 10–140 mapped to reward groups11948–11961. This is not authoritative Server progress/claim data. The main Client PointGathering catalogue, reward group mapping and server-side user progress/transaction still require a Server-side source crosswalk.

See `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md` for the separate loader addresses, object offsets, resource hashes and evidence boundary. No PGNum/date state was changed and no production Server code was altered in this milestone.

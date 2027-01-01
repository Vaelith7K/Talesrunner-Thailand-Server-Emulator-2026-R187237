# R188607 Type47 Mission vs PPVer2 PointGathering Configuration Lineage

- Date: 2026-12-22
- Client: R188607, SHA-256 `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Server branch: `work/r187237-room-inner-opcode-compat`

## Finding

The Type47 parent Event Channel controller and its child Mission page load **two different Client configuration resources through different code paths**. Both select the Atelier GUI prefix and HarvestType 386, but they use different PuzzleKind/PGNum records. The PGNum values must not be substituted for one another.

| Client owner/path | Loader | Resource | Active selection | Key values |
|---|---|---|---|---|
| Type47 parent Event Channel controller | `0x1402289A0`, called from parent constructor at `0x14016C2ED` | `script/EventChannel/EventChannelPPVer2Data.data` | `ActiveIndex=3`, entry 3 | GUI prefix `gui3/2025_Atelier/Lobby/2025_Atelier_`; HarvestType 386; PuzzleKind 37; PGNum 87 |
| Type47 Mission page object | `0x140213AD0`, called from Mission constructor `0x14020FD30` at `0x14020FE8B` | `script/EventChannel/DailyMission/EventChannelDailyMission.data` | `ActiveIndex=6`, entry 6 | GUI prefix `gui3/2025_Atelier/Lobby/2025_Atelier_`; MissionType 67; HarvestType 386; PuzzleKind 33; PGNum 82 |

## Static Client evidence

### Parent PPVer2 loader

- Parent Type47 constructor at `0x14016C2ED` directly calls `0x1402289A0`.
- The loader at `0x1402289A0` initializes its own resource/config object and accesses the static path string at `0x141CE5DD8` from callsite `0x140228A23`. That string resolves to `EventChannelPPVer2Data`.
- The Research repo's `script/eventchannel/eventchannelppver2data.data` blob SHA is `554b99e1cdf11ab114a4cb92739d4beb857b9578`. It records `ActiveIndex=3`; entry 3 has `PGNum=87`, `HarvestType=386`, `PuzzleKind=37`.

### Child Mission page loader

- Mission page constructor `0x14020FD30` calls `0x140213AD0` at `0x14020FE8B`.
- The loader at `0x140213AD0` reads configuration keys including `GuiPrefix`, `MissionType`, `HarvestType`, `PGNum` and `PuzzleKind`; the field writes visible in disassembly include object offsets `+0x1B0` (GUI prefix storage), `+0x1D0` (MissionType), `+0x1D4` (HarvestType), `+0x1A0` (PGNum) and `+0x188` (PuzzleKind).
- The resource's Research blob SHA is `a888ce1f0d510fb910494b4290567e756b5f76c9`. It records `ActiveIndex=6`; entry 6 has `PGNum=82`, `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`.
- The separate `script/eventchannelrenewal/dailymission/eventchanneldailymission.data` file is a different older resource and does not contain this Atelier entry. Do not replace the Mission page's legacy `script/eventchannel/dailymission` resource with the EventChannelRenewal one.

## Relationship to raw2184

- The Type47 Mission page initializer `0x14020FF90` sends raw outer opcode 2184, nested PointGathering command 0, with one Int32 argument observed as zero at callsite `0x14021085D`.
- The command-0 → command-1 response parser is traced in `R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md`. The R188607 Server adapter records the expected selector 1 but remains capture-only.
- The raw2184 request argument being zero does **not** prove that the server should select PGNum 0, 82 or 87. The Client page configuration owns the separate PGNum values; the opaque request selector and server-side lookup contract still require proof.
- The PPVer2 parent loader selecting PGNum87 is not evidence that the Mission page uses PGNum87. The Mission page's own constructor/loader selects PGNum82.

## PGNum82 reward configuration cross-reference

The Client resource `script/content/pointgathering/essenpointgathering_stepreward.txt` (blob SHA `983e19c83c04045d595c5dd2d9f76e038ca545b7`) contains PGNum82 step thresholds beginning at 10 and continuing by 10 up to 140, mapped to reward-group IDs 11948–11960. This is static Client configuration only. It does not establish live R188607 Server tables, user progress, claimed state, reward eligibility, or transaction behavior.

The PointGathering main resource `essenpointgathering.txt` (blob SHA `f62921377038b36405ef7127f72ade33885e6770`) has a separate PGNum82 row. This note deliberately does not infer active runtime availability from dates or substitute another PGNum's records.

## Server implementation boundary

- Keep raw2184 command0 request capture and expected response selector 1 as currently implemented.
- Do not hardcode PGNum82 or PGNum87 in the raw2184 adapter merely because either appears in a Client config. The server must first establish how request arg0=0 is resolved to the applicable mission/progress context for R188607.
- Do not build response rows from PGNum82 stepreward group IDs alone. The command-1 parser row fields and nested lookup-key semantics are still unnamed; server user-progress storage, claim state, missing/closed-board response behavior and atomic reward transaction are not proven.
- Keep the old logical PointGathering counter ACK handler separate from raw2184 nested command1.
- No production handler, ACK body, database schema or reward transaction was changed by this research increment.

## Verification boundary

- **Confirmed by Client disassembly:** the two loader functions, their callsites, distinct resource string locations and the fields copied by the Mission loader.
- **Confirmed by Research resource content:** PPVer2 ActiveIndex3/PGNum87 and DailyMission ActiveIndex6/PGNum82 with their other keys.
- **Confirmed by Server source readback:** raw2184 capture adapter still logs command0→expected command1 and sends no ACK/DB mutation.
- **Not performed:** Release build, CI workflow execution, live database/schema inspection, packet capture or live R188607 Client run.


## Existing Server PointGathering data path — candidate, not the raw2184 contract

The current Server repository does contain a separate legacy counter path:

- `CompetitionEventHandle.Handle_PointGatheringMyInfo` reads a PGNum Int32 from its own request, then calls `LoadPointGathering(userNum, pgNum)`.
- `LoadPointGathering` executes `SELECT fdPoint, fdAccPoint FROM UserPointGathering WHERE fdUserNum=@u AND fdPGNum=@p`.
- It responds through `PointGathering_MyInfoAck(pgNum, point, accPoint)`, a compact PGNum/two-counter ACK.
- The same source comment says the board catalogue itself resides in Client `essenpointgathering.txt`; Server stores per-player counters in that legacy table.

This proves an existing **two-counter per-user read** is available in the repo, but it does not prove it supplies the raw2184 nested command1 records. The raw2184 Client parser requires header/count and variable row records with nested key lists, so returning the compact legacy ACK in response to raw2184 would be a wire-contract mismatch. The old query also does not by itself establish per-row mission completion, reward claim state, nested key data, board lifecycle handling, or an idempotent reward transaction.

Therefore keep `UserPointGathering` noted as a possible progress source to cross-check, not as a proven full backend data source for the R188607 command1 parser. Do not wire it into `PointGatheringR188607Handle` until a Client field-to-data mapping and DB schema/claim contract are established.


## 2026-12-23 — Parameter report cross-link

The full selector-field inventory for the Parent PPVer2 and Mission DailyMission resources is now recorded in [PointGathering configurable parameters §16](R188607_PointGathering_Configurable_Parameters.md). This includes both ActiveIndex values, GUI prefix, HarvestType, PuzzleKind, MissionType and PGNum with Research blob provenance, the master-row `fdUsing`/date cross-check, and the guardrail that raw2184 arg0=0 does not encode PGNum. No new Server data mapping is implied.


## 2026-12-27 — PPVer2 parser and PGNum87 StepReward filter closed

The parent loader proof is now deeper than the resource-value cross-check in the earlier section:

- RTTI identifies CTREventChannel_PPVer2MainDlg (TypeDescriptor string VA 0x142928C30). Its constructor calls 0x1402289A0 at 0x14016C2ED, then initialization method 0x140227E60 at 0x14016C2F5.
- Loader 0x1402289A0 reads script/EventChannel/EventChannelPPVer2Data.data. It looks up ActiveIndex, parses string "3", uses that string as the top-level record key, then reads GuiPrefix. The selected record's GuiPrefix is stored at +0xB8; HarvestType at +0xD8; PuzzleKind at +0xDC; PGNum at +0xE0.
- PGNum87 is not merely a value that happens to match a PointGathering resource row. Method 0x140227E60 reads EssenPointGathering_StepReward.txt, parses the first column fdPGNum, converts it to an integer, and compares it to owner +0xE0 at 0x1402284AA. Equality branches to matching-row processing at 0x1402284FD.
- The exact 11 PGNum87 rows are recorded in PointGathering configurable parameters §17 and R188607_EventChannelPPVer2_Configurable_Parameters.md: point thresholds 50,100,150,200,250,300,350,400,450,500,600; reward-group IDs 12345–12355.
- The dynamic GuiPrefix is also consumed by PPVer2 method 0x1402248C0, reached from the LotteryBtn name branch at 0x14016F8DB. It constructs ItemLotteryLvBtnDlg.gui and ItemLotteryBase.gui paths and passes them to resolver 0x1400C46F0. Matching Atelier GUI resources exist in Research.

This strengthens the static Client resource-selection chain only. It does not make raw2184 arg0=0 a PGNum, does not establish a Server progress/claim schema, and does not prove reward-group IDs are ItemNums. Mission child PGNum82 remains a separate context. HarvestType386 and PuzzleKind37 meanings remain unresolved.

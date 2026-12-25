# R188607 PointGathering Raw-2184 Client Protocol Deep Dive

- Recorded: 2026-12-22
- Target Client: R188607
- Client executable: `trgame_unpacked(1).exe`
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Client binary size: 50,590,720 bytes
- Research source: the user's Library copy of the unpacked R188607 executable, independently SHA-256 verified during this inspection
- Server repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Server branch: `work/r187237-room-inner-opcode-compat`
- Scope: raw outer opcode 2184 request builders, nested receive dispatcher, response parsers and the exact Client body layout that is directly visible in disassembly.
- Evidence level: static disassembly of the SHA-256-identified Client binary. No live packet capture or Server DB runtime verification was performed.

## 1. Why this report exists

The active Server adapter for raw 2184 was capture-only because the request/response structure had not been established precisely enough to serialize a response. This report supersedes the earlier broad statement that the Client ACK body is wholly unknown.

The analysis now establishes the exact command-0 user-info response parser, including its variable-length row layout. It also records the other nested selectors handled by the Client receive dispatcher. The existence of a receive parser for a selector does **not** by itself prove that it is the response to an outbound request with the same selector number. Do not pair commands by number or name alone.

This report is separate from the configurable-parameter report. It records protocol evidence, not a new set of schedule or reward values.

## 2. Raw outer protocol and Client receive dispatcher

The Client uses raw outer opcode **2184** (hex `0x0888`) for the PointGathering nested protocol.

| Component | Client VA | Confirmed behavior |
|---|---:|---|
| Nested receive dispatcher | `0x1407B5F30` | Reads the nested selector as Int32, subtracts one for a 1-based jump table, and dispatches selectors 1–9 to receive handlers. |
| Command-0 response parser | `0x1407B6290` | Parses status, response header, a collection of 0x58-byte Client records and a completion callback. |
| Dynamic Int32 vector reader | `0x14075F5F0` | Reads Int32 count followed by that many Int32 values. |
| Nested resource-key list reader | `0x140761820` | Reads Int32 count followed by Int32 keys and resolves each key through a Client-side lookup structure. |
| Client per-record lookup tree | `CNetClientManager + 0x9980` | Stores records keyed by the first Int32 in the record. |
| Listener/manager completion callback object | `CNetClientManager + 0x6618` | Receives success/error callbacks through the vtable slots listed below. |

The dispatcher has explicit receive branches for nested selectors **1 through 9**. Selectors 10–18 fall through the dispatcher's default/epilogue path in the inspected function; no receive parser is dispatched for them there.

### Receive selector map

| Incoming nested selector | Parser / code | Confirmed body outline after selector |
|---:|---:|---|
| 1 | `0x1407B6290` | status Int32, header Int32, row count Int32, repeated structured 0x58-byte records, success callback `+0x3090`. |
| 2 | `0x1407B6710` | status Int32, five Int32 values, dynamic Int32 vector, trailing byte; callback path `+0x3098` or `+0x30A0` depending on a parsed value. |
| 3 | `0x1407B6AA0` | status Int32, seven Int32 values, dynamic Int32 vector; callback `+0x30A0`. |
| 4 | `0x1407B68F0` | status Int32, key Int32, another Int32, dynamic Int32 vector, UInt16, final Int32; callback `+0x30A8`. |
| 5 | Inline at `0x1407B5FCA` | status Int32, key Int32, value Int32; updates the keyed record and calls `+0x30B0`. |
| 6 | Inline at `0x1407B6047` | status Int32, one Int32, then a separate structured-list parser at `0x14075D3A0`; callback `+0x30B8`. |
| 7 | `0x1407B6C70` | status Int32, row count Int32, repeated structured 0x58-byte records, trailing byte; callback `+0x30C8`. |
| 8 | `0x1407B6FA0` | status Int32, three Int32 values, one byte, dynamic Int32 vector; updates keyed state and calls `+0x30D0`. |
| 9 | Inline at `0x1407B617A` | status Int32, key Int32, byte, Int32 value; updates the keyed record and calls `+0x30D8`. |

The callback slot names and semantic field names are not exposed by these parser instructions alone. The report therefore keeps them as offsets and raw field positions rather than inventing business terminology.

## 3. Outbound Client request builders

Five concrete nested request serializers were identified. They all write outer opcode 2184 before their nested selector.

| Nested request selector | Builder VA | Arguments after selector | Client builder shape |
|---:|---:|---|---|
| 0 | `0x140756F00` | one Int32 | 4 bytes |
| 2 | `0x140757070` | two Int32 | 8 bytes |
| 5 | `0x140757410` | two Int32 | 8 bytes |
| 7 | `0x1407575E0` | one Int32 | 4 bytes |
| 9 | `0x140757240` | two Int32 | 8 bytes |

### Type47 Mission and Lottery command-0 callsites

- The Atelier Mission initialization path reaches builder `0x140756F00` at callsite `0x14021085D`, with the second argument register set to zero.
- The Atelier Lottery initialization path reaches the same builder at callsite `0x14022523E`, also with the second argument register set to zero.
- A further callsite at `0x140225D33` uses the same command-0 builder in the related Lottery flow.
- The command-0 Client request therefore carries a single Int32 argument with observed value **0** in these Type47 initialization paths.

The same Client receive dispatcher has the command-1 parser described in §4. This is the direct command-0 → command-1 response path established for the Mission/Lottery user-info request. Other request builders (2, 5, 7 and 9) are recorded as confirmed outbound shapes, but their one-to-one response pairings are not inferred from numeric similarity.

## 4. Command-1 response — exact Client user-info record layout

Parser: `0x1407B6290`

On success, the Client reads:

1. `status`: Int32. A nonzero value invokes the shared failure callback at vtable slot `+0x30C0`.
2. `headerValue`: Int32. Its semantic meaning is not yet established.
3. `recordCount`: Int32.
4. `recordCount` repetitions of the variable-length record below.
5. On complete success, records are merged into the Client manager's keyed tree at `+0x9980`, then the completion callback at vtable slot `+0x3090` is invoked.

### Per-record wire layout

Each record has five Int32 fields, one UInt16, a nested key-list, two bytes and a final Int32:

| Relative wire offset within record | Type | Width | Client handling |
|---:|---|---:|---|
| 0 | Int32 | 4 | First value; used as the keyed-tree key and copied to the Client record at object offset `+0x20` and `+0x28`. |
| 4 | Int32 | 4 | Copied to Client record offset `+0x2C`. |
| 8 | Int32 | 4 | Copied to Client record offset `+0x30`. |
| 12 | Int32 | 4 | Copied to Client record offset `+0x34`. |
| 16 | Int32 | 4 | Copied to Client record offset `+0x38`. |
| 20 | UInt16 | 2 | Copied to Client record offset `+0x3C`. |
| 22 | Int32 count + Int32[count] | 4 + 4×count | Parsed by `0x140761820`; keys are resolved against a Client-side resource lookup and deep-copied to object offset `+0x40`. |
| after nested list | Byte | 1 | Normalized to a boolean and copied to object offset `+0x50`. |
| next | Byte | 1 | Copied to object offset `+0x51`. |
| next | Int32 | 4 | Copied to object offset `+0x54`. |

The fixed record payload is **32 bytes plus 4 bytes for every nested key**. The Client allocates an internal **0x58-byte (88-byte)** object for each record. The 88-byte allocation is an internal object size; it is not the wire record stride because the nested key-list is variable length.

### Nested key-list behavior

The helper at `0x140761820` reads:
- an Int32 key count;
- then that many Int32 keys.

Each key is looked up through Client helper `0x140068490` and retained in an internal list structure. This is not proven to be a list of inventory item numbers. The lookup domain must be identified before the Server maps these values to item IDs, rewards, or catalogue entries.

### Command-1 evidence boundary

**Confirmed:** field widths/order, count position, nested key-list shape, internal object allocation size, object offsets, keyed-tree location and success/error callback slots.

**Unknown:** semantic names of the five Int32 fields, UInt16, the two bytes and final Int32; semantic identity of nested lookup keys; exact relationship between those values and PGNum or reward-group configuration.

Do not serialize placeholder zeros or reinterpret reward-group IDs as nested keys.

## 5. Additional receive parser details and limits

This section records structural facts that are useful for future Server serializers while deliberately withholding semantic names.

- **Selector 2:** after status, five Int32 values are read. A dynamic Int32 vector follows, then one byte. The Client updates three fields on the keyed record and selects between callback slots `+0x3098` and `+0x30A0` depending on the second parsed scalar.
- **Selector 3:** after status, seven Int32 values and a dynamic Int32 vector are read. Four of the Int32 values update the keyed Client record; the callback uses slot `+0x30A0`.
- **Selector 4:** after status, a key and one additional Int32 precede a dynamic Int32 vector; a UInt16 and a final Int32 follow the vector. The UInt16 is stored at Client record offset `+0x14`; callback slot is `+0x30A8`.
- **Selector 5:** after status, a key and value Int32 update Client record offset `+0x0C`; callback slot is `+0x30B0`.
- **Selector 6:** after status and one Int32, the Client delegates the remaining structure to `0x14075D3A0` and then calls `+0x30B8`. The delegated record schema remains to be decoded.
- **Selector 7:** the body starts with status and row count, then uses the same 0x58-byte internal record format as selector 1, followed by a byte. It merges rows into the same keyed Client tree and calls `+0x30C8`.
- **Selector 8:** after status, three Int32 fields and a byte precede a dynamic Int32 vector. The handler updates fields in the keyed record and calls `+0x30D0`.
- **Selector 9:** after status, the Client reads key Int32, byte and Int32 value; it stores the byte/value at record offsets `+0x29` and `+0x2C`, then calls `+0x30D8`.

The presence of these receive branches does not prove the five outbound builders pair with the same-numbered or next-numbered responses. Only the Type47 command-0 request to command-1 user-info parser is currently paired by the traced Mission/Lottery initialization path and parser behavior.

## 6. Consequences for the R188607 Server

1. Keep raw outer opcode 2184 intercepted before the shared logical opcode switch and only for ProfileId R188607.
2. Keep the old `CompetitionEventHandle.Handle_PointGatheringMyInfo` path separate. It returns a distinct `PointGathering_MyInfoAck` contract containing PGNum and two counters; it is not the 2184 command-1 catalogue response.
3. For Type47 Mission/Lottery initialization, the expected Client response selector is **1**, with the command-1 variable record body from §4. A one-counter or empty ACK cannot satisfy this parser.
4. The other outbound command builders remain shape-confirmed but response pairings and business semantics must be traced before the Server sends anything.
5. Do not create a new SQL schema or grant rewards from this parser alone. First identify:
   - which resource catalogue the command-1 rows represent;
   - the semantic meaning and authoritative source for each scalar field;
   - the nested key lookup domain;
   - the user's progress/claim state and duplicate-prevention rules;
   - the response/error behavior for missing, expired or inaccessible boards.
6. The Client resource configuration and Reward Group mappings remain in `R188607_PointGathering_Configurable_Parameters.md`; this protocol report does not change those values.
7. Keep the adapter capture-only until an R188607 data source and an idempotent transaction contract have been verified.

## 7. Server change in this increment

The profile-specific raw-2184 adapter continues to withhold ACKs and all DB mutations. Its diagnostic now records `expectedResponseCommand=1` for nested request command 0, because the Type47 Mission/Lottery command-0 builder and Client command-1 response parser are directly traced. For request commands 2, 5, 7 and 9 the field remains `-1` until their response pairings are proven.

The existing request-width diagnostics remain:
- command 0 → 4 argument bytes;
- command 2 → 8 argument bytes;
- command 5 → 8 argument bytes;
- command 7 → 4 argument bytes;
- command 9 → 8 argument bytes.

A focused static acceptance assertion was added for the command-0 → command-1 evidence. It verifies source declarations only; it has not been executed by GitHub Actions or a local build in this increment.

## 8. Verification boundary

- **Executable identity:** SHA-256 verified against the uploaded R188607 research executable.
- **Client request builders:** statically disassembled.
- **Mission/Lottery command-0 callsites:** statically disassembled.
- **Client nested response dispatcher and parser:** statically disassembled.
- **Server raw-2184 handler:** updated to log only the directly proven command-0 response selector.
- **Acceptance test:** updated, but not executed in this increment.
- **Release build:** not run.
- **Database runtime inspection:** not run.
- **Live R188607 Client test:** not run.


## 9. Type47 Mission page vs PPVer2 parent configuration lineage

A follow-up disassembly of the owning constructors establishes that the same Type47 page does not use one shared PGNum configuration:

- The Type47 parent controller constructor calls PPVer2 loader `0x1402289A0` at caller `0x14016C2ED`. The loader uses resource `script/EventChannel/EventChannelPPVer2Data.data`; the Research resource has `ActiveIndex=3`, entry 3 `PGNum=87`, `HarvestType=386`, `PuzzleKind=37`.
- The child Mission page constructor `0x14020FD30` calls the distinct loader `0x140213AD0` at `0x14020FE8B`. That loader reads `script/EventChannel/DailyMission/EventChannelDailyMission.data`, including `GuiPrefix`, `MissionType`, `HarvestType`, `PGNum` and `PuzzleKind`. Its checked-in resource has `ActiveIndex=6`, entry 6 `PGNum=82`, `MissionType=67`, `HarvestType=386`, `PuzzleKind=33`.
- These are two independent config-load paths: parent PPVer2 PGNum87 vs child Mission page PGNum82. The common Atelier GUI prefix and HarvestType386 do not make the PGNum/PuzzleKind values interchangeable.
- The Mission initializer still sends raw2184 nested command0 with argument0=0. That wire argument is not itself proof of the configured PGNum. Do not hardcode either PGNum in the server capture adapter until the R188607 request-to-server-context lookup is established.
- The static Client step-reward resource has PGNum82 thresholds 10–130 and reward group IDs11948–11960. These are reference-only configuration values, not proof of live Server DB rows or claim state.

The full address/resource/hash crosswalk is in `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`.

Implementation remains unchanged: raw2184 request command0 logs expected command1 and sends no ACK/DB mutation. The command-1 field semantics, nested key domain, authoritative user progress, reward eligibility and transaction contract remain open.


## 10. Existing Server counter query is not a raw2184 ACK implementation

The current source contains a legacy `CompetitionEventHandle.Handle_PointGatheringMyInfo` path that accepts a PGNum Int32, reads `UserPointGathering.fdPoint/fdAccPoint` for the user and emits `PointGathering_MyInfoAck(pgNum, point, accPoint)`.

This is a separate compact two-counter serializer. It is not the raw2184 command-1 parser schema documented above (status/header/count plus variable records and nested key arrays). The legacy source can be retained as a candidate progress-data cross-check, but it cannot be sent as raw2184 ACK1 without an evidenced field mapping and the matching outer/nested wire route. It also does not establish individual Mission pane completion, nested lookup keys, reward claim state or atomic claims.

A static source crosswalk and the distinct PGNum loaders are recorded in `R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md`. No Server DB table/schema/procedure for raw2184 was found in the current source tree by this pass; no live DB schema was inspected.


## 11. Mission page RewardBtn — raw2184 command-5 request arguments

A deeper trace of the Mission page's secondary GUI-action interface establishes a second PointGathering request path beyond the command-0 page bootstrap.

### GUI action to request builder

- Mission page constructor `0x14020FD30` initializes a secondary interface at the page object's `+0x10) subobject. Its vtable address point is `0x141CE54D8`; virtual slot `+0x28) resolves to action dispatcher `0x140211CD0`.
- The dispatcher compares the child action name against Client string `RewardBtn` at VA `0x141CD52F8`.
- On that branch (callsite `0x14021204A`), it reads the integer property named `rewardPoint` (Client string VA `0x141CE51A8`) via property lookup helper `0x141951940` and integer conversion helper `0x1419503B0`.
- The property lookup result is moved into `r8d) as the second argument. The first argument is read from `[r14+0x190]`. Since the dispatcher `this) pointer is the secondary subobject at original page object `+0x10), that field resolves to original page object `+0x1A0), which the Mission configuration loader populates from the `PGNum` key.
- The child Reward dialog resource is included by `2025_atelier_mission.gui` as `2024_nightmare_missionrewarddlg.gui`; the linked Research resource `gui3/2024_nightmare/lobby/2024_nightmare_missionrewarddlg.gui` (blob `2a7e2fc3579b0d2ff659b6c5b21ed50c2fa4bf2`) contains the `RewardBtn` action name. The Mission subdialog resource contains `GetBtn` as a separate control; do not conflate that with RewardBtn.

### Wire builder

Builder `0x140757410` receives `edx=PGNum` and `r8d=rewardPoint property value`. It writes:
1. outer raw opcode `2184` (`0x0888`);
2. nested command Int32 `5`;
3. first Int32 argument from `edx` (Mission page PGNum);
4. second Int32 argument from `r8d` (the `rewardPoint` property value).

The nested command plus two Int32 arguments is 12 bytes; the full decrypted frame adds the 2-byte outer opcode and trailing sequence byte. The request's second field is identified by its source property name only; this trace does not prove whether it means a reward threshold, reward index, group ID or another semantic quantity, and its runtime numeric value was not fixed by the static GUI resource inspection.

### Receive-side limit — do not infer command-5 ACK

The raw2184 receive dispatcher has an inline **incoming selector-5** handler at `0x1407B5FCA`. It reads status Int32; on status zero, it reads a key Int32 and value Int32, updates the keyed Client record at offset `+0x0C), and invokes callback slot `+0x30B0`. This is the *incoming selector-5 parser shape*, not yet a proven response to the RewardBtn's outbound command-5 request. The parser's matching number is not sufficient evidence of a request/ACK pairing; existing adapter expectation for outbound command5 therefore remains `-1`.

Do not connect the neighbouring `onRecvCompetitionEventPointGatheringRewardAck/RewardFailed` callback-name strings to this selector until the actual callback/vtable route is closed. Do not repurpose a legacy CompetitionEvent point-reward packet or its DB procedure for this raw2184 action based on the shared word “reward”.

### Server capture change

The R188607 raw2184 capture adapter now decodes and logs both Int32 arguments whenever an eight-argument-byte request is received. This makes the Client-confirmed `PGNum` / `rewardPoint` pair observable for command5 without naming an unverified second-field meaning, changing response pairing, emitting an ACK or mutating any data. The static acceptance test checks the second-argument capture and preserves the rule that only request command0 has a proven expected response selector.

## 12. Verification boundary for Mission RewardBtn

- **Confirmed by static Client disassembly:** RewardBtn action branch, `rewardPoint` property lookup/conversion, Mission PGNum field source, command5 builder and raw packet field order.
- **Confirmed by Client resource:** the 2025 Atelier Mission page references the 2024 Nightmare reward dialog containing the RewardBtn control name.
- **Confirmed by Server source readback:** capture adapter now records both first and second Int32 argument positions for 8-byte argument payloads; `ExpectedResponseCommand(5)` remains `-1`.
- **Still unknown:** runtime rewardPoint values, semantic meaning of rewardPoint beyond the Client property key, command5 response pairing/callback mapping, server-side authoritative reward catalogue, claim result rules, persistence and transaction semantics.
- **Not performed:** local acceptance execution, GitHub Actions run, Release build, live DB schema inspection, packet capture or live Client/Server test.


## 13. Do not fold Mission row GetBtn into raw2184

The Type47 Mission page also emits a separate outer raw370 row claim request from GetBtn/AllGetBtn, with body `[Int32 9, Int32 rowKey]`. This is neither nested command5 RewardBtn nor the raw2184 command0 bootstrap. The full call graph, opcode translation gate and current Server kind-9 hydration gap are documented in `R188607_Type47_Mission_GetBtn_Raw370_Contract_Gap.md`.

## 14. Keep named CompetitionEvent RankAck / TeamPointAck callbacks separate from raw2184

A second set of Client consumers appears near the EventChannelListInfo parser object's virtual methods. Their labels look similar to PointGathering, but their receiver roots and call paths differ from the raw2184 nested-selector dispatcher.

### 14.1 RankAck-named Client routine

The function body at VA `0x141622080`:
- emits diagnostic `onRecvCompetitionEventPointGatheringRankAck (%d)(%d)` using .rdata string VA `0x141F4C518` at callsite `0x1416220B9`;
- emits `onRecvCompetitionEventPointGatheringRankAck vector size (%d)(%d)` using string VA `0x141F4C4D0` at callsite `0x141622111`;
- measures two collection ranges (one range is divided as 16-byte records; the other as 24-byte tree-node records) and traverses the second tree;
- after its guard/traversal, loads the EventChannelListInfo/global event object at `0x142B40AD0`, takes subobject `+0x30`, and calls that subobject's vtable slot `+0x168` at `0x1416221B3`, passing the original routine argument in RDX.

This establishes a Client routine explicitly labelled as the CompetitionEvent PointGathering RankAck consumer and its call into the global object's `+0x168` method. It does **not** establish its exact outer raw opcode number or any relationship to one of raw2184's nested commands.

### 14.2 Adjacent TeamPointAck is a different receiver and has a known legacy wire mapping

The preceding function at `0x141622030` logs `onRecvCompetitionEventPointGatheringTeamPointAck (%d)` (string VA `0x141F4C458`, use at `0x14162203D`) and invokes a different receiver path: it calls `0x14123C030`, obtains the object at returned pointer `+0x2D00`, takes that object's `+0x30` subobject, then calls vtable slot `+0x160` at `0x14162206E`. This is not the same receiver root as the RankAck function's global `0x142B40AD0` path.

The repository's R188607 opcode table independently maps:
- `eServer_COMPETITION_EVENT_POINT_GATHERING_TEAM_POINT_REQ`: raw wire `1132` → logical `1826`;
- `eServer_COMPETITION_EVENT_POINT_GATHERING_TEAM_POINT_ACK`: raw wire `426` → logical `1632`.

The corresponding enum values are logical 1826/1632. The Server method `CompetitionEventHandle.Handle_TeamPointGathering` sends `CompetitionEvent_TeamPointAck(LoadTeamPoints(), last)` (source path `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`, lines 276–279). This is a separate legacy TeamPointGathering exchange. Do not substitute its raw426/logical1632 ACK for raw2184 responses.

The inspected opcode enum and R188607 map contain the named TeamPoint request/ACK rows above; no separately named `COMPETITION_EVENT_POINT_GATHERING_RANK_ACK` entry was found in those two sources. Keep the RankAck routine's exact outer wire ID **unassigned** until its actual dispatch/registration edge is found.

### 14.3 The separate +0xD8 tree-update routine remains unnamed

The routine at `0x1416369F0` walks 16-byte input records. It reads a 16-bit key from `[r8]`, compares it against a tree node's 16-bit field at `+0x1C`, and writes the record's 32-bit value from `[r8+8]` to the matched node's `+0x20` field. It then obtains the same global object `0x142B40AD0`, takes subobject `+0x30`, loads vtable slot `+0xD8` at `0x141636AEF`, and calls it at `0x141636B26` with multiple original arguments.

No diagnostic string in this routine establishes a business name for that tree or callback. Treat this as an observed keyed-tree update followed by a virtual callback, not as selector sorting, TypeID lookup, RankAck, or a raw2184 command.

### 14.4 Why this does not define raw2184 ACK behavior

The raw2184 inbound parser/selector path documented in §§1–12 dispatches nested selectors against the connection-owned object rooted at `[r13+0x6618]`, using its own callback slots in the `+0x3040` through `+0x3088` range. The RankAck/+0x168 and tree-update/+0xD8 routines instead call the global `0x142B40AD0 + 0x30` object. The legacy TeamPointAck routine uses yet another receiver root from `0x14123C030 + 0x2D00 + 0x30`.

These are distinct receiver/callback paths in the disassembly. Similar names are not sufficient to merge their packet contracts. Existing raw2184 command0 bootstrap / response1 evidence and the unpaired selectors 2/5/7/9 remain unchanged. No raw2184 response ACK, schema, or DB persistence contract is inferred here.

No Server opcode, ACK serializer, shared map, DB procedure, PartyType, LOGIN_OK field, or runtime setting was changed. No build, DB runtime test, packet capture, or live Client/Server test was performed.

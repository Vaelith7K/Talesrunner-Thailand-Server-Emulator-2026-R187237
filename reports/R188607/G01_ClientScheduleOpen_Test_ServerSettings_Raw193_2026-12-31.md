# G01 — ClientScheduleOpen_Test ServerSetting Source and R188607 raw193 Path

- Recorded: 2026-12-31
- Target: TalesRunner Client R188607
- Active repository: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237`
- Branch: `work/r187237-room-inner-opcode-compat`
- Purpose: identify how the shared Client schedule override enters the Client settings map, distinguish R187237 historical capture evidence from the current R188607 wire mapping, and record the exact Server DB/cache/send path.

## 1. Key conclusions

1. The R188607 Client consumes Server settings through **raw wire opcode 193**, not raw1200.
2. The Server's legacy enum value is **logical opcode 1200**. The R188607 manifest entry is `Entry("eServer_GET_SERVERSETTING_INFO_ACK", 193, 1200)`, where Entry constructor order is `(RawWire, Logical)`.
3. With the R188607 broad TX mapping enabled, Server logical1200 is translated once at egress to Client raw193.
4. The R188607 Client raw193 parser reads an Int32 count followed by repeated length-prefixed key/value strings and inserts each pair into the shared Client setting map at singleton object +`0x93C0`. Collection gates query that same map through its +`0x93C8` tree/map member.
5. A separate historical **R187237** capture contains `ClientScheduleOpen_Test=1` in its 691-entry settings packet. It proves that the old R187237 session received that value; it does **not** prove the current R188607 database/runtime has value 1.
6. The current Server source does not create a default or force a value for `ClientScheduleOpen_Test`. It reads the DB row and includes it only when `fdOnlyServerSetting=false`. Its startup diagnostic records Missing / ServerOnly / ClientVisible, value, and inclusion status.
7. Do not set the shared override as a speculative Collection workaround. The Client binary shows five consumers, including non-Collection UI code.

## 2. R188607 Client raw193 receive parser — direct binary evidence

### Client executable identity

- File: `trgame_unpacked(1).exe`
- Size: 50,590,720 bytes
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- ImageBase: `0x140000000`

### Dispatch lookup

- Main dispatcher jump table base VA: `0x1406E5B88`.
- For this dispatcher, the raw opcode is indexed as `raw - 2`.
- raw193 therefore selects index191.
- The four-byte relative table entry at index191 is `0x006CBC90`, resolving to VA `0x1406CBC90`.
- Cross-check: raw381 uses index379 and resolves to the independently traced raw381 parser case VA `0x1406E3E6B`.

Thus the R188607 Client raw193 case dispatches to native parser block `0x1406CBC90`. Do not use the old R187237 raw76 value or raw1200 as the R188607 Client wire opcode.

### Parser behavior at VA 0x1406CBC90

The native code performs the following operations:

1. Prepares/clears the Client singleton settings container at object +`0x93C0` via helper `0x140180FA0`.
2. Reads an Int32 row count from the packet via helper `0x1406BC2C0`.
3. For each row:
   - reads the key string using helper `0x1406BC330`;
   - reads the value string using the same helper;
   - builds a key/value pair object using `0x1403D7E30`;
   - passes the pair into the settings container at singleton +`0x93C0` through helper `0x140180610`.
4. After the loop, writes byte 1 at singleton +`0x93D0` (settings-loaded state).
5. Invokes the listener callback through the current listener object's vtable slot +`0x2B0`.

The string helper `0x1406BC330` is the Client's two-byte length-prefixed string reader. The Server writer `WriteBIG5Fixed_shortSize` writes a two-byte encoded byte length followed by `TRAnsi.Encoding` bytes. The function name is historical; source inspection shows this implementation uses `TRAnsi.Encoding`, not a separate Big5 encoder.

The native parser and the earlier Collection gate evidence are consistent: the settings map populated by raw193 is the shared map that the ClientScheduleOpen_Test lookup later queries. The Collection gate reads the map structure at singleton +`0x93C8`, while the raw193 parser prepares/inserts into the containing structure beginning at +`0x93C0`.

### Direct key consumer relationship

The key literal `ClientScheduleOpen_Test` is at VA `0x141CE49C8`. The five direct references previously recovered are recorded in:
`reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md` §16.

Those consumers include the two Collection tab methods, the Atelier panel state updater, one additional setting/time helper, and `CTRCustomTextUI::LoadGUITextData`. Nonzero is a shared override, not a Collection-only flag.

## 3. Server DB → cached setting packet → R188607 raw193

### Source revisions

| Source | Current blob SHA |
|---|---|
| `ServerSettingHolder.cs` | `0e022b081786106fedf4dd20c94af9a8d372fd8b` |
| `LoginTrafficManager.cs` | `f6e547e14dbef80ad01f483aa1922b6aa67506b2` |
| `NP_Byte.cs` | `a60e5b3a706683588d91e139f464d7ba0f89405a` |
| `ClientConnection.cs` | `c8eeb900b4e4a663d8b8d68f35564376fa188f60` |
| `Opcodes.cs` | `35c16f3230c5e5d26b30d286dffcc0aa50474f6b` |
| `R188607OpcodeTable.cs` | `72baf3793eeb60ab2081f0cf73f8970483d88a76` |
| `R188607BroadTestMappingSet.cs` | `77fff48476b8aaf90d25d97b514a4e0d1148d273` |
| `OpcodeTxResolver.cs` | `4ba15081fccdda551875cc766b8400be64afea67` |
| `ProtocolProfile.cs` | `5168bf8ea9e9a6817a6710f2ab069a91db67980b` |
| `Conf.cs` | `ce9153675ce71890faeb334c3f6864a8cd86225d` |
| `ServerSettingManager.cs` | `3a58519da1d566d2481b6004db88a71ba67862f9` |
| `PacketWriter.cs` | `3ddeb84b2eeb619962fe4b906c43a7237f2a451b` |

### DB read and visibility filter

`ServerSettingHolder.LoadServerSettingInfo()` calls `ReadSettingsFromDb()`, which executes:

`SELECT fdKey, fdValue, fdOnlyServerSetting FROM tblserversettinginfo`

Each result becomes a `SettingInfo` with Key, Value and `OnlyServerSetting`.

`BuildClientSettingPacket()` then constructs:

`wireSettings = ServerSettingList.Where(w => !w.OnlyServerSetting).ToList()`

For R188607 the holder logs:

`R188607_CLIENT_SCHEDULE_OVERRIDE state={State} value={Value} fdOnlyServerSetting={OnlyServerSetting} includedInRaw193={Included}`

The state is derived from the loaded row:
- Missing: no row found.
- ServerOnly: row found, `OnlyServerSetting=true`, so excluded from the Client packet.
- ClientVisible: row found, `OnlyServerSetting=false`, so included in the packet.

This log is generated when the startup ServerSetting cache and packet are built. No runtime value was emitted or observed during this source-only audit.

### Packet body

The Server builds `DBInit.GameServerSetting` with:
1. logical `Opcodes.eServer_GET_SERVERSETTING_INFO_ACK` (enum value 1200);
2. Int32 count of Client-visible rows;
3. for each row, a two-byte length-prefixed key and a two-byte length-prefixed value using `WriteBIG5Fixed_shortSize` / `TRAnsi.Encoding`.

`NP_Byte` writes these cached bytes unchanged. `LoginTrafficManager.LoginProcess` sends `new NP_Byte(DBInit.GameServerSetting)` using `Client.SendAsync(NetPacket)`.

### R188607 TX direction — important correction

The R188607 table's Entry signature is:

`Entry(string name, ushort raw, ushort logical)`

Therefore:

`new Entry("eServer_GET_SERVERSETTING_INFO_ACK", 193, 1200)`

means:
- R188607 Client wire/raw = **193**;
- Server logical enum = **1200**.

The broad map builds its directions as:
- RX: `e.RawWire → e.Logical`;
- TX: `e.Logical → e.RawWire`.

The TX resolver looks up the incoming logical opcode in its `_logicalToRaw` dictionary and returns the mapped raw value. `ClientConnection.SendAsync(NetPacket)` calls `EncryptPacket` with outer TX translation enabled, then `EncryptPacket` calls `Profile.Tx.Resolve(logicalOp)` and rewrites the first two bytes before framing/encryption.

Source defaults in `Conf.cs` are:
- `ClientProfileId = "R188607"`;
- `EnableTxTranslation = true`;
- `EnableBroadSystemMappings = true`.

Those are source defaults, not proof of the deployed `settings.ini` values. If broad mapping is disabled, this packet is not in the current small `ApprovedTxEntries` subset; the required logical1200→raw193 translation would not be selected. Confirm the runtime TX/broad gates in the deployed configuration before relying on the raw193 wire result.

## 4. Historical capture — value 1 observed, but R187237 only

Source capture file supplied in the conversation:
- `1.txt`, 1,068,878 bytes.
- Relevant TSV row: line 9.
- Time field: `04:08:45.480`.
- UTC timestamp field: `2026-12-05T21:08:45.480Z`.
- Connection ID: `abdc90e0-000001`.
- Direction/phase: S->C / login.
- Wire/raw opcode: `76 (0x004C)`.
- Logical opcode: `1200 (0x04B0)`.
- Mapping flag: yes.
- Packet length and captured length: `23846 / 23846`, no truncation.
- Count field: 691.

A complete decode of line 9's hex was performed:
- raw opcode = 76;
- Int32 count = 691;
- parse loop successfully decoded all 691 key/value pairs using repeated two-byte key length + key bytes + two-byte value length + value bytes;
- final byte offset = 23846, exactly end of packet; zero trailing bytes;
- `ClientScheduleOpen_Test` appears at zero-based pair index 421 with value `"1"`.

The accompanying user-supplied audit note explicitly identifies that capture as an **R187237** capture (legacy CSV wire76). Therefore:
- It proves that the historical R187237 session's Client-visible ServerSetting packet contained `ClientScheduleOpen_Test=1`.
- The key appearing in the outgoing Client-visible packet implies it was not filtered as ServerOnly in that captured payload.
- It does **not** prove the current R188607 database row, its current `fdOnlyServerSetting`, or the value sent by the current R188607 Server.
- Do not call raw76 or raw1200 the R188607 wire opcode. R188607 is raw193/logical1200.

The body shape in this historical packet agrees with the R188607 Client parser's count + key/value string-list structure, but only the R188607 parser at raw193 is the active Client contract.

## 5. Runtime source-of-truth and cache timing

- `ServerSettingHolder.LoadServerSettingInfo()` reads the DB and builds the cached `DBInit.GameServerSetting` byte array.
- `LoginTrafficManager.LoginProcess` sends that cached array on login.
- The desktop `ServerSettingManager.EditSetting()` performs an SQL UPDATE on `tblserversettinginfo` and refreshes the UI grid. It does not call `ServerSettingHolder.LoadServerSettingInfo()` or rebuild `DBInit.GameServerSetting`.
- Thus a DB edit through that UI is not evidence that the already-running AgentServer's in-memory Client packet changed; a reload/restart is needed unless a verified live reload path is added.
- A `ServerSettingChange` serializer class exists for logical1201 (R188607 raw2021), but no runtime sender callsite was confirmed in the inspected paths. Do not assume this class makes the UI edit live.
- No direct DB query for the current `ClientScheduleOpen_Test` row was performed in this investigation.

## 6. Safety and implementation decision

Do not:
- add a default `ClientScheduleOpen_Test=1`;
- alter an existing row or `fdOnlyServerSetting`;
- set the key globally as a Collection-only workaround;
- infer the current R188607 runtime value from the old R187237 capture.

Reason: a nonzero value bypasses the strict date gate in multiple Client consumers outside CollectionType175/187, including the generic custom-text loader. If the current row is already ClientVisible with value1, the schedule gate is already bypassed on that Client; changing it again would be unnecessary and could affect unrelated UI features.

The correct next runtime evidence is the existing `R188607_CLIENT_SCHEDULE_OVERRIDE` startup log from the current AgentServer, or a current R188607 raw193 capture decoded from its 691/other count and key/value entries.

## 7. Regression guard and verification

Added:
`tools/tests/r188607_client_schedule_override_raw193_acceptance.js`

Included in the existing manual workflow:
`.github/workflows/r187237-room-compat-build.yml`

The test guards:
- DB SELECT and `fdOnlyServerSetting` model;
- filtering to Client-visible rows only;
- absence of a forced `ClientScheduleOpen_Test` default;
- startup diagnostic fields;
- logical1200 serializer enum and R188607 raw193/logical1200 manifest pair;
- RX and TX mapping direction;
- TX resolver and ClientConnection egress translation;
- NP_Byte wrapping and LoginTrafficManager login send;
- ServerSettingManager DB edit versus cached packet rebuild boundary.

GitHub source-readback assertions after adding this guard passed **25/25**. This is an in-memory check of GitHub-read-back source text, not execution of the committed Node test.

No current R188607 DB query, settings.ini inspection, Node process run, GitHub Actions workflow run, C# Release build, AgentServer restart, live raw193 capture, or live Client gate test was performed.

---

The full Client resource date semantics and five override consumers remain in:
`reports/R188607/G01_Atelier_CollectionResource_ScheduleParameters_2026-12-31.md`.

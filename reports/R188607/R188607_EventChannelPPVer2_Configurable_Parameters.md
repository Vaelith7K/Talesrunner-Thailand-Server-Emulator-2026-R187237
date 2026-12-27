# R188607 Event Channel PPVer2 Configurable Parameters

- Updated: 2026-12-27
- Scope: Type47 parent Event Channel / PPVer2 configuration and its 2025 Atelier Lottery UI resource path.
- Client executable: SHA-256 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- Research repository: Vaelith7K/TalesRunner-R188607-Server-Research
- Research branch/revision: main / b3d8e191e06aadc5932c1b74cd3066180571bceb
- Native source resource: script/eventchannel/eventchannelppver2data.data, blob 554b99e1cdf11ab114a4cb92739d4beb857b9578, 1,034 bytes (UTF-16LE)
- Related PointGathering resource: script/content/pointgathering/essenpointgathering_stepreward.txt, blob 983e19c83c04045d595c5dd2d9f76e038ca545b7, 17,396 bytes (UTF-16LE)

## 1. Selected PPVer2 record

The PPVer2 resource contains ActiveIndex as a JSON string, not an integer. Its value is "3", and the resource has top-level records "1", "2" and "3". The native loader reads ActiveIndex, uses its string value as the key for a second lookup in the same parsed object, and then reads the selected record's fields.

| Field | Record 1 (Nightmare) | Record 2 (Animal Village) | Active record 3 (Atelier) | Stored/format |
|---|---:|---:|---:|---|
| ActiveIndex | — | — | "3" | JSON string selector |
| GuiPrefix | gui3/2024_Nightmare/Lobby/2024_Nightmare_ | gui3/2025_AnimalVillage/Lobby/2025_AnimalVillage_ | gui3/2025_Atelier/Lobby/2025_Atelier_ | UTF-16LE source, string path prefix |
| HarvestType | 343 | 375 | 386 | Numeric identifier, unitless |
| PuzzleKind | 20 | 32 | 37 | Numeric identifier, unitless |
| PGNum | 48 | 69 | 87 | Numeric PointGathering selector |

## 2. Native owner and parser proof

- RTTI identifies the owner as CTREventChannel_PPVer2MainDlg; TypeDescriptor string is at VA 0x142928C30.
- The parent constructor calls loader 0x1402289A0 at callsite 0x14016C2ED, then calls initialization method 0x140227E60 at 0x14016C2F5.
- Loader 0x1402289A0 constructs the path script/EventChannel/EventChannelPPVer2Data.data (native string VA 0x141CE5DD8) and passes it to the generic script-data loader at callsite 0x140228A6F.
- ActiveIndex lookup: key string VA 0x141CE5240 is passed to lookup helper 0x141951940 at 0x140228ADE; conversion helper 0x141950230 is called at 0x140228AEA.
- The resulting string value is then used as the top-level record key in a second lookup at 0x140228B17, with the selected node copied at 0x140228B39. This is the native ActiveIndex -> record "3" selection edge.
- GuiPrefix is then read from that selected record (key string VA 0x141CE5230; lookup at 0x140228B5B; string conversion at 0x140228B67) and assigned to owner field +0xB8 through helper 0x14002F910 at 0x140228B77.
- HarvestType is read and stored at +0xD8; PuzzleKind at +0xDC; PGNum at +0xE0. The exact native stores are at 0x140228BE8, 0x140228C0D and 0x140228C32 respectively.

This closes the native parser path for the PPVer2 file. It is separate from the Mission child page's DailyMission loader 0x140213AD0, which selects ActiveIndex "6" / PGNum 82 / PuzzleKind 33. Do not merge the parent PGNum 87 and child PGNum 82 contexts.

## 3. PGNum 87 selects StepReward rows

The native initialization path 0x140227E60 reads script/Content/pointgathering/EssenPointGathering_StepReward.txt (native string VA 0x141CE4920). For each parsed row it converts the first column to an integer and compares that value to owner field +0xE0 (PGNum). The comparison is at 0x1402284AA; equality branches to matching-row processing at 0x1402284FD. Therefore PGNum is a row selector against fdPGNum, not a count or a raw2184 request argument.

Research file header: fdPGNum,fdPoint,fdRewardGroupID.

The exact PGNum 87 rows are:

| fdPGNum | fdPoint | fdRewardGroupID |
|---:|---:|---:|
| 87 | 50 | 12345 |
| 87 | 100 | 12346 |
| 87 | 150 | 12347 |
| 87 | 200 | 12348 |
| 87 | 250 | 12349 |
| 87 | 300 | 12350 |
| 87 | 350 | 12351 |
| 87 | 400 | 12352 |
| 87 | 450 | 12353 |
| 87 | 500 | 12354 |
| 87 | 600 | 12355 |

Confirmed effect: selecting PPVer2 record 3 selects the 11 StepReward rows whose fdPGNum is 87. fdRewardGroupID values are reward-group identifiers; they are not proven ItemNums and do not by themselves establish user progress, claim eligibility, or an award transaction.

## 4. GuiPrefix -> LotteryBtn -> Atelier item-lottery resources

- The native control-name dispatcher compares the name LotteryBtn (string VA 0x141CD9BE8); its matching branch calls PPVer2 method 0x1402248C0 at 0x14016F8DB.
- Research resource gui3/2025_atelier/lobby/2025_atelier_lobby.gui has root name 2025_Atelier_Lobby and contains two serialized LotteryBtn records at byte offsets 10,061 and 15,923. It also contains MissionBtn, CollectionBtn, SeasonPassBtn, ExchangeBtn, AuctionAdmitBtn and ArtDrawingBtn. The two LotteryBtn records are a duplicate-resource fact; which instance is active at runtime is not established here.
- Method 0x1402248C0 reads the dynamic GuiPrefix field +0xB8 and constructs resource names ending in ItemLotteryLvBtnDlg.gui and ItemLotteryBase.gui. The constructed paths are passed to resource resolver 0x1400C46F0 at callsites 0x1402249E1 and 0x140222991.
- Matching Research resources exist:
  - gui3/2025_atelier/lobby/2025_atelier_itemlotterylvbtndlg.gui — blob 57fcca8ae444b11812e8ff97a19ac6113d499cbf, 2,440 bytes; root name 2025_Atelier_ItemLotteryLvBtnDlg.
  - gui3/2025_atelier/lobby/2025_atelier_itemlotterybase.gui — blob baeb44e4c516c63ecd04a13de4acd08bbaea29c3, 23,858 bytes; root name 2025_Atelier_ItemLotteryBase.
  - gui3/2025_atelier/lobby/2025_atelier_lobby.gui — blob 5282d6ebec169a4de6b76452642d3c81837b2216, 16,238 bytes; root name 2025_Atelier_Lobby.
- This proves the dynamic prefix is consumed by the PPVer2 Lottery UI resource path. It does not prove that the Research snapshot is the exact installed package or that the live resource provider resolves every path successfully.

The separate hard-coded string gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui at VA 0x141CD9908 is a specific resource path. It is not the GuiPrefix key and must not be cited as the ActiveIndex/GuiPrefix parser reference.

## 5. Parameter effects and unresolved meanings

| Parameter | Confirmed Client effect | Still unknown |
|---|---|---|
| ActiveIndex "3" | Selects top-level PPVer2 record "3" | Whether a runtime update can override this static file value |
| GuiPrefix | Selects the Atelier GUI asset family used by Lottery UI resource construction | Installed-package/provider resolution and case-normalization behavior |
| PGNum 87 | Filters StepReward rows by fdPGNum; selects 11 thresholds and reward-group IDs listed above | Server progress schema, raw2184 selector mapping, claim state and transaction semantics |
| HarvestType 386 | Stored at +0xD8 and passed downstream to helper 0x140757410 (callsite 0x140225883) | Enum meaning and Server-side mapping |
| PuzzleKind 37 | Stored at +0xDC and passed to downstream helpers including 0x14022FC00, 0x14022F5F0, 0x14022FAD0 and 0x14022F340 | Enum meaning and Server-side mapping |

Do not interpret PuzzleKind 37 as TypeID 37/47, PartyType 148/149, or an opcode. Do not interpret HarvestType 386 as PGNum or an item number. The file contains no event schedule dates, start/end timestamps, fee, random chance, activation window or per-user claim condition; none should be invented from this resource.

## 6. Implementation and verification boundary

- This is static Client configuration and native control-flow evidence only.
- Do not hardcode PGNum 87 into raw2184 command0 or command1. The observed Mission page uses a separate PGNum 82 configuration; raw2184 arg0=0 does not encode either value.
- Do not generate reward ACKs or DB rows from fdRewardGroupID alone.
- No Server handler, opcode map, ACK serializer, SQL schema/procedure, LOGIN_OK gate, shared profile registration or runtime config was changed.
- No Windows build, live Client test, packet capture or live DB test was performed.

Related evidence: R188607_Type47_Mission_vs_PPVer2_PointGathering_Config_Lineage.md, R188607_PointGathering_Configurable_Parameters.md, R188607_PointGathering_Raw2184_Client_Protocol_Deep_Dive.md and R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md.

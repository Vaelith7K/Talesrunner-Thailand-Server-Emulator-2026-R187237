# R188607 Lobby Channel Dialog — Configurable Parameters and Catalogue Provenance

- Date: 2026-12-23
- Target Client: **R188607**
- Client executable: `trgame_unpacked(1).exe`
- Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Client resource repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Scope: data values read by the Lobby Event Channel dialog and the Event Channel catalogue row for 2025 Atelier.
- Evidence: exact Research resource blobs plus static Client disassembly. No runtime resource override, live GUI click, packet or DB behavior is asserted.

## 1. Source inventory

| Resource | Exact Research path | Revision | Blob SHA | Size |
|---|---|---|---|---:|
| Lobby Channel dialog initialization | `script/content/lobbychanneldlg_init.data` | `9be91d63932e102f3f6e887f44d81dd665279d94` | `c4468e7333557ed5f56ec0f571aa36c2a8710f5b` | 52 bytes |
| Event Channel catalogue | `script/eventchannellistinfo.txt` | `9be91d63932e102f3f6e887f44d81dd665279d94` | `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6` | 1,051 bytes |

The Client executable uses path capitalization `script/Content/LobbyChannelDlg_init.data` and `script/EventChannelListInfo.txt`; the Research snapshot stores the paths in lowercase. The Client was inspected as a Windows executable, where path lookup may be case-insensitive. No case-sensitive deployment behavior is inferred.

## 2. Lobby Channel dialog initialization parameter

Exact resource content:

```json
{
  "NpcMatchMode": "0"
}
```

| Field | Raw value | Stored type | Unit | Evidence-backed use | Unknown / not inferred |
|---|---|---|---|---|---|
| `NpcMatchMode` | `"0"` | JSON string | N/A | The Client reads this key while constructing its Lobby Channel dialog-related object and copies the resulting string into that object's field at offset `+0x28`. | Whether zero hides, disables, filters, defaults, or otherwise changes any NPC-match control or entry. |

### Client read path

- The exact path `script/Content/LobbyChannelDlg_init.data` is referenced at Client VA `0x14124AB56` in the resource lookup routine `0x14124AAD0`.
- The key string `NpcMatchMode` is referenced at `0x14123FD19` from VA `0x141EFA480`.
- The Lobby initialization callsite `0x14123FD13–0x14123FD31` passes the key and output buffer to `0x14124AAD0`.
- After the lookup returns, the caller copies the returned string to the object field at `[rsi+0x28]` (`0x14123FD3D–0x14123FD57`).

This proves the value is consumed and stored by Client initialization. The object’s complete runtime class identity and the downstream branch that interprets this string have not been established.

### Separate NpcMatchModeChannelBtn control

The executable also contains a separate native control name, `NpcMatchModeChannelBtn` (literal at VA `0x141EFA300`). During the same Lobby initializer, code at `0x14123CECC–0x14123CEEF` copies this name and resolves the child through helper `0x1416D6D40`, retaining the returned pointer at `CTRLobbyUI+0xEF8`.

The `CTRLobbyUI::onButtonClick` dispatch method has a separate control-ID comparison for the pointer stored at `+0xEF8` at `0x1412429FB–0x141242A12`; a match calls `0x141245C70`, then performs additional local state/visibility updates. This is a distinct control branch from the `EventChannelBtn` comparison and its mode-2 `LobbyChannelDlgEvent.gui` activation. The evidence proves a separate named control and separate local callback path, but does not assign the user-facing meaning or a server-protocol effect to it.

The executable also contains the distinct literal `DirectOpenNpcMatch` at VA `0x141EFA490`; it is **not** a key in this Research JSON file. Static code copies/compares that literal in a separate path, but its relationship to `NpcMatchMode`, `NpcMatchModeChannelBtn`, and the Channel dialog has not been proved. Do not treat it as an alias or infer a second JSON setting.

## 3. Event Channel catalogue row — 2025 Atelier

The catalogue comment identifies the columns as control identifier, display order, and `EVENT_CHANNEL_TYPE`. Exact target row:

```text
2025Atelier,45,47
```

| Field | Exact value | Type / unit | Confirmed interpretation | Boundary |
|---|---:|---|---|---|
| Control identifier | `2025Atelier` | String | Catalogue identifier for the Atelier entry | Not proof of a root GUI click callback |
| Display order | `45` | Integer / ordinal | Position/order value stored for the catalogue row | No independent UI sort behavior is inferred beyond the column comment |
| Event Channel type | `47` | Integer / enum-like selector value | Type value associated with the 2025 Atelier catalogue entry; downstream Type47 factory and `CTRWinterChannel2025Dlg` activation are independently traced | Not a raw opcode, PartyType, TeamIndex, or reward ID |

The row is configuration/catalogue data, not a schedule. It does not supply an enabled flag, event start/end time, timezone, reward, PartyType, or DB key.

## 4. Catalogue loader evidence and limits

- The Client embeds the path `script/EventChannelListInfo.txt` at VA `0x141ECE950`.
- Lobby initialization calls loader/parser construction routine `0x141058AB0` at `0x14123BB47` and stores the returned object in global `0x142B40AD0`.
- Later Client code reads that global object's nested parser at `+0x30` and invokes virtual methods at slots `+0x168` and `+0xD8` (observed callsites `0x141622198` and `0x141636AD7`).

This establishes a Client-side catalogue load and subsequent use of the loaded parser object. The semantic names of those virtual methods, the exact bridge from the catalogue rows into the visible `LobbyChannelDlgEvent.gui` controls, and the click handler for a particular catalogue entry remain open.

## 5. UI, protocol, database and gameplay impact

- **UI:** `NpcMatchMode` is read during Lobby Channel dialog-related initialization and retained as a string property. The catalogue contains the 2025 Atelier identifier/order/type row. The exact display/filter meaning of `NpcMatchMode="0"` is not yet proven.
- **Protocol:** this report identifies no request or ACK generated by either resource read. The catalogue's type value 47 must not be used as an opcode or packet field without a separate Client serializer trace.
- **Database:** neither resource provides a DB table, stored procedure, user key, persistence rule, or server-side setting.
- **Gameplay:** no gameplay state or reward behavior is defined by these fields.
- **Time:** no date/time value exists in these two records; timezone and boundary semantics are not applicable.

## 6. Safe handling

1. Preserve `NpcMatchMode="0"` until its consuming condition and runtime effect are proven.
2. Preserve `2025Atelier,45,47` as a catalogue row; do not derive PartyType 148/149 from the catalogue type.
3. Keep this row distinct from `eventchannelgameroomui.data` TeamIndex1=148 and the Type47 activation gate's accepted PartyType values 148/149.
4. Do not connect the row to `GoToPark_169`, raw opcode 47, or the older EventChannelRenewal 2023 family.

## 7. Remaining questions

- Which Client branch consumes the stored `NpcMatchMode` string?
- Does the Event Channel selector render its catalogue entries from `EventChannelListInfo.txt` directly or through another view-model/data adapter?
- Which selector-row callback receives the selected Event Channel type and hands it to the native Event Channel manager?
- Does the selected Type47 row reach `CTRNetPlayManager::openEventChannel` directly, indirectly, or through a different path?



## 8. Lobby Channel child custom-control TypeID map

**Client code sources:**
- Custom-control descriptor loader: `0x1410620D0` (called from the EventChannelBtn branch at `0x141243039`).
- Descriptor factory: `0x141059330`.
- Translation byte table: VA `0x14105950C`.
- Relative jump table: VA `0x1410594F8`.
- Target Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

The loader iterates child-context descriptor records with a 0x28-byte stride. The first DWORD is read as TypeID and passed into `0x141059330`; the name/control descriptor data beginning at +0x08 is resolved in the dialog's GUI tree. After TypeID construction, the loader stores the descriptor TypeID/control association in the child object's map.

| Descriptor TypeID | Translation selector | Concrete constructor branch | Result confirmed in Client | Unit / ownership | Evidence limit |
|---:|---:|---|---|---|---|
| 3 | 0 | `0x1410593DF` | `0x141059F60` | Integer TypeID; Client-defined | Concrete class meaning not yet mapped |
| 4 | 1 | `0x1410593F4` | `0x14105A3C0` | Integer TypeID; Client-defined | Concrete class meaning not yet mapped |
| 5 | 2 | `0x141059409` | `0x14105A7C0` | Integer TypeID; Client-defined | Concrete class meaning not yet mapped |
| 6 | 1 | `0x1410593F4` | `0x14105A3C0` | Integer TypeID; Client-defined | Shares the TypeID 4 constructor route |
| 7 | 1 | `0x1410593F4` | `0x14105A3C0` | Integer TypeID; Client-defined | Shares the TypeID 4 constructor route |
| 47 | 3 | `0x14105941E` | `0x14105ACA0` → `0x14016BB50` | Integer TypeID; Client-defined | Creates `CTRWinterChannel2025Dlg`; does not by itself prove this descriptor exists in the missing child GUI resource |

TypeIDs 8–46 map to selector 4, which targets the factory default/failure branch at `0x1410594DC`; they do not reach one of the four concrete constructor branches in this build.

For TypeID47 specifically:
- concrete object RTTI: `CTRWinterChannel2025Dlg`;
- direct base at offset zero: `CTREventChannelDlg`;
- primary vtable: `0x141CDA0D0`;
- vtable slot +0x08: `0x14016CCC0`, which delegates to the common PartyType-aware callback `0x140D3F510`;
- GUI path stored at object +0x1C8: `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`;
- strict PartyType bounds at object +0x1EC/+0x1EE: lower 147, upper 150; accepted values are 148 and 149.

An additional Type47 class vtable method at slot +0x90 points to `0x14016E8F0`. This method retrieves the current `CTRLobbyUI+0x2C80` child context and calls `0x141059540` with TypeID 47. The TypeID47 dispatcher branch at `0x141059CD0` checks the active UI manager and TypeID47 registry entry, performs control/GUI lookup and updates Lobby state field `+0xF40` to 9; it also stores the TypeID and resolved object back in its custom context. This establishes a Type47-specific transition path back into the currently loaded Lobby Channel dialog context. The exact UI action represented by this method and the caller that invokes vtable slot +0x90 are not yet proven; do not label it a verified row-click callback.

A separate generic event path in `0x140D483F0–0x140D48530` also obtains `CTRLobbyUI+0x2C80` custom context and dispatches a runtime DWORD from object +0x124 to `0x141059540`. Its source object/control identity is still unresolved. Do not assign this callsite to a particular selector row without a direct event binding trace.

### Parameter ownership and risk

| Value | Owner / changeability | Affected system | Safe handling |
|---|---|---|---|
| Descriptor TypeID | Client resource descriptor interpreted by fixed Client code | Dialog custom-control instantiation and event routing | Preserve the resource's exact integer; don't substitute catalogue order or raw opcode |
| TypeID47 | Client-side factory dispatch | Constructs Atelier dialog class and exposes PartyType-gated callback | Treat as Client control type; keep distinct from PartyType 148/149 and raw opcode 47 |
| Supported map selectors 0–3 | Embedded Client factory table | Determines constructor class | Do not add Server settings or assume DB editability |
| TypeIDs mapping to selector 4 | Embedded Client factory table/default path | No concrete constructor branch in this build | Do not invent fallback class behavior |

**Missing source boundary:** Research revision `9be91d63932e102f3f6e887f44d81dd665279d94` does not contain `gui/lobby/LobbyChannelDlgEvent.gui`. Therefore the actual child descriptor rows, including whether it declares TypeID47, and their control names cannot yet be verified from the checked-in resource tree. Catalogue row `2025Atelier,45,47` independently establishes the catalogue type but is not a replacement for that missing GUI descriptor.

Cross-reference: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` and `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`.


## 9. TypeID47 pre-factory predicate — useCompetitionEvent in CNetClientManager settings map

This section records a Client-side setting lookup that can prevent a TypeID47 custom-control descriptor from reaching the factory, even when the Lobby Channel GUI root is non-null. It is separate from the Type47 dialog's later PartyType 148/149 activation predicate.

### 9.1 Descriptor loader order and record-level filters

Client function 0x1410620D0 processes the child context's custom descriptor vector:

1. Child GUI root at context +0x10 must be non-null.
2. The custom registry/context pointer at child +0x18 must be non-null.
3. Descriptor vector begin/end are read from registry +0x40/+0x48, with record stride 0x28 bytes.
4. Each record's control-name descriptor begins at record +0x08 and is resolved against the GUI root by 0x1416D6E10. A null control result skips only that record and advances to the next descriptor (0x1410621CD → 0x1410623B1).
5. The loader checks child-context +0x28 against 4; if already >=4, it skips factory handling for that record.
6. The first DWORD in the descriptor is passed in EDX to predicate 0x141058C50 at callsite 0x1410621E3. If AL is false, the loader skips that record (0x1410621E8–0x1410621EA).
7. Only after a true predicate does the loader continue layout setup and call factory 0x141059330 at 0x1410622D1.
8. The loader then inserts the TypeID/control association through 0x141063960 at 0x14106235F.

A non-null root is necessary, but not sufficient for TypeID47 construction. These are distinct record-level filters, not necessarily total dialog-load failures.

### 9.2 Exact TypeID47 key lookup and value conversion

The Client function 0x141058C50 is a pre-factory boolean predicate. It rejects TypeID zero and TypeIDs >=0x30. TypeID47 (0x2F) takes a distinct branch:

- The descriptor loader calls it at 0x1410621E3 with the descriptor's first DWORD (TypeID) in EDX.
- The TypeID47 branch begins at 0x141059022 and constructs the exact key string useCompetitionEvent from Client read-only data at VA 0x141CD8B38.
- Accessor 0x14003B050 returns the function-local static object at global storage VA 0x142A9C6E0. This is not a TLS object and not a per-thread settings map.
- The static object is CNetClientManager. Its primary vtable pointer is 0x141D78038. The preceding CompleteObjectLocator at 0x1425D3D60 points to TypeDescriptor VA 0x14293CE20, whose exact RTTI name is .?AVCNetClientManager@@.
- Accessor 0x14003B050 uses GS:0x58 and the current thread's +0x2C epoch slot only as MSVC thread-safe function-local-static initialization bookkeeping. Guard storage is at 0x142A9C6D0; acquire/release helpers are 0x141BCDFD8 and 0x141BCDF6C. The TLS slot does not contain the object or the settings map.
- On first initialization, the accessor zeroes static storage 0x142A9C6E0 for 0xADA0 bytes, calls CNetClientManager constructor 0x1406C4AC0, registers its static destructor, completes the initialization guard, and returns that same static address.
- The constructor establishes the manager's ordered settings tree/map at member +0x93C8. The constructor path around 0x1406C6E58–0x1406C6E79 passes this member through tree setup/allocator helpers. The key lookup in predicate 0x141058C50 searches this manager member; it is not thread-local.
- The associated value is a string pointer placed in RCX and passed to imported C-runtime atoi at 0x1410591A5 through IAT slot VA 0x141C67320.
- PE import-table resolution identifies IAT slot 0x141C67320 as symbol atoi from api-ms-win-crt-convert-l1-1-0.dll (FirstThunk RVA 0x1C672D0; symbol index 10).
- atoi returns the parsed integer in EAX; the Client copies it to EBX. At 0x141059287 it requires EBX == 0x22 and sets the returned boolean. AL is returned at 0x1410592DA.

The exact TypeID47 condition is therefore **atoi(value_string) == 34 decimal (0x22)**. This is not a raw string comparison to "TRUE" and not a comparison of the raw string to "0x22". It proves the conversion function and accepted integer, but not the exact string value currently present, the code/resource/packet that populates the CNetClientManager map, or the business meaning of 34.

### 9.3 Rejection consequence

When 0x141058C50 returns AL=0 for a TypeID47 descriptor, 0x1410620D0 branches to its record-skip path without calling 0x141059330 for that record. Other descriptors can continue through the loop. Therefore, even with a successfully loaded LobbyChannelDlgEvent.gui root, a failed TypeID47 preflight can leave the dialog without a CTRWinterChannel2025Dlg object from that descriptor. The Type47 activation function 0x14016CCC0 is then not entered through that object, so its raw2169 Group23 / raw2170 command4 bootstrap is not emitted by this descriptor route.

### 9.4 Independent factory checks

A true predicate is not a guarantee of object creation. Factory 0x141059330 has further checks:

- TypeID is nonzero and less than 0x30.
- Registry count at +0x08 is below 4.
- Registry pointer at +0x68 is non-null.
- An already-populated registration for the same TypeID can take an early-return path rather than creating another object.
- The TypeID translation table at 0x14105950C and relative jump table at 0x1410594F8 route TypeID47 to selector 3 and constructor branch 0x14105941E → 0x14105ACA0.
- The Type47 concrete constructor chain is 0x14105ACA0 → 0x14016BB50, creating/reusing CTRWinterChannel2025Dlg.

The loader's child-context +0x28 capacity comparison and the factory registry's own +0x08 count check are separate gates.

### 9.5 Parameter inventory and provenance

| Parameter / datum | Raw evidence | Owner / mutability | Impact | Unknowns / safe handling |
|---|---|---|---|---|
| Setting key | useCompetitionEvent | Looked up in CNetClientManager static singleton 0x142A9C6E0, member tree +0x93C8 | Selects the TypeID47-specific predicate branch | Code/resource/packet that populates the map is not identified |
| Key-associated value | String entry in the manager map; exact raw content not available | Runtime Client settings data; exact population owner/mutability unknown | Passed to imported atoi; predicate accepts only when atoi(value_string) returns 34 | Exact raw string, population source and business meaning remain unknown |
| Predicate comparison | atoi(value_string) == 0x22 (34 decimal), at 0x141059287 | Embedded Client executable logic plus imported CRT conversion | Determines whether TypeID47 passes this pre-factory predicate | Meaning of setting/value 34 is unknown; do not write a guessed value into a config source |
| Predicate output | AL at 0x1410592DA | Client-side boolean | False skips the TypeID47 descriptor before factory | Does not bypass capacity, registry, constructor or later PartyType gates |
| Descriptor capacity | child context +0x28 compared with 4 at 0x1410621D6 | Client child-context state | Can skip descriptor factory path when already >=4 | Exact external label/meaning is unassigned |
| Factory registry constraints | registry +0x08 <4; registry +0x68 non-null at 0x141059358–0x14105936A | Client registry state | Can suppress object creation after predicate success | Runtime occupancy and initialization state are not available |

### 9.6 Other readers confirm this is a shared Client settings map

Two independent static consumers corroborate the storage owner and show that the +0x93C8 member is a general named setting table, not a TypeID47-only or per-thread container:

- Function 0x140160F43 calls the same accessor 0x14003B050, searches CNetClientManager+0x93C8 for the same literal key useCompetitionEvent (VA 0x141CD8B38), and invokes the same imported atoi slot 0x141C67320 at 0x1401610D5. This is a second reader of the same key; its broader business effect is not assigned here.
- Function 0x1400C35A0 calls the same accessor and searches the same +0x93C8 tree for the separate key ATTENDANCE_TEST_MODE (literal VA 0x141CCCF80), then calls the same atoi import at 0x1400C3775 and writes the parsed result to a Stock Exchange-related object field +0x290. This is an independent example of a string-valued setting in the same manager table.

These readers support the interpretation of +0x93C8 as a shared Client settings map. They do not establish which subsystem populates useCompetitionEvent or what value is present in the user's installed Client.

### 9.7 Source provenance and remaining unknowns

- Client binary SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4.
- Singleton storage: 0x142A9C6E0; guard storage 0x142A9C6D0; accessor 0x14003B050.
- RTTI: vtable 0x141D78038; CompleteObjectLocator 0x1425D3D60; TypeDescriptor 0x14293CE20; exact type .?AVCNetClientManager@@.
- TLS guard detail: GS:0x58, per-thread epoch slot +0x2C, global epoch 0x1428E1D20, dynamic TLS index storage 0x142987030. These are static-local initialization bookkeeping, not settings storage.
- Settings tree: CNetClientManager member +0x93C8; constructor 0x1406C4AC0; map/tree helper path 0x1406C6E58–0x1406C6E79.
- Predicate: 0x141058C50; TypeID47 branch 0x141059022–0x1410592DA; key literal 0x141CD8B38; validator callsite 0x1410621E3.
- Imported conversion: IAT slot VA 0x141C67320 resolves to atoi from api-ms-win-crt-convert-l1-1-0.dll; FirstThunk RVA 0x1C672D0; symbol index 10.
- Other readers: same useCompetitionEvent read 0x140160F43–0x1401610D5; ATTENDANCE_TEST_MODE read 0x1400C35A0–0x1400C3775.
- GitHub code searches for useCompetitionEvent returned zero hits in the checked Research repository, active Emulator repository, and legacy TRTH_SERVER_2021 repository. This bounded source-index result does not prove that the installed Client or an untracked/external package has no setting provider.
- No runtime value, configuration file path, Server-side counterpart, SQL field, DB source, unit, schedule or timezone has been identified.

### 9.8 Runtime capture required before config or Server changes

For one installed R188607 Client process, capture:

1. At 0x1410621E3, confirm EDX=0x2F and record whether 0x141058C50 returns AL=0 or 1.
2. Inside 0x141058C50, capture the CNetClientManager pointer returned by 0x14003B050 (expected static address 0x142A9C6E0), the useCompetitionEvent entry in member tree +0x93C8, the exact value string passed in RCX to atoi at 0x1410591A5, its EAX/EBX result, and final comparison with 0x22 (34 decimal).
3. If AL=0, record that the TypeID47 descriptor is skipped before factory; capture other descriptor records separately.
4. If AL=1, continue to 0x141059330 and record registry +0x08 count, +0x68 pointer, duplicate TypeID lookup and constructor branch/return.
5. Only after a Type47 object is confirmed should the later PartyType 148/149 gate and activation requests be treated as the next gate.

Do not set useCompetitionEvent to TRUE or write 0x22 as a presumed raw value; do not invent a config entry or modify Server ACK/PartyType behavior based solely on this static predicate. The next task is to locate the code/resource/packet source that populates the manager's settings map and observe the validator result, not guess a resource edit.


## 10. Client ServerSetting ACKs populate the exact map used by the TypeID47 preflight

This closes the previously unknown static transport path that populates CNetClientManager+0x93C8. It does not establish the current deployed DB row/value.

### 10.1 R188607 opcode identity

| Packet | R188607 raw wire | Server logical ID |
|---|---:|---:|
| eServer_GET_SERVERSETTING_INFO_ACK | 193 | 1200 |
| eServer_GET_SERVERSETTING_INFO_CHANGED_ACK | 1201 | 2021 |

Sources: R188607OpcodeTable.cs blob 72baf3793eeb60ab2081f0cf73f8970483d88a76; tools/trgame_client_opcodes_R188607.tsv blob 32dad2c7b2b50c2722244571ded5dd295989d280; Opcodes.cs blob 35c16f3230c5e5d26b30d286dffcc0aa50474f6b. Do not confuse raw wire values with legacy logical IDs.

### 10.2 Client raw193 parser is the map producer

Client receive dispatch 0x1406C7380 routes raw193 to 0x1406CBC90. That handler:
1. Resets CNetClientManager+0x93C0 through 0x140180FA0.
2. Reads a four-byte count through 0x1406BC2C0 (r8d=4).
3. Reads two strings per row through 0x1406BC330. The helper consumes a two-byte length (r8d=2, movzwl), validates it against 0xFF35 and then reads that many bytes.
4. Builds each key/value record through 0x1403D7E30 and inserts/updates the map through 0x140180610.
5. Sets CNetClientManager+0x93D0=1 after the loop and invokes callback interface vtable +0x2B0.

This is the same map object whose internal tree at CNetClientManager+0x93C8 is searched by TypeID47 preflight 0x141058C50. It is the proven Client-side population path for the named settings table used by useCompetitionEvent.

### 10.3 Server initial ACK builder matches Client field widths

ServerSettingHolder.cs blob 8eac19a16e38e6f8958f842eaa03ddb4886b4706 reads fdKey, fdValue and fdOnlyServerSetting from tblserversettinginfo. BuildClientSettingPacket selects OnlyServerSetting=false rows, writes logical 1200, an Int32 row count, then key/value strings with WriteBIG5Fixed_shortSize. It stores the packet in DBInit.GameServerSetting.

PacketWriter.cs blob 3d574030f8d9cd2caa92736ff3ee5127fc0e561c:
- Write(int) emits four little-endian bytes when the writer is LittleEndian=true, matching Client count parsing.
- WriteBIG5Fixed_shortSize writes a short encoded-byte length and TRAnsi.Encoding bytes, matching the Client's two-byte length-prefixed reader.

LoginTrafficManager.cs blob 807b1cb65238e99c5518e4150ed73f77210539fb sends DBInit.GameServerSetting before LoginUserInfo and before SendAlreadyJoinedAtLogin (PartyUserInfo). This proves Server enqueue order, not live Client processing or the actual map value.

### 10.4 Conditional DB-row cause before TypeID47 factory

LoadServerSettingInfo does not seed useCompetitionEvent. Its explicit EnsureDefaultSetting applies only to the separate competitionEventOn key with onlyServer:true, so that row is excluded from the Client wire list. Other runtime upserts cover RelayServerIP/Port, hash checks, EasyAntiCheat and HackingScreenShot, not useCompetitionEvent.

LoadDBInfo has a useCompetitionEvent case that reads the DB row into Server-side ServerSettings.useCompetitionEvent. This does not imply that the row is included in the Client ACK; the wire builder independently filters OnlyServerSetting.

Therefore:
- Missing useCompetitionEvent row, or fdOnlyServerSetting=true, means raw193 does not transmit the key.
- The Client raw193 parser clears the current map before adding transmitted rows. A later missing-key lookup constructs fallback string "0".
- atoi("0") is not 34, so TypeID47 preflight rejects the descriptor before factory 0x141059330, even if the selector root loaded.
- If included, the value still must parse to 34 decimal. The live value is unknown.

The supplied main DB dump is only an LFS pointer; no deployed tblserversettinginfo query was available. Do not claim the user's row is missing/server-only or set value 34 by guess. competitionEventOn is a separate server-side key and is not equivalent to useCompetitionEvent.

### 10.5 Changed-setting raw1201 parser and serialization cross-check

Client raw1201 dispatches to 0x1406CC02E. It reads a four-byte row count with 0x1406BC2C0, a four-byte operation code per row with 0x1406BAD10, key/value strings through the same two-byte-length helper 0x1406BC330, then invokes callback interface vtable +0x2B8.

Observed operation branches:
- Operation 1 calls 0x140518070 to find/create the keyed map node, obtains the mapped string at node +0x40 and assigns the received value via 0x14002B0D0.
- Operations 2 and 3 converge on the same native branch at 0x1406CC0AD–0x1406CC124 and use a separate map lookup/insert helper route. Their business labels and any semantic difference are not assigned.

ServerSettingChange.cs blob 918cfea2e29b5fd3f31d06d517d9791aef0863c7 emits count=1, operation=1, then key/value via WriteAnsiFixed_intSize. The method name is misleading: PacketWriter.cs stores the encoded byte count in a short and calls Write(short), using the same TRAnsi.Encoding bytes as WriteBIG5Fixed_shortSize. The two integer fields are Int32 as expected. The suspected raw1201 length-prefix mismatch is not present; no packet-builder change is justified.

### 10.6 Runtime discriminator

For one R188607 login/session, correlate:
1. DB row existence, fdValue and fdOnlyServerSetting.
2. Outgoing raw193 count and the exact useCompetitionEvent pair.
3. Client raw193 parser, map entry +0x93C8 and completion marker +0x93D0.
4. Descriptor EDX=0x2F at 0x1410621E3; key lookup, exact string passed to atoi at 0x1410591A5, EAX/EBX and predicate AL at 0x1410592DA.
5. If AL=1, continue to factory 0x141059330 and its registry/constructor result.

This closes the static producer-to-consumer link but the deployed DB row, outgoing packet contents, runtime map entry, visible selector click and live TypeID47 activation remain unverified. No DB value is guessed and no production packet/config change is justified.


## 10.7 Startup snapshot and admin-edit refresh boundary

The settings packet is a startup snapshot, not a live query per login:

- AgentServer Form1.Init calls ServerSettingHolder.LoadServerSettingInfo() during startup before LoginTrafficManager.Init(). The holder reads DB rows, performs configured upserts, and builds DBInit.GameServerSetting once.
- Each login sends the already-built DBInit.GameServerSetting byte array. LoginTrafficManager.LoginProcess does not query tblserversettinginfo again.
- ServerSettingManager.EditSetting() executes an UPDATE to tblserversettinginfo and refreshes only the WinForms grid. It does not call ServerSettingHolder.LoadServerSettingInfo(), replace DBInit.GameServerSetting, or send the raw1201 changed-setting packet from this edit path.
- The settings editor's EditSetting local result remains initialized to zero and is never assigned from ExecuteReader; consequently the form's result==0 branch displays Success regardless of whether the UPDATE changed a row. This does not prove the row exists or that the runtime snapshot changed.

Operational consequence: editing or inserting a useCompetitionEvent row after AgentServer startup does not update the already-loaded ServerSetting snapshot used for subsequent logins in that process. Restart AgentServer after a DB row/visibility/value change before judging the next raw193 login packet. Do not confuse an updated DB grid with a refreshed Client wire payload.

## 10.8 R188607-only per-login diagnostic added

Immediately before LoginTrafficManager sends DBInit.GameServerSetting, an R188607-only diagnostic now records:

- profile, connection ID and session;
- useCompetitionEvent state: Missing, ServerOnly, or ClientVisible;
- exact value string from the startup-loaded ServerSettingList (blank only when missing);
- fdOnlyServerSetting state;
- count of all Client-visible settings in the same loaded snapshot;
- logical opcode 1200 / expected R188607 raw wire 193 and cached packet byte length.

Log marker: TraceR188607Type47ServerSetting.

This log observes the in-memory snapshot used to build the cached raw193 packet. It is not a live DB query and does not by itself prove the encrypted frame reached the Client. The next live discriminator is to compare this line with Client raw193 parser 0x1406CBC90, map completion +0x93D0, and TypeID47 atoi predicate result. If the row was changed after boot, restart before collecting the line.


### 10.9 Source revision and regression coverage (2026-12-25)

The R188607-only diagnostic is present in the active Emulator branch's `AgentServer/AgentServer.Holders/LoginTrafficManager.cs`, blob SHA `40a604d97c117baee5d691c09f748c30207ebbc5`, as read at branch revision `2fee0cec5c4ec982d0a4c2a2c5f4d2d6f519c18d`. It is guarded by the R188607 profile check and is emitted immediately before the cached logical1200 / raw193 payload is submitted.

The static acceptance guard `tools/tests/r188607_type47_gate_source_order_acceptance.js` now also checks the producer side: startup load order, the exact DB columns read, Client-visible row filtering, packet field writers, the separation between `competitionEventOn` and `useCompetitionEvent`, the absence of an invented `useCompetitionEvent` default, and the R188607-only diagnostic fields/order. This test is a source regression guard; it is not a DB query, wire capture, Client execution or proof that the setting passes the predicate. The workflow remains manual and this guard has not been executed in this session.

## 11. 2026-12-26 — Selector GUI descriptor cross-check and catalogue row values

This section updates the source inventory in §§1–8. The earlier statement in §8 that the child descriptor was not in the checked-in tree was true for Research revision `9be91d63932e102f3f6e887f44d81dd665279d94`; latest Research `main` is `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

### 11.1 Exact source values

| Field / evidence | Exact value | Stored form / unit | Proven meaning | Not established |
|---|---|---|---|---|
| Selector descriptor path | `gui/lobby/lobbychanneldlgevent.gui` | GUI resource | LobbyChannelDlgEvent Dialog descriptor | Whether installed runtime resolves the case-different path |
| Selector descriptor Blob | `c6f99c6b7d252cec8d447a76006545c7e796928c` | Git Blob SHA | Exact Research resource content | Whether this blob is the installed Client copy |
| Root name / class | `LobbyChannelDlgEvent` / `Dialog` | Descriptor strings | GUI root identity/class in this file | Runtime creation/visibility |
| Button name | `2025Atelier` | ImageButton control name | Active selector control name, found in two serialized descriptor regions | Which duplicate record is instantiated/hit-tested |
| Record offsets | `19,194` and `33,638` | Byte offsets in 33,946-byte blob | Starts of the two active ImageButton records; name strings at 19,207 and 33,651 | Pointer/control-ID values at runtime |
| Button artwork | `1024_channelbtn06.png` | Resource path | Image asset referenced by both records | Any server/network semantic |
| Catalogue row | `2025Atelier,45,47` | CSV-like text row | Control name `2025Atelier`, order value `45`, EVENT_CHANNEL_TYPE value `47` per header | That 47 is an opcode, PartyType or direct callback argument |
| Dialog init | `{"NpcMatchMode":"0"}` | JSON string | Only configured key/value in this init file | Meaning of 0, TypeID or event availability |

### 11.2 Provenance

- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`.
- `script/eventchannellistinfo.txt` Blob SHA: `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`.
- `script/content/lobbychanneldlg_init.data` Blob SHA: `c4468e7333557ed5f56ec0f571aa36c2a8710f5b`.
- The Client path uses `LobbyChannelDlgEvent.gui`; the Research path is lowercase. No assumption is made about installed provider case matching.

### 11.3 Behavioral boundary / safeguards

The `2025Atelier` descriptor and matching catalogue row prove a static resource/control mapping to EVENT_CHANNEL_TYPE 47. New Client disassembly proves that `CTRLobbyUI::onButtonClick` has a separate dynamic `Event_` prefix route: it strips six bytes and sends the suffix to child name-map selection helper `0x1410629C0`. That helper reaches the TypeID dispatcher and selected-control state update. A second RTTI-confirmed `CTREventModeChannelUI` virtual method at slot `+0x28` also converges on the same helper. These findings close the native name-dispatch leg, but do **not** prove that the descriptor `2025Atelier` generates/registers `Event_2025Atelier`, that the virtual callback is attached to the active row, or which of the two duplicate descriptor records is hit-tested. Visible EventChannelBtn callback registration and installed-resource runtime resolution also remain open. Keep TypeID47 separate from PartyType 148/149 and raw opcode 47. The separate `GoToPark_169` Park control remains unrelated. See [Callback-Binding Frontier §44](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).

No date, schedule, timezone, probability, reward threshold or server-side switch is added by this section. `NpcMatchMode=0` remains raw data with unknown meaning. Do not change it to force visibility. Cross-reference [R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md](R188607_Lobby_Channel_Selector_Descriptor_Crosscheck.md).

### 11.4 Confirmed native regex-capture and tree-key mapping

Helper `0x14008EBB0` maps logical match-result index `n` to absolute vector slot `n+2`; matcher `0x1400D7BB0` requests logical index 0 and compares its begin/end with the whole input-line bounds. Absolute slot 2 is the full match; slots 3/4/5 are capture groups 1/2/3 for regex `(.+?),(.+?),(.+?)`.

For Research row `2025Atelier,45,47`: group1 / slot3 (`+0x48`) is string `2025Atelier`; group2 / slot4 (`+0x60`) passes `atoi` at `0x141058248` and inserts order `45` into the first native tree; group3 / slot5 (`+0x78`) passes `atoi` at `0x14105858C` and inserts `47` into the second native tree. The source header labels group3 `EVENT_CHANNEL_TYPE`.

Thus Client resource key 47 is proven to be the second tree's numeric key for this row. It is not raw opcode 47, PartyType 148/149 or TeamIndex1=148. Tree lookup consumers and the selector GUI row-click callback remain open. See the dedicated EventChannelListInfo parser trace §§3–7. No Server opcode/ACK/DB/schedule/reward change follows from this static parser result.


## 11.5 Internal selector-state store — not a schedule or random channel picker

Exact R188607 native code shows manager `0x142B104A0` with two encoded ten-record stores:
- first setter/getter: `0x140CA0C50` / `0x140CA0E90`, array at object `+0x80);
- second setter/getter: `0x140CA0D40` / `0x140CA0E20`, array at `+0x68).

Setters use PRNG `0x1419FFE40` and 10.0 to choose a storage index 0–9, save that index in an encoded triple, and write the supplied code to that record. Getters decode the last saved index and read the corresponding record; the getters do not sample a random entry. No date/time field, timezone or schedule predicate is involved.

TypeID47 dispatcher case `0x141059CD0` writes selector code `0x55` to the first store and `0x147` to the second. Lobby refresh `0x14123F480` reads the first stored code and routes `0x55` through Event Channel state 9 to TypeID resolver `0x141062F70), which maps it to TypeID47 and searches persistent catalogue tree `+0x58). This is a state-refresh path, separate from EventChannelBtn visible click / EDX=1 selected-name phase. The meaning of second value `0x147` remains unknown.


## 11.6 Native selector-row dispatch update (2026-12-27) — no new tunable parameters

The exact Client executable now proves two native routes converging on child name-map helper `0x1410629C0`:

- Primary `CTRLobbyUI::onButtonClick` checks the `Event_` prefix, strips six bytes and passes the suffix with child context `[CTRLobbyUI+0x2C80]`.
- RTTI-confirmed `CTREventModeChannelUI` vtable slot `+0x28` (`0x141062F10`) resolves a GUI object's name at `+0x60` and passes that name to the same helper.
- The helper resolves the name through child-context map `+0x20`, reads TypeID/control, calls `0x141059540`, and on success activates the control and stores the selected pair at `+0x30/+0x38`.

The parent creates the CTREventModeChannelUI object at `0x14122E845`, installs vtable `0x141ED54B0`, then calls loader `0x141061BC0` at `0x14122E8C2`. The loader references `gui\\lobby\\LobbyChannelDlgEvent.gui` at VA `0x141ED5480`.

**Remaining boundary:** the Research descriptor blob recorded in §11.2 (Blob SHA `c6f99c6b7d252cec8d447a76006545c7e796928c`) contains two serialized `2025Atelier` ImageButton records. It remains unproven which record is active and whether it generates/registers `Event_2025Atelier` or the CTREventModeChannelUI virtual callback. The installed resolver's actual package result and live click remain untested.

This update introduces no date, timezone, schedule, probability, reward, limit, fee, item cost or server-controlled switch. It is a native routing finding, not a configurable parameter. Do not change `NpcMatchMode=0` or any Server setting. Detailed callsites and static regression evidence: [Callback-Binding Frontier §44](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md). Static binary test `tools/tests/r188607_event_selector_name_dispatch_acceptance.js` passes 34 checks; it is not a live Client test.


## 11.7 Root and child GUI resource identity (2026-12-27) — no tunable parameters

Resource evidence crosswalk, with no newly discovered configurable fields:

| Resource | Research revision | Blob SHA | Confirmed records |
|---|---|---|---|
| `gui/lobby/lobby.gui` | `b3d8e191e06aadc5932c1b74cd3066180571bceb` | `e953f3c82345410055149b2c73b13e2387805e8d` | `ImageButton / EventChannelBtn` at name offsets 2,363 and 51,103 |
| `gui/lobby/lobbychanneldlgevent.gui` | same | `c6f99c6b7d252cec8d447a76006545c7e796928c` | `ImageButton / 2025Atelier` at name offsets 19,207 and 33,651 |

The root resource has a third occurrence of the literal `EventChannelBtn` at offset 61,477 inside `1024_EventChannelBtn02.png`; it is not a third control record. Both child records use `1024_channelbtn06.png`.

No schedule, date, timezone, threshold, probability, fee, item cost, reward group or server-controlled switch was discovered or changed. Duplicate descriptor selection, installed-resource identity, native pointer-to-record correlation and event registration remain unresolved. See [Callback-Binding Frontier §44.8](R188607_EventChannelBtn_Callback_Binding_Research_Frontier.md).


## 11.8 EventChannelListInfo mapping row — 2025Atelier / Type 47

**Source provenance:** Research repository `Vaelith7K/TalesRunner-R188607-Server-Research`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`; file `script/eventchannellistinfo.txt`; Blob SHA `dc0c791fc8dc394cb2e49cf7dbb3dd3521e8e3c6`.

The file header comment decodes from CP949 as `Control name, order, EVENT_CHANNEL_TYPE`. The final row is:

| Field | Raw value | Format / unit | Confirmed meaning |
|---|---:|---|---|
| Control name | `2025Atelier` | String | GUI control name |
| Order | `45` | Integer, ordinal | Position/order field from the file header; no separate 0/1-based convention asserted |
| EVENT_CHANNEL_TYPE | `47` | Integer enum/key | Event Channel Type value; Client native code dispatches TypeID 47 separately from PartyType 148/149 and raw opcode 47 |

This row is a separate mapping from the PPVer2 active index below. Do not interpret `45` as the ActiveIndex or `47` as a wire opcode.

## 11.9 EventChannel PPVer2 active record and Atelier page prefix

**Source provenance:** Research repository revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`; file `script/eventchannel/eventchannelppver2data.data`; Blob SHA `554b99e1cdf11ab114a4cb92739d4beb857b9578`.

The file declares `ActiveIndex` as the string `"3"`. Its three keyed records are:

| Record key | GuiPrefix | HarvestType | PuzzleKind | PGNum |
|---|---|---:|---:|---:|
| `1` | `gui3/2024_Nightmare/Lobby/2024_Nightmare_` | 343 | 20 | 48 |
| `2` | `gui3/2025_AnimalVillage/Lobby/2025_AnimalVillage_` | 375 | 32 | 69 |
| `3` | `gui3/2025_Atelier/Lobby/2025_Atelier_` | 386 | 37 | 87 |

For record `3`, the Client binary contains the exact Atelier prefix literal at VA `0x141CD9908`; a native code reference at `0x14016CF5A` uses that prefix in a page-loading path. Research also contains the matching page resource `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, Blob SHA `5282d6ebec169a4de6b76452642d3c81837b2216`, 16,238 bytes. The GUI resource contains strings including `ShopBtn`, `MissionBtn`, `CollectionBtn`, `SeasonPassBtn` and `ExchangeBtn`; their action bindings are not established here.

**Proof boundary:** the file values, ActiveIndex declaration, record-3 Atelier identity and native prefix literal are confirmed. The exact Client parser consumption of the top-level ActiveIndex and the installed-package resolver result are not yet proven. Record-3 `PGNum=87` is recorded separately from the PointGathering PGNum 87 entry in `R188607_PointGathering_Configurable_Parameters.md`; identical numeric values do not by themselves prove identical data lineage. Do not merge those configuration rows without the parser/data-source crosswalk.


## 11.10 PPVer2 ActiveIndex and dynamic Atelier Lottery resource path — 2026-12-27

The native PPVer2 parser is now proven: CTREventChannel_PPVer2MainDlg loads EventChannelPPVer2Data.data, reads ActiveIndex as string "3", uses it to select record "3", and stores GuiPrefix/HarvestType/PuzzleKind/PGNum at +0xB8/+0xD8/+0xDC/+0xE0. The selected record is the Atelier entry (HarvestType386, PuzzleKind37, PGNum87).

PGNum87 is consumed as an fdPGNum filter in EssenPointGathering_StepReward.txt, selecting 11 rows with point thresholds 50–600 and reward-group IDs 12345–12355. The dynamic GuiPrefix is consumed by the LotteryBtn branch to construct ItemLotteryLvBtnDlg.gui and ItemLotteryBase.gui paths. Full provenance, native callsites, exact rows and cautions are in [R188607_EventChannelPPVer2_Configurable_Parameters.md](R188607_EventChannelPPVer2_Configurable_Parameters.md) and [PointGathering configurable parameters §17](R188607_PointGathering_Configurable_Parameters.md).

This closes PPVer2 ActiveIndex/GuiPrefix/PGNum resource selection. It does not close EventChannelBtn listener registration, the selector row click -> TypeID47 callback, installed package resolution, or raw2184 server-side progress/claim mapping.

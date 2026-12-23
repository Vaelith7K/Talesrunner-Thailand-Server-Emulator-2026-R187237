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

Cross-reference: `reports/R188607/R188607_EventChannelBtn_Native_NameDispatch_Trace.md` and `reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md`.

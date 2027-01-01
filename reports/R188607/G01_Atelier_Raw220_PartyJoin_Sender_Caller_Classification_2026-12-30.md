# G01 — R188607 raw220 Competition PartyJoin sender and caller classification (2026-12-30)

## Scope and binary identity

- Client: R188607 `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- This is a static callsite trace. It identifies the top-level Client raw220 serializer and several callers, but does not automatically attribute every generic Event Party join caller to 2025 Atelier.
- Preserve the distinction between raw207 QuickJoin and raw220 Competition Event PartyJoin.

## 1. Exact raw220 outer request serializer

Function `0x14070D860` is a concrete top-level raw220 sender.

Key instructions:

| VA | Instruction/effect |
|---|---|
| `0x14070D860` | helper entry |
| `0x14070D86F` | starts frame setup |
| `0x14070D872` | `movzx edi, dx` — preserves the argument as a 16-bit value |
| `0x14070D892` | `mov edx, 0xDC` — outer raw opcode 220 |
| `0x14070D897` | initializes packet with opcode 0xDC |
| `0x14070D8C0` | `mov word ptr [frame+8], di` — serializes the 16-bit body |
| `0x14070D8D2`–`0x14070D8DA` | calls send function `0x1406E8F90` |

**Proven request shape:** outer raw opcode 220 (LE16) followed by exactly one 16-bit value (LE16), plus the frame's normal sequence handling. The helper allocates 2 bytes for the body and serializes no second semantic field in this path.

This is the top-level wire builder. It must not be confused with the other helper `0x1405CE050`, which maps a kind to an internal code and whose callers use unrelated outer opcodes.

## 2. Raw220 caller inventory and confidence

The hash-verified binary has the following direct branches into `0x14070D860`:

| Caller VA | Value placed in DX | Static context | Attribution |
|---|---:|---|---|
| `0x140171286` (caller function `0x140171260`) | 0 | one-time flag at `this+0x1E0`; sets flag before sending | generic event/GUI action; owner not identified |
| `0x1401DD1DC` (caller function `0x1401DD1A0`) | WORD `[record+0x0C] + 1` | reads a row from `0x1401E9D00()+0x18`; sends only when row pointer exists | generic selection/list flow; resource/class owner not yet linked to Atelier |
| `0x1401F342D` (caller function `0x1401F28E0`) | WORD `[record+0x0C] + 1` | checks ClientManager PartyType at `+0x9788` against a record range before sending | identified as `EventChannelRenewalUI`, **legacy scenario, not Atelier proof** |
| `0x140D49192` (caller function `0x140D49170`) | 0 | one-time flag at `this+0x1E0`; sets flag before sending | function-table member in channel/room code region; UI owner unproven |
| `0x14106C187` (caller function in `0x14106B560` family) | WORD `[r14+0x18]` | switch/GUI action dispatch; raw220 occurs on one branch | action owner/Atelier link unproven |
| `0x1412E17CC` (caller function `0x1412E15E0`) | WORD `[object+0x28]` | matches exact control name `JoinBtn`, reads current PartyType at ClientManager+0x9788, calls gate `0x140D437A0`; one branch sends raw220 | generic event-party JoinBtn handler; not proven to be the Atelier `JoinTeam` control |

This list is bounded to direct references in the inspected disassembly. It is not a statement that these are the only runtime routes in every module/configuration.

## 3. The legacy EventChannelRenewalUI caller is not the 2025 Atelier route

Function `0x1401F28E0` is associated with the class/resource identifier `EventChannelRenewalUI`; its resource path references `script/EventChannelRenewal/Scenario/EventChannelScenario.data` and `script/EventChannelRenewal/Main/EventChannelRenewalUI.data`.

Research repo `main` values:

- `script/eventchannelrenewal/main/eventchannelrenewalui.data`, blob `edcf16351dee66a11a8b6f979d742a8abeb194ee`: `SelectIndex=3`, entry 3 points to `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_Main.gui`.
- `script/eventchannelrenewal/scenario/eventchannelscenario.data`, blob `e96fc24ef5be94f4fed40de54bfb3cbb6102cf9b`: `SelectIndex=3`, entry 3 points to `gui2/2023_DimensionTryOut/Lobby/2023_DimensionTryOut_TeamJoinStart.gui`.

Thus this particular PartyType-range-check plus `record.PartyType+1` raw220 caller belongs to the legacy EventChannelRenewal selection path whose checked-in active resource is 2023 Dimension TryOut. Do **not** label it as the 2025 Atelier sender.

This proves the generic EventChannelRenewal behavior and its active static resource selection in this Research snapshot; it does not prove that no other generic/raw220 caller can serve Atelier.

## 4. The JoinBtn handler: concrete but not yet linked to Atelier

Function `0x1412E15E0`:

- Reads a text/control name of length 7 and compares bytes to `JoinBtn` (`Join` + `Bt` + `n`).
- Reads ClientManager PartyType at `+0x9788`.
- Calls `0x140D437A0` with the current PartyType.
- If the gate returns false, the branch at `0x1412E17C0` reads `WORD [object+0x28]` and calls raw220 sender `0x14070D860`.
- Another branch references message key `FAILED_EVENT_PARTY_ALEADY_JOINED` (literal spelling in the binary has `ALEADY`). It then resolves and displays a localized text/UI path. Do not claim the message is necessarily displayed on every gate-false path.

The handler function is referenced from a function table near VA `0x141F068E0`; associated nearby methods include `0x1412E21B0`, `0x1412E2310`, `0x1412E2370`, `0x1412E17F0`. Their owning event GUI/class has not yet been named from the currently inspected descriptors.

Resource comparison:

| Resource | Control name discovered |
|---|---|
| `gui3/2025_atelier/lobby/2025_atelier_teamjoinbase.gui` | `JoinTeam` |
| `gui3/2025_atelier/lobby/2025_atelier_teamjoinstart.gui` | `PrevBtn`, `NextBtn`; no `JoinBtn` in printable control-name extraction |
| `gui3/2025_animalvillage/lobby/2025_animalvillage_teamjoinstart_join.gui` | `JoinOkBtn` |
| `gui3/2025_springchannel/lobby/2025_springchannel_teamjoinstart_join.gui` | `TestOkBtn`, `JoinOkBtn` |

Consequently, the generic `JoinBtn` handler is not currently mapped to the Atelier `JoinTeam` descriptor. A class-level vtable pointer or similar naming is not enough to override the mismatch.

## 5. Other direct callers

- `0x140171260` sends WORD 0 at most once per object flag. Its method appears beside a compact callback/table block and must not be assigned a feature label without object-construction or caller provenance.
- `0x140D49170` has the same one-time-flag pattern, sends WORD 0 and appears as an entry in a function table at VA `0x141E89308`. That data table by itself does not establish the owning feature.
- `0x14106B560` action dispatcher family sends the WORD at `[r14+0x18]` through raw220 on one branch. The dispatch family's inspected string references include `QuestBtn`, `OptionalMission_Btn`, `FailedText`, and `JoinBtnDisable`, so it is not enough to call it Atelier TeamJoin.
- `0x1401DD1A0` and `0x1401F28E0` each send a selected record value + 1. Only the latter's EventChannelRenewalUI resource ownership was established.

## 6. Relationship to Atelier EventType34 and the current Server

What is now established:

- R188607 has a raw220 request serializer with a single WORD body.
- The R188607 opcode table maps raw220 to `eServer_COMPETITION_EVENT_PARTY_JOIN_REQ`.
- There are generic event-party UI paths whose WORD body likely selects a PartyType/index, but only the legacy EventChannelRenewal caller is positively mapped to an older event's resources.
- The 2025 Atelier resource uses a `JoinTeam` control name and `TeamIndex1=148`; the enumerated `Join_1`…`Join_10` Map/RoomKind controls emit raw207 QuickJoin and are a different action.
- The active Server raw220 handler is a separate path. Existing source calls the generic PartyJoin procedure with active EventType34 and does not parse the WORD body. Given the Client serializer now proven to contain a WORD, the current Server's no-parse behavior is not yet a demonstrated request contract. It needs a byte-level handler change only after the Atelier caller, field meaning, expected ACK, and membership storage model are established.

## 7. Required next proof

1. Identify which 2025 Atelier object consumes the `JoinTeam` control and its callback registration.
2. Trace whether the callback reaches `0x1412E15E0` or a different action method. The control string mismatch currently argues against assuming it does.
3. Trace the construction/population of `[object+0x28]` for the JoinBtn handler and compare it to `TeamIndex1=148` only if the object is proven to be the Atelier owner.
4. Identify the expected raw220 ACK/parser and determine how the WORD value maps to the selected PartyType.
5. Run `database/diagnostics/G01_Atelier_Personal_Point_Storage_ReadOnly.sql` to determine whether the live PersonalPoint/PartyInfo/reset tables support the resource-derived PartyType148.
6. Keep raw1150 capture-only until ACK and inventory-debit/point-credit transaction proof exists.

No Server C# or database rows/procedures were changed in this research increment. No build or live Client action test was run.


## 8. Runtime RX/TX map and active Server handler contract

R188607 per-client mapping files in the emulator repo:

- protocol-maps/R188607/agent_rx_broad.tsv blob 377cebfce788c79961381ac36b2fa6e686e52d35: raw wire 220 maps to internal 1706, eServer_COMPETITION_EVENT_PARTY_JOIN_REQ.
- protocol-maps/R188607/agent_tx_broad.tsv blob 3f9e19e4263d5391df4d8f5ea5f97708e01c43b2: internal 401, eServer_COMPETITION_EVENT_PARTY_JOIN_ACK, maps to wire 1661.
- Opcodes.cs defines request logical opcode 1706 and ACK logical opcode 401; the R188607 opcode TSV independently contains eServer_COMPETITION_EVENT_PARTY_JOIN_REQ at wire 220 and ACK at 1661.

Current active R188607 Server path:

- ClientConnection.cs dispatches logical 1706 to CompetitionEventHandle.Handle_PartyJoin(ClientConnection, PacketReader reader, byte last).
- Current CompetitionEventHandle.cs blob at time of this inspection: 1300756ff60f18f642381a21b027db4848e19a98.
- The handler accepts PacketReader reader but does not call any reader.Read... method before invoking usp_competitionEvent_partyJoin(userNum,eventType). This is an observable mismatch against the statically confirmed Client sender body (one WORD). Whether the WORD is intentionally ignored by all supported callers or is required to select PartyType is not yet established.
- Current CompetitionEvent_PartyJoinOK.cs blob 3b1d7fa43967d4b17dc4907844c4fa7980ff5c08 serializes logical ACK 401 as: result:int32; if result=OK then joinPartyType:int16, SubPartyType:int16, rewardCount:int32, then each reward tuple as type:int32, id:int32, count:int32, int.MaxValue:int32, 0:int32. Per the TX map, that packet is wire raw1661.
- After the ACK, the handler (on OK) sends CompetitionEvent_PartyUserInfo, CompetitionEvent_RoomKindPlayerNum, and SEASON_CHANNEL_SCHEDULE_ACK. The PartyUserInfo serializer is a separate packet (logical358 / wire from TX mapping) and is not part of raw1661's reward body.

Decision boundary: the RX/TX mapping and active Server serialization are confirmed. Do not add ReadLEInt16(), discard the WORD, assign PartyType from it, or change stored procedures until the exact Atelier control callback is linked to a concrete sender and the WORD's semantics are proven. The existing generic SP also expects EventType34 Essen/GameData configuration that the supplied live DB result does not contain; it can produce DB error / no valid party until that dependency is resolved. This report is not a live-client test.


## 9. Additional owner context for generic JoinBtn callback (2026-12-30)

Further static cross-reference of the callback vtable clarifies that the generic JoinBtn callback is not currently attributable to Atelier:

- Function 0x1412E7440 constructs a callback object whose vtable begins at VA 0x141F068E0. The first vtable entry is 0x1412E15E0 (the JoinBtn handler); subsequent entries include 0x1412E17F0, 0x1412E1100, 0x1412E13F0, 0x1412E12E0 and 0x1412E0FA0.
- The only direct constructors found for 0x1412E7440 are 0x14181A2ED (argument WORD 0x000F) and 0x14181B36E (argument WORD 0x001A).
- The first constructor call is within a GUI-loading path that references gui2\\PierootParty\\Park\\Popup_Preview_Main.gui and gui\\park\\Park_AssaultRaid\\Event_GoLobby_AssaultRaid.gui; another associated path references gui2\\WinterFestival2016\\Park\\Popup_WinterFestival.gui. These are legacy park/event popup resources, not the 2025 Atelier TeamJoinBase resource.
- The callback's exact resource ownership may be shared by a generic popup manager, so this is not proof that those three resources are its only users. It is sufficient to classify this JoinBtn caller as a generic/legacy UI path until a direct 2025 Atelier object-to-vtable binding is shown.
- The Atelier binary TeamJoinBase contains ImageButton JoinTeam at offset 1004 in the 1,664-byte descriptor, followed by visual ImageDown/Normal/Over/Disable/Focus properties. The inspected bytes do not contain an embedded callback/action name. No descriptor-level pointer to vtable 0x141F068E0 was established.

This further weakens the hypothesis that 0x1412E15E0 sends the Atelier PartyJoin. The raw220 sender/body is known globally; no direct caller in the currently inspected set is proven to belong to 2025 Atelier.


## 10. R188607 non-consuming request-body instrumentation (Server code change)

Commit: e70059f38a3273624931dd922da4494a5ffdd649

File changed: AgentServer/AgentServer.Packet/CompetitionEventHandle.cs. Inside Handle_PartyJoin, immediately after the active EventType and profile check, an R188607-only diagnostic now records:

- PacketReader.Offset at handler entry;
- PacketReader.Remaining;
- up to the first 16 request bytes as hex;
- the first WORD interpreted as little-endian when at least two bytes are available.

This reads PacketReader.Buffer directly. It does not call reader.Read..., does not advance Offset, does not change packet routing, does not set PartyType/SubPartyType, does not call a different procedure, and does not mutate DB/inventory/player state. All other ClientProfiles skip this new diagnostic block.

The log label explicitly says non-consuming and the WORD is logged as a raw hex value only; it is not named PartyType because the Atelier callback and WORD semantics remain unproven. This diagnostic is designed to capture the next Client attempt without changing the current behavior.

Validation boundary: GitHub combined status for this commit returned no status entries and GitHub Actions listed no push workflow runs. The available execution environment did not have dotnet on PATH and could not resolve github.com for a local clone. Therefore no local compile, unit test, integration test or live Client test was run. The source diff was checked statically; build remains pending.


## 11. Confirmed trigger: the Atelier TeamJoinStart Close button invokes lambda_1 and raw220 WORD 0

Dedicated address-level trace: reports/R188607/G01_Atelier_TeamJoinStart_Close_Raw220_Trigger_2026-12-30.md.

Correction to the earlier interpretation of object field +0x90: it is **not a separate callback**. The Scenario _endText method (vtable slot +0xB8, VA 0x14016B830) constructs lambda_1 (invoke VA 0x140171260; closure vtable 0x141CD9E58; captured Scenario this at closure+0x08) and moves it into callable wrapper storage at the TeamJoinStart controller+0x58 via 0x14002F470. The wrapper's erased target pointer is at controller+0x90 (wrapper+0x38).

The controller's GUI handler is 0x14030E5D0 (vtable 0x141CDA368 slot+0x28). When the actual control name is Close, at 0x14030E654–0x14030E667, it loads [controller+0x90] at 0x14030E669, invokes vtable+0x10 at 0x14030E678, and then cleans up at 0x14030E67E. That invoke slot is lambda_1. The lambda checks Scenario+0x1E0 (one-shot), sets it, zeroes EDX, and jumps to sender 0x14070D860. That sender emits outer raw220 and one WORD, so the Close control sends raw220 with WORD 0 once per Scenario instance.

PrevBtn and NextBtn instead call 0x14030CF30 to navigate pages; no direct raw220 send in those branches. This resolves the exact trigger; it does **not** resolve what WORD 0 means or whether it denotes membership/random join/reset/UI close. Do not map it to PartyType148 or faction PartyType127/128 without tracing TypeSelectDlg/TeamSelectDlg separately.

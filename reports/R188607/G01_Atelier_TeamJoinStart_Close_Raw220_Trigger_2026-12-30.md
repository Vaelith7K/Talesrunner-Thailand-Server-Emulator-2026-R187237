# G01 — Atelier TeamJoinStart Close triggers raw220 PartyJoin request WORD 0 (2026-12-30)

## Exact Client identity

- R188607 executable: trgame_unpacked(1).exe
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- This report resolves the exact trigger for the raw220 WORD-zero closure registered by the Atelier Scenario. It does not assign semantic meaning to WORD 0.

## 1. Scenario class and resource ownership

RTTI in this executable contains:
- CCTREventChannelScenarioWinter2025
- lambda_1 nested in CCTREventChannelScenarioWinter2025::_endText

The Scenario class vtable is at VA 0x141CD9E90; its slot at offset +0xB8 points to 0x14016B830, the method identified by this RTTI context as _endText.

The method's resource strings are direct Atelier references in .rdata:
- gui3/2025_Atelier/Lobby/2025_Atelier_TeamJoin_%s_%d.gui
- gui3/2025_Atelier/Lobby/2025_Atelier_TeamJoinStart.gui
- script/EventChannel/Winter2025/Atelier_Leaflet.txt
- script/EventChannel/Winter2025/Atelier_SeasonPassData.data

Research resource hashes:
- atelier_scenariodata.data: 38f0f611fa3fccecdea4be8867599bba21f9a0cb
- atelier_leaflet.txt: 3f4d61d154f53d85d0807b5a377ea65c35fe9998
- 2025_atelier_teamjoinstart.gui: 0d030cf96dcc13a2e12f1bd8652e9165ca711474

The GUI descriptor includes ImageButton controls Close, PrevBtn, and NextBtn; the corresponding Leaflet text resource contains dated sequence pages and ItemImg controls.

## 2. _endText stores a one-shot raw220 closure in the TeamJoinStart controller

At 0x14016B830, the Scenario method creates the nested controller at scenario+0x1E8, sets its vtable to 0x141CDA368, initializes its members, calls 0x14030B4C0 to load its GUI/resource data, then creates the closure object at 0x140171290.

The closure vtable is at 0x141CD9E58. Its invoke entry is 0x140171260; the closure captures the Scenario this pointer in its +0x08 field. The closure is moved into the nested controller's callable storage at controller+0x58 by helper 0x14002F470 (call at 0x14016B9AB). The type-erased callable target pointer is the qword at controller+0x90 (callable field +0x38).

The lambda at 0x140171260:
1. Reads the captured Scenario pointer.
2. Checks byte scenario+0x1E0; if already nonzero it returns.
3. Sets scenario+0x1E0=1.
4. Calls 0x14003B050.
5. Zeroes EDX and jumps to 0x14070D860.

The sender 0x14070D860 emits outer raw opcode 0x00DC (220) and writes exactly one WORD from DX. Therefore this closure sends raw220 with WORD 0, at most once for that Scenario instance.

## 3. The TeamJoinStart Close action invokes that exact closure

The nested controller vtable is at 0x141CDA368. Its UI action handler slot at +0x28 points to 0x14030E5D0.

The handler validates the GUI control name. Its Close branch is explicit:

- It recognizes a five-character control name equal to Close at 0x14030E654–0x14030E667.
- It loads the callable target from [controller+0x90] at 0x14030E669.
- If non-null, it calls the callable's vtable +0x10 at 0x14030E678. This is the invoke slot of the closure installed by _endText.
- It then calls controller cleanup 0x14030B840 at 0x14030E67E.

This joins the resource's actual Close control to the precise lambda_1 created in Atelier _endText; it is not a separate, unrelated callback. The +0x90 member is the callable's type-erased target pointer within the wrapper stored at +0x58, not a second independent callback.

The Prev/Next control branches are different: they call 0x14030CF30 (which adjusts the current page and refreshes via 0x14030D150). No raw220 send occurs in those direct branches.

## 4. Corrected interpretation

**Confirmed trigger:** activating the Close ImageButton on the Atelier TeamJoinStart/Leaflet controller invokes the _endText lambda and sends raw220 with a WORD value of 0, once per Scenario instance.

**Not established:**
- What WORD 0 means to the Server (e.g. default/random selection, no selection, reset/close notification, or another command).
- Whether this packet is intended to create membership, clear selection, or report a UI lifecycle state.
- Whether the separate TypeSelectDlg / TeamSelectDlg flow later sends PartyType127/128, and through which raw220 caller/value.
- Whether the current active EventType34 should turn this request into PartyType148 membership or use another data adapter.

The scenario resource separately declares AngelPartyType=128, DevilPartyType=127, RandomJoinReward=9091, and SelectJoinReward=9090; those values do not redefine this specific Close callback's literal WORD 0. Likewise, the CompetitionEvent ItemPoint resource maps the four Atelier point items to PartyType148; do not merge 127/128 scenario faction choice and 148 ItemPoint score into one model without evidence.

## 5. Server implication and implementation boundary

R188607 RX maps wire raw220 to logical 1706 eServer_COMPETITION_EVENT_PARTY_JOIN_REQ; TX maps logical401 PartyJoin ACK to raw1661. The active Server Handle_PartyJoin currently accepts PacketReader but does not consume this request body. A non-consuming R188607-only body logger was committed at e70059f38a3273624931dd922da4494a5ffdd649.

This newly confirmed Atelier Close trigger makes the existing request-body gap relevant to the actual Atelier UI, but does not prove what WORD0 is supposed to do. Do not immediately interpret 0 as PartyType148 or as the Angel/Devil selection. First trace the TypeSelectDlg / TeamSelectDlg control handlers and compare their raw220 argument values. Also obtain the live DB storage/reset diagnostics before selecting the membership and personal score adapter.

No production Server semantics or database rows/procedures were changed in this report. No build or live Client test was run.

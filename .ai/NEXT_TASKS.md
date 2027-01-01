# CURRENT G01 NEXT ACTION — Atelier eligibility conditions only (2027-01-02)

**User's controlling instruction:** R188607 Client and game resources are complete/correct. Read Client logic only to extract business eligibility conditions and compare those requirements to Server/DB. Do not diagnose or modify Client GUI, renderer, viewport, or resource files.

## Active objective

Explain why the emulator's 2025 Atelier page shows gray/preparing cards while the official server populates eligible cards. Find the exact condition or missing/incorrect value responsible, then implement the smallest supported R188607 Server/DB correction.

## Investigation order

1. Trace Type47 / 2025 Atelier Client business logic that consumes Party User Info, Party Info and Today Game parsed data, plus the activity/card list state.
2. Extract exact predicates and field contracts: event IDs, active date/time comparisons and timezone, PartyType/SubPartyType, account/player flags, activity/PGNum, schedule/room filters, record count, point/reward thresholds, participation/completion/claim status and per-card visibility/availability values.
3. For each predicate, record Client VA/callsite, source field offset/width, comparison operator, expected value/range and the Server logical/raw opcode.
4. Map each input back to the active R188607 handler/serializer and its DB/config row. Compare the user's captured diagnostics values with the predicate; do not assume ACK TX submission means values satisfy the Client.
5. Identify the first false/missing condition and confirm the corresponding data fix with a reversible DB test or minimal profile-isolated Server change. Add a detailed configurable-parameters report for any tunable values.

## Existing evidence to reuse

- Login sends Client-visible `useCompetitionEvent=34`.
- PartyType 148 passes the previously verified strict Type47 Client gate (148 < value < 150).
- SeasonChannelSchedule covers RoomKinds392–400 and 402; PlayerCount has matching room-kind coverage.
- Party User Info, Party Info and Today Game requests were observed. Correlate actual request/ACK payloads with the Client predicate consumers.
- Reuse the Jan 2 diagnostics/AgentServer capture and previous ACK analysis; do not ask for repeat logs until a concrete missing input is identified.

## Explicitly out of scope

- GUI Manager render flags 0x2/0x4, Dialog visibility, Z-order, viewport change, screenshot callbacks and render refresh.
- Diagnosing missing/corrupt/mis-mounted Client resources or GUI descriptors.
- Client EXE patching, repacking, or asking the user to install/run a debugger.
- Type155, Auction command4/5, SeasonPass, or other systems unless an exact Atelier eligibility predicate depends on them.

The previous report `reports/R188607/G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md` is historical/off-scope static analysis and its missing-render-bit hypothesis is unverified. Do not continue it as the active root-cause path.

**No action is required from the user.**

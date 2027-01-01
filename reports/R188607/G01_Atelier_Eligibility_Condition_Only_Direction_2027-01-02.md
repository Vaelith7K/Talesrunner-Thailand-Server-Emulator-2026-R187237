# G01 — Atelier eligibility-condition-only investigation direction (2027-01-02)

## User instruction — controlling scope

The user explicitly clarified that the R188607 Client executable and game files/resources are complete and correct. The task is to **read conditions from the Client**, not diagnose the Client or its GUI/resources.

Treat the Client and resources as the reference contract. Extract the conditions that decide whether Atelier event entries/cards are eligible, active, available, or populated, then compare those conditions with the emulator's Server responses and database values.

## Superseded line of investigation

The prior static analysis about GUI Manager render flags, Dialog visibility, viewport refresh, and local RoomInfo resource loading is outside this requested scope. It is not evidence that the supplied Client or its game files are defective. The hypothesized missing render bit is unverified and must not be treated as a root cause or used to justify Client/GUI/resource modification.

Do not continue:
- GUI render traversal, flags 0x2/0x4, viewport refresh, Manager state synchronization.
- hypotheses about missing/corrupt/mis-mounted Client resources or GUI descriptors.
- Client executable patching, resource repacking, or user-side debugger instructions.

The old report `G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md` is retained as historical disassembly notes only; its hypothesis is superseded for the active task by this scope correction.

## Correct investigation method

1. Read the Client's Type47 / 2025 Atelier code paths solely to recover business eligibility conditions:
   - event/channel active flags and event type IDs;
   - time window, timezone, day rollover and date comparisons;
   - PartyType/SubPartyType/account/player requirements;
   - event/channel schedule identifiers and room-kind filters;
   - card/list record counts and field-level display/availability predicates;
   - PGNum, activity ID, point/reward thresholds, participation/completion/claim states;
   - conditions for each visible Atelier activity tile/card and its server-backed status.
2. For every condition, record the exact Client address/callsite, field offsets and comparison operator; distinguish a proven predicate from a possible interpretation.
3. Trace the Server request/ACK data read by that predicate. Record logical opcode, translated raw opcode, payload length, exact field offsets/widths and values.
4. Trace the DB/config source for those fields. Compare active rows and date ranges with the predicate exactly as the Client evaluates them.
5. Identify the first false/missing condition that explains why the user's emulator page shows gray/preparing cards while the official server populates eligible cards.
6. Only after that comparison, make a minimal R188607 Server/DB change supported by the Client condition. Preserve unrelated profile behavior and add a separate detailed configurable-parameters report when settings are identified.

## Existing facts to reuse, not re-investigate without contradiction

- Client-visible `useCompetitionEvent=34` has been sent at login.
- Type47 is the Atelier channel; PartyType 148 passes the previously verified strict Client gate (148 < PartyType < 150).
- Server has sent the Type47 SeasonChannelSchedule covering RoomKinds392–400 and 402, and PlayerCount data for those room kinds.
- Party User Info, Party Info, and Today Game requests were observed in diagnostics; responses must be correlated with their actual Client eligibility consumers, not assumed correct from TX submission alone.
- Existing Server logs include the two repeated request batches and candidate ACKs. Reuse their captured byte payloads and timestamps rather than asking for duplicate tests before a specific missing field is identified.

## First concrete next action

Return to the Client-side Type47 business logic around the code that consumes Party Info and Today Game parsed data and any activity/card list state. Recover each comparison and the exact values that turn a card from gray/preparing to active/populated. Then trace those inputs back to the corresponding Server ACK serializer and DB/config row.

Keep Client parsing/conditions separate from Client presentation/rendering. The Client parser is read as an authoritative contract; do not diagnose its UI implementation.

## Verification boundary

- This report changes task direction only; it makes no assertion that a Client condition has already failed.
- No Client EXE, resource pack, GUI file, Server source, DB row, opcode map, or runtime setting was changed in this correction.
- No build or live Client test was performed.

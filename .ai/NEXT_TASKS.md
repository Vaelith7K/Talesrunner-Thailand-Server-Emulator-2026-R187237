# CURRENT G01 NEXT ACTION — Recover Atelier business eligibility predicates (2027-01-02)

**User's controlling instruction:** Treat the R188607 Client and game resources as complete/correct. Read Client code only to extract business conditions, data predicates and parser contracts, then compare those requirements to Server/DB. Do not diagnose or modify Client GUI/render/resources.

## Confirmed condition/contract evidence

- TypeID47 is gated by Client-visible `useCompetitionEvent=34` and PartyType strictly between 147 and 150; observed PartyType148 passes.
- PartyInfo ACK: raw1409 parser `0x14079D640` reads Int32 count and 16-byte records; current Server PartyInfo serializer matches this stride.
- TodayGame ACK: raw1453 parser `0x140795280` calls row parser `0x140762200`. Each row includes Int32 field0, Int32 field1, Int32 nestedCount, then nestedCount × (Int32 + Int32 + 3 BYTE), then date/time/string/trailing fields and a further child list.
- Current `CompetitionEvent_TodayGameInfo.cs` writes nestedCount=56 but the whole packet is only 61 bytes including opcode; parser needs 616 bytes for nested entries alone. The generic packet reader sets its error flag on underflow, while outer parser still dispatches the partial object through receiver vtable +0x2178.
- Detailed proof: `reports/R188607/G01_Atelier_TodayGame_ACK_Client_Condition_Contract_2027-01-02.md`.

## Active investigation

1. Trace the actual business consumer behind the TodayGame receiver vtable slot +0x2178; map fields/flags to event availability, active/preparing, expired, or hidden conditions.
2. Decode nestedKey/nestedValue/flag0..2 and the child collection at `0x140761820`; identify the authoritative Client config/data fields that supply them.
3. Determine whether this TodayGame dataset gates the 2025 Atelier cards or is only a separate panel. Do not assume dependency from request timing alone.
4. Compare the required rows/conditions with EventType34 Server/DB data. Recover the correct record count and values before changing the Server serializer; do not guess 56→0/1.
5. If TodayGame is not the card gate, continue to the specific Client data predicate/ACK that populates the Atelier cards. Keep each predicate tied to its Client callsite and Server source row.

## Existing evidence to reuse

- Reuse the Jan 2 AgentServer/diagnostics capture: PartyUserInfo PartyType148/SubPartyType0; PartyInfo and TodayGame requests follow Type47 schedule exchange.
- SeasonChannelSchedule row id1 includes RoomKinds392–400 and402; do not change the complete allowlist.
- PartyInfo ACK body structure is already aligned; do not rewrite it absent contradictory Client evidence.
- TodayGame's fixed serializer is structurally inconsistent with the Client parser and needs a correct data model, but business semantics remain to be recovered before editing.
- useCompetitionEvent34, PartyType148, Schedule and PlayerCount gates are known to pass; do not repeat or modify absent contrary evidence.

## Explicitly out of scope

- GUI Manager render flags, viewport sync, Z-order, Dialog visibility, resource mounting/integrity.
- Client EXE patch/repack, resource edits, or debugger setup for the user.
- Type155, Auction, SeasonPass, unrelated systems.

Prior report `G01_Atelier_NewDialog_StateRefresh_ShortCircuit_2027-01-02.md` remains historical/off-scope and is not the active root-cause path.

**No action is required from the user.**

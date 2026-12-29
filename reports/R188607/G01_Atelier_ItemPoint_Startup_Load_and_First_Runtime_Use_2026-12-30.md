# R188607 2025 Atelier ItemPoint — Startup Load and First Runtime Use

- Date: 2026-12-30
- Client executable: trgame_unpacked(1).exe
- SHA-256: 9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4
- Research resource: script/clientiteminfo/essencompetitionevent_itempoint.txt
- Resource blob: c09f2a1c6b14c18e4502396b421df2be046a4ef8
- Active Server branch: work/r187237-room-inner-opcode-compat

## 1. Resource row contract

The Client resource header is:

```text
fdItemNum,fdPoint,fdPartyType,fdAddSeasonPassPoint
```

The four PartyType-148 entries are:

| ItemNum | Point | PartyType | AddSeasonPassPoint |
|---:|---:|---:|---|
| 132388 | 100 | 148 | false |
| 132394 | 1,000 | 148 | false |
| 132400 | 10,000 | 148 | false |
| 132406 | 50,000 | 148 | false |

These are ItemPoint resource values, not a team scoreboard. Atelier points are personal per-player score as clarified by the user. PartyType 149's role is still not established by these rows.

## 2. Startup loader and parser

- Startup setup references the path at 0x141907842 (path VA 0x142527af8).
- Startup dispatcher 0x140CE5200 calls parser 0x140CE2E40 at 0x140CE5622 with RCX equal to the resource object and RDX equal to the filename.
- Parser prologue sets R14=RCX; at 0x140CE2FE1–0x140CE2FEB it adds 0x160 and clears the old map container. Accepted lines pass through three integer conversions at 0x140CE338F, 0x140CE344A, and 0x140CE3505.
- At 0x140CE35A0–0x140CE35D5, the parser allocates a 12-byte row when needed and writes the first two converted DWORD values to row bytes +0..+7 and the third converted value, widened from WORD, to +8..+11. This storage matches the order of the first three CSV columns (fdItemNum, fdPoint, fdPartyType). The fourth boolean is not parsed/stored by this observed parser function; whether another path consumes it remains open.

## 3. First runtime use: presence filter only

A cross-reference scan found function 0x140CE6B60 and its single caller 0x14011C646:

- Caller 0x14011C646 obtains an object from 0x140031CD0, passes a source list at [r14+0x14B0] and two temporary value ranges, and calls 0x140CE6B60.
- 0x140CE6B60 iterates candidate pointers in a range held by its object argument ([object+0xF8] through [object+0x100]).
- At 0x140CE6C1D, it checks candidate [candidate+0x160] != 0. It then compares candidate WORD [candidate+2] against values in one supplied list and DWORD [candidate+0x9C] against values in the second list. Candidates satisfying both list tests are appended to an output pointer vector.
- This is a real runtime consumer of the +0x160 resource-presence field, but the function does not dereference an ItemPoint row, compare ItemNum, or read the numeric point value. The exact semantic labels for the candidate object's fields and the caller's filters are not yet proven.

## 4. What is now proven vs. still open

**Proven:** exact startup resource path; dispatcher-to-parser call; parser's map initialization and 12-byte row write; first runtime non-null/presence check and list filter.

**Still open:**
1. An actual read-side lookup/dereference of the 12-byte ItemPoint records.
2. Whether the fourth fdAddSeasonPassPoint boolean is consumed in another path.
3. Whether items 132388/132394/132400/132406 flow to a personal-score packet.
4. Exact outgoing request builder, body fields, Server opcode/handler, and whether it calls usp_competitionEvent_addPoint or another personal-score routine.
5. How PartyType 149 is used and how/when it is granted to a player.

Do not seed team aggregates, do not infer that 148/149 are teams, and do not patch point/reward procedures from the resource rows alone.

## 5. Next trace frontier

Start with caller 0x14011C050 and the object collection used by 0x140CE6B60. Resolve what object [candidate+0x160] represents and whether a separate getter iterates/looks up the records. Search from that read to packet builders; correlate only after the request body is known. Keep the personal-score contract and current profile isolation intact.

## 6. Verification boundary

Static Client executable disassembly and Research resource inspection only. No C# source changes, DB mutation, Release build, AgentServer startup, or live R188607 Client test occurred during this trace.

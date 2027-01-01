# G01 Atelier TypeID47 Strict PartyType Window — Proven — 2027-01-01

## Result

The Client-side TypeID47 PartyType gate is **not the cause** of the current Atelier blank-page symptom for the observed PartyType 148. The gate is a strict open interval: `147 < PartyType < 150`. Therefore accepted integer values are `148` and `149`; values 147 and 150 are excluded.

This supersedes any wording that could be read as an inclusive 147–150 range.

## Exact Client proof

Client binary: `trgame_unpacked(1).exe`, SHA-256:
`9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`.

### TypeID47 configuration writer

At `0x14016BD93`, the TypeID47 construction path stores the dedicated root GUI path into `[rsi+0x1C8]`.

The next field writes are:
- `0x14016BDA6`: `[rsi+0x1F0] = ebp` (incoming config value).
- `0x14016BDAC`: `[rsi+0x1F4] = 0x182`.
- `0x14016BDB6`: `[rsi+0x1EC] = 0x00960093`.
- `0x14016BDC0`: `[rsi+0x1E8] = 0x22`.

The little-endian DWORD at `+0x1EC` therefore supplies:
- WORD at `+0x1EC` = `0x0093` = 147 (lower bound).
- WORD at `+0x1EE` = `0x0096` = 150 (upper bound).

### Gate operation

At `0x140D3F574`, the Client reads the PartyType WORD from manager+`0x9788`:
`movzx ecx, WORD PTR [rax+0x9788]`.

Then it performs:
- `0x140D3F57E`: compare PartyType with WORD [owner+`0x1EC`].
- `0x140D3F585`: `jle` to reject/skip path. Thus PartyType must be strictly greater than 147.
- `0x140D3F58B`: compare PartyType with WORD [owner+`0x1EE`].
- `0x140D3F592`: `jge` to reject/skip path. Thus PartyType must be strictly less than 150.
- Only after both comparisons pass does execution reach the root GUI loader call `0x140D3F5AC`.

So the accepted integer values are exactly 148 and 149.

### PartyUserInfo field continuity

The Client PartyUserInfo parser at `0x14079CC00` reads the PartyType WORD into manager+`0x9788` (store/read destination around `0x14079CC5D`) and reads SubPartyType into +`0x978A`. The TypeID47 gate reads that same +`0x9788` field.

Previous server diagnostic evidence for the tested session records PartyType 148 / SubPartyType 0 in the PartyUserInfo ACK. That value is within the strict Client interval and therefore passes the gate. This is consistent across the server payload, Client parser destination, and TypeID47 gate input.

## Consequence for G01

Do not change PartyType, the PartyUserInfo ACK serializer, opcode mapping, PlayerCount, or schedule to try to pass this gate again. The tested PartyType 148 already satisfies it.

Once the gate passes, the next native operation is the Root `loadGUI` call at `0x140D3F5AC`; its return is stored at owner+`0x30` and null-tested at `0x140D3F5B5–0x140D3F5B8`. The correct next checkpoints are therefore:
1. Root load return RAX and owner+`0x30`.
2. Root readiness helper `0x140D3FFF0` (root+`0x18` bit 1).
3. SelectMode load return at `0x140D4DEFA` and its null branch.
4. Sylinder load return at `0x1400C4730` and owner+`0x248`.

The loader's format/control failure diagnostics and the Research version-6 GUI evidence are in:
`reports/R188607/G01_Atelier_Native_GUI_Load_Pipeline_and_Format_Gates_2027-01-01.md`.

## Proof boundary

**Confirmed:** configuration bounds, strict comparison opcodes, PartyUserInfo field read/write destination, tested PartyType value 148, and the subsequent Root loader call.

**Not confirmed:** loader return values/readiness in a live Client run; identity of installed GUI package bytes versus Research blobs; whether later event data/UI initialisation is failing.

## Changes in this pass

- Documentation only.
- No source, opcode map, DB/SQL, Client binary, GUI resource, or PKG was changed.
- No build, repack, debugger run, or live Client test was performed.

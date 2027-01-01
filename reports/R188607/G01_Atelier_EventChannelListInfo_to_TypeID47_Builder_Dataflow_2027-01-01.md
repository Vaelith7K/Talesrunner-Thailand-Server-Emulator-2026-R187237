# 2027-01-01 superseding correction — pointer identity and actual builder call

This addendum supersedes the “pointer identity / population writer unproven” conclusion in §4–§5 below.

- CTRLobbyUI singleton is at `0x142B3DDD0`; its `+0x2D00` member is exactly address `0x142B40AD0`, the EventChannelListInfo startup parser result.
- Method `0x14123C0A0` copies this singleton member into builder+0x18 at `0x14123CA78`.
- The real state-9 Event Channel builder call is `0x14123F886 → 0x1410620D0`.
- Correction: vtable +0x88 method `0x14123E870` is cleanup; it invokes builder destructor `0x141062000`, not `0x1410620D0`. Earlier descriptions of +0x88 as the active builder route are withdrawn.
- The TypeID47 pre-factory `useCompetitionEvent=34` condition at `0x141058C50` is already satisfied by the previously observed Client-visible setting value. The distinct post-LOGIN_OK PartyType source is documented in `reports/R188607/G01_Atelier_TypeID47_PartyType_Login_and_Lobby_Bootstrap_2027-01-01.md`.

The old investigation text below is preserved as chronology of the proof boundary at that earlier point; do not carry its “unproven” conclusion forward.

---

# G01 — EventChannelListInfo parser to TypeID47 builder dataflow boundary

Date: 2027-01-01  
Target: TalesRunner Client / protocol R188607  
Emulator repository branch: `work/r187237-room-inner-opcode-compat`  
Client binary: `trgame_unpacked(1).exe`  
Client SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`  
Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`, branch `main`, revision `b3d8e191e06aadc5932c1b74cd3066180571bceb`.

## Purpose

Continue the Client-first investigation of the blank 2025 Atelier Lobby/Event page. The immediate question is whether the resource parser for `script/EventChannelListInfo.txt` supplies the records consumed by the generic Event Channel UI builder, which in turn creates the TypeID47 control.

This report separates three facts that are now confirmed from one pointer-identity edge that remains open. Similar data layouts are not treated as proof that two pointers identify the same object.

## 1. Resource table and startup parser

Research `script/EventChannelListInfo.txt` contains the row:

```text
2025Atelier,45,47
```

Its header describes the record fields as control name, order, and Event Channel type. The R188607 executable contains the path literal `script/EventChannelListInfo.txt` at VA `0x141ECE950`.

Startup initialization at `0x14123BB47` calls `0x141058AB0`. The returned object is stored at global `0x142B40AD0` by the instruction at `0x14123BB4D`. The called initializer passes the EventChannelListInfo path into parser `0x141057C20`.

The parser builds a keyed structure and flattens rows to a vector with a `0x28`-byte record stride. The flattened record has the TypeID DWORD at `record+0x00` and its control-name string at `record+0x08`. The collection is held in the parser result's `+0x40) vector area; the related tree is at `+0x58`. The resource row therefore corresponds to a UI record with name `2025Atelier` and Event Channel TypeID `47`, ordered by the file's order value `45`.

## 2. Generic UI builder consumption

Generic builder entry: `0x1410620D0`.

At `0x141062144`, it reads its source object from `[builder+0x18]`. It obtains the vector begin/end from source `+0x40) and `+0x48), and computes the count using a `0x28)-byte stride.

For each row:
- `0x1410621B4` passes `record+0x08` to named-control resolver `0x1416D6E10`.
- `0x1410621E1` reads the DWORD at `record+0x00` and passes it to predicate `0x141058C50`.
- `0x1410622D1` passes the TypeID to factory `0x141059330`.
- TypeID47 selects the TypeID47 creation branch `0x14105ACA0`, which allocates the object and calls constructor `0x14016BB50`.
- After registration, `0x1410623AE` invokes the created object's virtual slot `+0x08`; for TypeID47 this reaches the known TypeID47 callback path.

This proves the builder consumes exactly the record shape produced by the EventChannelListInfo parser and that a TypeID47 record can reach the TypeID47 factory. It does not alone prove that this particular builder invocation received the startup parser's exact object pointer.

### TypeID47-specific settings gate

The builder's predicate at `0x141058C50` has a separate TypeID47 branch. For `edx=47`, it enters the common-setting path at `0x141059022`, materializes the literal `useCompetitionEvent` (VA `0x141CD8B38`, length 19), and looks it up in the Client settings tree at `manager+0x93C8`. The conversion helper returns the numeric value in `EBX`; the TypeID47-only branch at `0x141059287` compares it with `0x22` (decimal 34), and `0x14105928A` sets the predicate result true only when equal.

This is a proven Client-side prerequisite for the TypeID47 record to continue into factory `0x141059330`. Existing supplied runtime evidence already reports `useCompetitionEvent=34`, so this specific gate should be satisfied in that observed configuration. It does not prove the source row was consumed in a particular runtime, nor does it prove that the Atelier root page or its data dialogs loaded successfully.

## 3. The confirmed owner-to-builder handoff

The Lobby UI method around `0x14123CA00` contains the following instructions:

```asm
14123CA65  mov rcx, [rsi+0x2D00]   ; source object on UI owner
14123CA6C  mov rax, [rsi+0x2C80]   ; builder object
14123CA73  test rax, rax
14123CA78  mov [rax+0x18], rcx     ; builder source = owner source
```

Therefore, the builder's source pointer is definitively copied from `owner+0x2D00` into `builder+0x18`. Other builder call sites in this UI family include `0x14123F886`, `0x141243039`, and `0x1412431B3`, with mode flags selected by their callers.

The source object at `owner+0x2D00` has a matching structural shape: teardown code at `0x14123BC10` reads its vector at `+0x40), destroys its tree at `+0x58), and frees a `0x70)-byte object. The same cleanup path clears `owner+0x2D00` at `0x14123BD70`.

## 4. What is not yet proven: object identity / population writer

A complete disassembly of the SHA-verified Client binary was generated (8,896,249 disassembly lines) and searched for direct references to global `0x142B40AD0` and explicit stores to a base object's `+0x2D00) field.

Direct global references found:
- `0x14123BB4D`: stores the startup parser return into `0x142B40AD0`.
- `0x141622198`: loads the global, follows `+0x30), and calls a callback at vtable slot `+0x168` (call at `0x1416221B3`).
- `0x141636AD7`: loads the global, follows `+0x30), and calls a callback at vtable slot `+0xD8` (call at `0x141636B26`).

The two latter references are callback dispatches through the global object's `+0x30) subobject. They are not direct reads by the generic UI builder.

The scan found one explicit instruction storing a QWORD at a base object's `+0x2D00): `0x14123BD70`, which writes null during cleanup. No non-null direct writer was found. This does not rule out bulk structure copies, indirect helper writes, adjusted subobject pointers, or another population route that does not encode the offset as a direct store.

Accordingly:
- **Proven:** EventChannelListInfo parser output and builder record layout match; UI owner `+0x2D00) is copied to builder `+0x18); the builder's TypeID47 branch creates the Atelier TypeID47 object.
- **Not proven:** `owner+0x2D00 == [0x142B40AD0]`, or any equivalent exact pointer identity. It is also not proven whether `owner+0x2D00) is populated by a copy/clone of the startup parser result, by a separate parser, or by an indirect runtime population route.

Do not state that the startup global is passed directly to the builder until this gap is closed.

## 5. Exact next discriminator

The shortest decisive runtime check is to stop at the following Client addresses while opening the Event Channel chooser:

1. **`0x14123CA78`** — immediately before/after the store. At this point compare:
   - `RCX` (source pointer loaded from `[RSI+0x2D00]`),
   - `RAX` (builder object loaded from `[RSI+0x2C80]`),
   - global `[0x142B40AD0]`.
   This directly decides whether the owner source and startup parser global are pointer-identical at the handoff.

2. **`0x1410620D0`** — builder entry. Verify `[RCX+0x18]` equals the pointer above; inspect its `+0x40/+0x48` vector range and `+0x58` tree.

3. **`0x1410621B0`** — per-row iteration. Confirm whether one consumed row is TypeID `47` and whether its `record+0x08` string is `2025Atelier`. Continue to `0x141059330` and the virtual `+0x08` call only if the record is present.

A static-only alternative is to find the non-null population/copy writer for `owner+0x2D00`; the full direct-reference scan has not identified one. Runtime pointer comparison is currently the more decisive next step.

## 6. Project impact and safety boundary

- No emulator Server source, opcode map, database schema/procedure/row, Client resource, or Client binary was modified.
- No build, GitHub Actions run, resource repack, or live Client test was performed in this research pass.
- Existing runtime evidence remains unchanged: Client-visible `useCompetitionEvent=34`, PartyType148/EventType34, Atelier Schedule RoomKinds392–400/402, and PlayerCount rows at Min1/Max8. No raw207 Join request was present in the supplied capture. The seven missing Atelier `tblMapInfo` rows still block room start/GoalIn tests.
- Do not modify PartyType, PlayerCount, Schedule, ACK serializers, raw2117 payload, or DB map rows based on this static dataflow result. Keep G01 focused on proving the Client GUI path and only address the Server when a concrete Client/packet/runtime mismatch is established.

## Proof status

| Edge | Status |
|---|---|
| EventChannelListInfo.txt contains `2025Atelier,45,47` | Confirmed |
| Startup parser creates TypeID/name rows with 0x28 stride | Confirmed |
| Generic builder reads TypeID at +0 and name at +8 | Confirmed |
| TypeID47 reaches TypeID47 factory branch | Confirmed |
| UI owner +0x2D00 is copied to builder +0x18 | Confirmed |
| owner +0x2D00 is the exact startup global object | Unproven |
| Non-null population writer for owner +0x2D00 | Not located |
| Runtime TypeID47 row consumed / GUI displayed | Not tested |


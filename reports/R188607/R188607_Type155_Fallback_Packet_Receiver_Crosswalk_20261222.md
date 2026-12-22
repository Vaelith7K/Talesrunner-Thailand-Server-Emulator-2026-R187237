# R188607 Type155 — fallback packet receiver crosswalk and correction

**Date:** 2026-12-22  
**Target:** R188607 Client / Server  
**Repository branch:** `work/r187237-room-inner-opcode-compat`  
**Branch HEAD at inspection:** `4b6b161f076be351795cde097015f722569b1234`  
**Client SHA-256:** `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`

This addendum re-traces the Client packet switch and callback vtable from the retained R188607 executable. It reconciles the raw-opcode-to-callback mapping with the earlier Type155 notes. It does not change production C#, SQL, opcode mappings, or runtime configuration.

## 1. Confirmed Client receiver table

The common receive dispatcher is `0x1406C7380`. Its jump table is based at `0x1406E5B88`; the target index is raw opcode minus 2. The table entries and parser bodies establish the following:

| Raw wire | Client opcode name | Parser target | Parsed body and filter | Callback |
|---:|---|---:|---|---|
| 6 | `eServer_GET_PCROOMITEM_INFO` | `0x1406C7D47` | BYTE selector stored at manager `+0x1F8`; DWORD count; repeated pairs of DWORDs. Keep pair[1] only when pair[0] equals the selector. | `CTRNetEventHandler` vtable `+0x338` -> `0x1415D04C0` |
| 430 | `eServer_GET_MEMBERSHIPITEM_INFO` | `0x1406C7EB9` | DWORD count; repeated pairs of DWORDs. Keep pair[1] only when pair[0] equals manager DWORD `+0x6944`. | `CTRNetEventHandler` vtable `+0x350` -> `0x1415D0530` |
| 1601 | `eServer_REMOVE_MEMBERSHIPITEM_INFO` | `0x1406C7F94` | DWORD count; repeated pairs of DWORDs; same pair[0] filter against manager `+0x6944`. Then the parser clears manager `+0x6944` to zero. | `CTRNetEventHandler` vtable `+0x358` -> `0x1415D06D0` |

The vtable begins at `0x141F51F08`. Its Complete Object Locator points to RTTI type descriptor `0x14296F300`, whose type name is `.?AVCTRNetEventHandler@@`. The three slot addresses are:

- `0x141F52240` = vtable `+0x338` = `0x1415D04C0`
- `0x141F52258` = vtable `+0x350` = `0x1415D0530`
- `0x141F52260` = vtable `+0x358` = `0x1415D06D0`

### 1.1 PC Room set

`0x1415D04C0` calls the shared Type155 context accessor `0x1412887B0`, adds `0xE78`, and tail-calls the ordered-tree replacement helper `0x14012C060` with the filtered DWORD vector. This is the Client +0xE78 PC Room item-number set.

The parser proves that the first wire DWORD is a selector and the second DWORD is the key stored in +0xE78. Their business column names are not inferred here. This confirms the packet body and receiver but does not identify the authoritative R188607 database producer.

### 1.2 Membership / KeepItemList set

`0x1415D0530` obtains the same shared context, addresses `+0xE88`, clears the existing tree, then inserts every DWORD from the filtered vector. This is a full replacement snapshot, not an incremental append.

`0x1415D06D0` obtains the same context and removes each supplied DWORD from `+0xE88`. Its diagnostic references explicitly include:

- `CKeepItemList::deleteMembershipItem Not Keep ItemNum=[%d]`
- `CKeepItemList::deleteMembershipItem Remain Count=[%d]`

Therefore raw 430 is the full Membership/KeepItemList replacement path and raw 1601 is its removal path. The second DWORD is the Keep ItemNum key used by the Client. The first DWORD is a filter against manager `+0x6944`; its semantic name remains unproven. A full disassembly search finds only the two reads and the removal-path reset-to-zero as direct references to this offset. The initial observed global dispatcher's corresponding value is zero; indirect aliases or whole-object writes are not excluded.

## 2. Important correction: raw 434 is not Membership

A separate parser target, `0x1406DEDE6`, was previously easy to confuse with the Membership parser because it is nearby in the same large dispatch function. The jump-table calculation identifies its raw opcode as **434**, not 430.

The R188607 client opcode table names raw 434 as:

`eRoom_SURVIVAL_RANDOM_GAMEOVER_RACE_LENGTH_FAILED_ACK`

That branch calls `0x1407AA0E0`, reads one BYTE, and dispatches through a different object at `[client+0x6618]`, vtable slot `+0x1AB8`. It is unrelated to the Type155 Membership +0xE88 set.

Accordingly, do not use the raw-434 one-byte callback or the `+0x6618` object as evidence for `GET_MEMBERSHIPITEM_INFO`. The correct raw-430 Membership callback is `[client+0x6610]` vtable slot `+0x350`, target `0x1415D0530`.

## 3. Current Server parity

The current branch's opcode source confirms:

- `R188607OpcodeTable.cs`: raw 6 -> logical 6; raw 7 -> logical 7; raw 430 -> logical 712.
- `Opcodes.cs`: logical constants exist for PC Room item info, PC Room lucky bonus, and Membership item info.
- The client opcode TSV names raw 1601 `eServer_REMOVE_MEMBERSHIPITEM_INFO`, but the inspected Server `R188607OpcodeTable.cs` and `Opcodes.cs` do not expose a corresponding logical mapping/constant for it.

Existing serializers are placeholders:

- `LoginUnknownResponse1` writes logical 6 and fills five zero bytes. This is selector=0, count=0, no PC Room keys.
- `LoginUnknownResponse3` writes logical 712 and count=0. This is an empty Membership snapshot.
- The inspected login send path does not establish an active callsite for either placeholder.

The Server therefore has no demonstrated populated sender for either Type155 fallback set. The Client receiver contract is now much more specific, but the source tables/procedures and sender lifecycle remain unproven.

## 4. Implementation boundary

Keep these sources distinct:

1. Normal per-character Avatar cache: existing `CharacterAvatarItemRepository` / `usp_getCharacterAvatarItem`.
2. Farm GetFarmItemList auxiliary map: Client context tree `+0x00`, already traced separately.
3. FarmCraft ItemKind auxiliary map: Client context tree `+0x30`, already traced separately.
4. PC Room fallback: Client context tree `+0xE78`, raw 6.
5. Membership/KeepItemList fallback: Client context tree `+0xE88`, raw 430 snapshot and raw 1601 removal.

Do not populate +0xE78 from Farm data, +0xE88 from `tblAvatarUser` or the 2021 membership schema, or combine the two fallback sets. Do not infer a DB table from the Client diagnostic label alone.

The remaining server-side work is to identify the active R188607 owner/source for PC Room and Membership records, determine when the server should send each response, and verify the first DWORD filter values against live R188607 data. Only after that should the Type155 evaluator be wired into the kind-15 mission update path.

## 5. Verification boundary

Evidence inspected in this pass:

- Full PE32+ AMD64 executable with SHA-256 recorded above.
- Dispatcher `0x1406C7380`, jump table `0x1406E5B88`, parser branches `0x1406C7D47`, `0x1406C7EB9`, `0x1406C7F94`, and `0x1406DEDE6`.
- Callback bodies `0x1415D04C0`, `0x1415D0530`, and `0x1415D06D0`.
- RTTI/vtable identity at `0x141F51F08` / `0x142689728`.
- Current branch opcode definitions and zero-record serializer source.

No production C# or SQL was changed. No active DB query, build, workflow run, packet capture, or live Client test was performed. Static binary and current-branch source cross-check only.

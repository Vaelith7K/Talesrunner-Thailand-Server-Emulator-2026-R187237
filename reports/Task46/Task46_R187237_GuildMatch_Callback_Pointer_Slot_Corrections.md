# Task46 — R187237 GuildMatch Callback Pointer-Slot Corrections and Success-Callback Boundary

## Scope

Correct indexing/labeling errors in Task45 and extend the static cross-reference using the same unpacked R187237 client. This remains read-only client-binary analysis. No server source, opcode map, or serializer is changed.

## Input identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+, ImageBase `0x140000000`

## Pointer sequence re-read

The sequence begins at file offset `0x1DC8E88`, VA `0x141DC9A88`. The following are zero-based 8-byte positions in that observed sequence. They are not wire opcodes, and the sequence's owner/dispatch role is still unproven.

| Slot | Function VA | Corrected static identification |
|---:|---:|---|
| 0 | `0x141522CD0` | GetGuildInfo success callback candidate |
| 1 | `0x141522E10` | GetGuildInfo failure callback |
| 2 | `0x141522E40` | Additional GuildMatch callback; accepts integer plus vector-like argument |
| 3 | `0x141522FB0` | GetLatestInfo failure callback |
| 4 | `0x141522FE0` | Additional GuildMatch callback |
| 5 | `0x1415230D0` | Additional GuildMatch callback |
| 6 | `0x1415231B0` | MyGuildRankInfo failure callback |
| 7 | `0x141523270` | Not yet identified |
| 8 | `0x141523320` | Not yet identified |
| 9 | `0x1415233D0` | Not yet identified |
| 10 | `0x1400261B0` | External/common function; not identified as GuildMatch-specific |
| 11 | `0x141523400` | GuildMatch action diagnostic `eGuildMatchAction_[%d]` |
| 12 | `0x141524160` | `onRecvGuildMatchUnRegistPartyACK` |
| 13 | `0x141524400` | Not yet identified |
| 14 | `0x141523410` | `onRecvGuildMatchActionFailed` diagnostic |
| 15 | `0x141523420` | `onRecvGuildMatchRegistMatchOK` diagnostic |
| 16 | `0x141523A60` | `onRecvGuildMatchMyPartyInfoFailed` |
| 17 | `0x141523C50` | `onRecvGuildMatchGetPartyIDFailed` |
| 18 | `0x141523E50` | Change-party-master diagnostic |
| 19 | `0x141524000` | `!!!!RemakeParty!!!!: roomKind=%d` |
| 20 | `0x141523DD0` | `!!!!ChangeRoomKind!!!!: roomKind=%d` |
| 21 | `0x141524300` | `onRecvGuildMatchSearchingPartyFailed` |
| 22 | `0x141524260` | `onRecvGuildMatchSearchingPartyStartACK` |
| 23 | `0x141524320` | `onRecvGuildMatchSearchingMatchStop` |
| 24 | `0x1415240D0` | Not yet identified |
| 25 | `0x1415237E0` | `onRecvGuildMatchActionNotify` |

## Corrections to Task45

Task45 contained three mapping omissions/mislabels:

1. The `ChangeRoomKind` diagnostic belongs to function `0x141523DD0`, slot 20, not `0x1415240D0`, slot 24. The former function references string VA `0x141DD6C18`, which resolves to `!!!!ChangeRoomKind!!!!: roomKind=%d`. Slot 24 remains unidentified.
2. Slot 22 (`0x141524260`) references `CTRNetEventHandler::onRecvGuildMatchSearchingPartyStartACK`, not SearchingMatchStop.
3. Slot 23 (`0x141524320`) references `CTRNetEventHandler::onRecvGuildMatchSearchingMatchStop`. Slot 21 (`0x141524300`) is SearchingPartyFailed.

Task45 also omitted slots 12 and 13 from its early-slot summary. Slot 12 is the UnRegistParty ACK handler; slot 13 is not yet identified.

## Reconfirmed GetGuildInfo success callback boundary

Function `0x141522CD0` is entered with the Windows x64 argument registers used as follows:

- `EDX` is copied to `ESI` and later logged as an integer argument.
- `R8` is retained as the address of a vector-like object.
- The vector byte length is computed as `[R8+8] - [R8]`.
- The length is divided by `0x48` (72) to obtain the element count.
- Iteration advances the element pointer by `0x48` bytes each time.
- Each element's DWORD at offset `+0x38` is tested. Value 1 enters one processing path; value 3 enters another.
- For type 3, the DWORD at element offset `+0x40` is copied to the client object at offset `+0x2088` before further processing.

This proves that the success callback consumes a vector of 72-byte client-side records with at least two recognized record types. It does **not** reveal how those records are encoded on the wire, whether they are constructed directly from the ACK body, or the ACK646 body layout.

## Dispatch/registration status

The pointer values and neighboring diagnostics support the conclusion that this is a contiguous GuildMatch-related callback-pointer sequence. They do not establish:

- the owning object or full table boundary;
- the code that selects an entry;
- whether slot numbers are callback indices, registration order, or another internal ordering;
- any association between these slots and R187237 network opcodes;
- the receive decoder or record-population routine feeding slot 0.

A search for direct references to the sequence start did not identify its registration/dispatch path. The absence of a simple direct reference is not proof that the table is unused or inaccessible indirectly.

## Engineering decision

- Keep ACK646 serialization unchanged until the receive decoder/body construction path is tied to the callback.
- Keep raw80 fail-closed and ACK1991 withheld.
- Do not map pointer slots to opcodes based on adjacency or diagnostic names.
- Continue tracing from the callback-registration owner or the code constructing the 72-byte vector.

## Validation limits

This report is based on static disassembly and pointer/string cross-references of the identified unpacked binary. No C# build, automated test, network capture, or live client acceptance test is claimed. No server source was modified.


## Superseded by Task48

Important: this report's slot labels for slots 12 and 17–20 and slot 22 were subsequently found to be incorrect. The authoritative reconciliation is [Task48](../Task48/Task48_R187237_GuildMatch_Callback_Slot_Reconciliation.md), which matches pointer targets against PE `.pdata` runtime-function boundaries and resolves strings inside those ranges. Correct labels: slot 12 SearchingPartyStartACK; slot 17 ChangePartyMaster; slot 18 ChangeRoomKind; slot 19 UnRegistPartyACK; slot 20 RemakeParty; slot 21 SearchingPartyFailed; slot 22 unresolved; slot 23 SearchingMatchStop; slot 29 GetPartyIDFailed. Retain Task46's callback record-consumer boundary only where it is independently supported; do not rely on its superseded slot labels.


## Superseded slot map note (Task48)

The provisional mapping in this report is superseded by the PE .pdata and diagnostic reconciliation in [Task48](../Task48/Task48_R187237_GuildMatch_Callback_Slot_Reconciliation.md). In particular, use Task48's assignments: slot 12 SearchingPartyStartACK; slot 17 ChangePartyMaster; slot 18 ChangeRoomKind; slot 19 UnRegistPartyACK; slot 20 RemakeParty; slot 21 SearchingPartyFailed; slot 22 unresolved; slot 23 SearchingMatchStop; slot 29 GetPartyIDFailed. Do not use the earlier slot 17–20 assignments from this report.

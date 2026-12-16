# Task45 — R187237 GuildMatch Client Callback Family Cross-Reference

## Scope

Continue static inspection of the same unpacked R187237 client. This pass extends the callback-family identification around the GetGuildInfo callbacks and checks the neighboring function-pointer entries against their diagnostic strings. No server code or packet serializer is changed.

## Input identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+, ImageBase `0x140000000`

## Function-pointer region

The function pointers beginning at file offset `0x1DC8E88` map to VA `0x141DC9A88` in the image. The first 64 entries form a contiguous 8-byte pointer sequence. Relevant early entries:

| Slot (relative to observed region) | Function VA | Static identification |
|---:|---:|---|
| 0 | `0x141522CD0` | GetGuildInfo success callback candidate (Task43) |
| 1 | `0x141522E10` | GetGuildInfo failed callback |
| 2 | `0x141522E40` | Additional GuildMatch callback; body handles an integer and vector-like argument |
| 3 | `0x141522FB0` | GetLatestInfo failed callback |
| 4 | `0x141522FE0` | Additional GuildMatch callback; processes guild-match UI data |
| 5 | `0x1415230D0` | Additional GuildMatch callback; copies/dispatches a structured object |
| 6 | `0x1415231B0` | MyGuildRankInfo failed callback |
| 7 | `0x141523270` | Not yet identified |
| 8 | `0x141523320` | Not yet identified |
| 9 | `0x1415233D0` | Not yet identified |
| 10 | `0x1400261B0` | External/common function; not identified as GuildMatch-specific |
| 11 | `0x141523400` | Function references `CTRNetEventHandler::eGuildMatchAction_[%d]` |
| 12 | `0x141524160` | `onRecvGuildMatchUnRegistPartyACK` |
| 13 | `0x141524400` | Not yet identified |
| 14 | `0x141523410` | Function entry in the same adjacent handler cluster |
| 15 | `0x141523420` | Function entry in the same adjacent handler cluster |
| 16 | `0x141523A60` | Function in the same adjacent handler cluster |
| 17 | `0x141523C50` | Function in the same adjacent handler cluster |
| 18 | `0x141523E50` | Function in the same adjacent handler cluster |
| 19 | `0x141524000` | Function in the same adjacent handler cluster |
| 20 | `0x141523DD0` | Function references `!!!!ChangeRoomKind!!!!: roomKind=%d` |
| 21 | `0x141524300` | Function in the same adjacent handler cluster |
| 22 | `0x141524260` | Function references `onRecvGuildMatchSearchingPartyStartACK` |
| 23 | `0x141524320` | Function references `onRecvGuildMatchSearchingMatchStop` |
| 24 | `0x1415240D0` | Not yet identified |

Slot numbers here are offsets from the observed pointer at file offset `0x1DC8E88`; they are not asserted to be network opcode IDs or callback registration indices.

## Additional diagnostic cross-references

The neighboring function bodies contain RIP-relative references to the following diagnostic strings:

| Function VA | Referenced diagnostic |
|---|---|
| `0x141523400` | `CTRNetEventHandler::eGuildMatchAction_[%d]` |
| `0x141523410` | `CTRNetEventHandler::onRecvGuildMatchActionFailed __[%d][%d]` |
| `0x141523420` | `CTRNetEventHandler::onRecvGuildMatchRegistMatchOK()` |
| `0x1415237E0` | `CTRNetEventHandler::onRecvGuildMatchActionNotify` |
| `0x141523A60` | `CTRNetEventHandler::onRecvGuildMatchMyPartyInfoFailed` |
| `0x141523C50` | `CTRNetEventHandler::onRecvGuildMatchGetPartyIDFailed` |
| `0x141523E50` | `onRecvGuildMatchChangePartyMaster: iPlayerIndex=%d` |
| `0x141524000` | `!!!!RemakeParty!!!!: roomKind=%d` |
| `0x141523DD0` | `!!!!ChangeRoomKind!!!!: roomKind=%d` |
| `0x141524160` | `CTRNetEventHandler::onRecvGuildMatchUnRegistPartyACK` |
| `0x141524300` | `CTRNetEventHandler::onRecvGuildMatchSearchingPartyFailed` |
| `0x141524260` | `CTRNetEventHandler::onRecvGuildMatchSearchingPartyStartACK` |
| `0x141524320` | `CTRNetEventHandler::onRecvGuildMatchSearchingMatchStop` |

The functions are in the same contiguous executable region as the GetGuildInfo callback pair and are referenced by the pointer sequence above. Together, the names and function bodies establish that this region contains a broader GuildMatch network-event handler family.

## What this adds

1. The GetGuildInfo success/failure pair is not an isolated pair of functions; it is embedded in a larger GuildMatch callback family.
2. Neighboring entries include handlers for action failure, registration success, action notification, party-info failure, party-ID failure, party-master change, room-kind changes, party unregister, searching-party failure, and search stop.
3. The table's pointer order is observable, but must not be treated as a direct wire-opcode map without the registration/dispatch code.
4. The success callback's 72-byte vector record evidence from Task43 remains unchanged.

## Explicit limits

- No direct code reference to the start address `0x141DC9A88` was found in a simple absolute-pointer scan or disassembly text search. This does not prove there is no indirect/runtime reference; it means the table owner and indexing path remain unidentified.
- The table's full boundaries and relationship to any C++ vtable/dispatch object remain unproven.
- The R187237 opcode-to-slot association is unknown.
- No receive decoder or vector-population routine has yet been tied to slot 0.
- The ACK646 body layout remains unknown.

## Next step

Continue from the client network-event dispatch/registration path. The target is the routine that selects the callback at slot 0 and constructs the vector passed in `R8`. Until that path is identified, keep ACK646 and all speculative serializers unchanged.

No server source was changed. No C# build or live client acceptance test is claimed.


## Correction note (Task46)

The original slot/diagnostic mapping had three errors: ChangeRoomKind belongs to slot 20 / function `0x141523DD0` (slot 24 / `0x1415240D0` remains unidentified); slot 22 / `0x141524260` is SearchingPartyStartACK; slot 23 / `0x141524320` is SearchingMatchStop. Slots 12 and 13 were also omitted from the early pointer list. See [Task46](Task46_R187237_GuildMatch_Callback_Pointer_Slot_Corrections.md) for the full corrected sequence and disassembly basis.


## Superseding correction (Task48)

Task46's correction still contained misassigned labels. The PE `.pdata`-verified map in [Task48](../Task48/Task48_R187237_GuildMatch_Callback_Slot_Reconciliation.md) supersedes both the original labels and Task46's labels. In particular: slot 12 = SearchingPartyStartACK; slot 17 = ChangePartyMaster; slot 18 = ChangeRoomKind; slot 19 = UnRegistPartyACK; slot 20 = RemakeParty; slot 21 = SearchingPartyFailed; slot 22 unresolved; slot 23 = SearchingMatchStop; slot 29 = GetPartyIDFailed. Do not use the earlier Task45/Task46 assignments for these entries.

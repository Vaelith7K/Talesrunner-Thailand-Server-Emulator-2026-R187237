# Task48 — R187237 GuildMatch Callback Slot Reconciliation (PE .pdata-Verified)

## Purpose

This report supersedes the callback slot labels in Task45 and Task46 where they conflict. The earlier reports inferred several labels from pointer adjacency and incomplete cross-references. This pass maps pointer entries against actual PE runtime-function boundaries in `.pdata`, then checks RIP-relative diagnostic references inside the corresponding function ranges. Entries without a normal `.pdata` function record are explicitly treated as fragments/thunks or unresolved rather than forced into a guessed function boundary.

## Input identity

- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- PE: AMD64 / PE32+, ImageBase `0x140000000`
- Pointer sequence start: file offset `0x1DC8E88`, VA `0x141DC9A88`

## Corrected slot map

Slot numbers are zero-based 8-byte positions in the observed pointer sequence. They are not network opcode IDs. The slot owner and dispatch mechanism remain unproven.

| Slot | Function pointer | Verified diagnostic / status |
|---:|---:|---|
| 0 | `0x141522CD0` | GetGuildInfo success callback; see Task43/Task47 |
| 1 | `0x141522E10` | GetGuildInfo failure callback |
| 2 | `0x141522E40` | Additional GuildMatch callback; no stable diagnostic assigned here |
| 3 | `0x141522FB0` | GetLatestInfo failure callback |
| 4 | `0x141522FE0` | Additional GuildMatch callback |
| 5 | `0x1415230D0` | Additional GuildMatch callback |
| 6 | `0x1415231B0` | MyGuildRankInfo failure callback |
| 7 | `0x141523270` | `onRecvGuildMatchNextOfficialGameInfo` / `requestGuildMatchGetGuildInfo` diagnostic |
| 8 | `0x141523320` | `onRecvGuildMatchNextOfficialGameInfo` / `requestGuildMatchGetGuildInfo` diagnostic |
| 9 | `0x1415233D0` | Not identified |
| 10 | `0x1400261B0` | Shared/common function pointer, not identified as GuildMatch-specific |
| 11 | `0x141523400` | `CTRNetEventHandler::eGuildMatchAction_[%d]` diagnostic |
| 12 | `0x141524160` | `onRecvGuildMatchSearchingPartyStartACK` |
| 13 | `0x141524400` | Not identified |
| 14 | `0x141523410` | `onRecvGuildMatchActionFailed` |
| 15 | `0x141523420` | `onRecvGuildMatchRegistMatchOK` |
| 16 | `0x141523A60` | `onRecvGuildMatchMyPartyInfoFailed` |
| 17 | `0x141523C50` | `onRecvGuildMatchChangePartyMaster` |
| 18 | `0x141523E50` | `!!!!ChangeRoomKind!!!!: roomKind=%d` |
| 19 | `0x141524000` | `onRecvGuildMatchUnRegistPartyACK` |
| 20 | `0x141523DD0` | `!!!!RemakeParty!!!!: roomKind=%d` |
| 21 | `0x141524300` | `onRecvGuildMatchSearchingPartyFailed` diagnostic thunk/fragment |
| 22 | `0x141524260` | No direct diagnostic identified; leave unresolved |
| 23 | `0x141524320` | `onRecvGuildMatchSearchingMatchStop` |
| 24 | `0x1415240D0` | Not identified |
| 25 | `0x1415237E0` | `onRecvGuildMatchActionNotify` |
| 29 | `0x141523BC0` | `onRecvGuildMatchGetPartyIDFailed` |

Other slots in the observed sequence were not exhaustively semantically named in this reconciliation.

## Corrections to Task45 and Task46

The following earlier assignments were wrong and must not be reused:

1. Task46 assigned `ChangeRoomKind` to slot 20. Correct: slot 18 / `0x141523E50`.
2. Task46 assigned `RemakeParty` to slot 19. Correct: slot 20 / `0x141523DD0`.
3. Task46 assigned `UnRegistPartyACK` to slot 12. Correct: slot 19 / `0x141524000`.
4. Task46 assigned `SearchingPartyStartACK` to slot 22. Correct: slot 12 / `0x141524160`. Slot 22 remains unidentified.
5. Task45 assigned `ChangePartyMaster` to `0x141523E50`. Correct: slot 17 / `0x141523C50`.
6. Task45 assigned `GetPartyIDFailed` to `0x141523C50`. Correct: slot 29 / `0x141523BC0`.
7. Task45 assigned `ChangeRoomKind` to `0x1415240D0`. Correct: slot 18 / `0x141523E50`; slot 24 / `0x1415240D0` remains unidentified.
8. Task45's SearchingPartyStartACK / SearchingMatchStop assignments were shifted. Correct: slot 12 is SearchingPartyStartACK; slot 23 is SearchingMatchStop; slot 21 is SearchingPartyFailed; slot 22 has no direct diagnostic identified.

## Method

- Parsed the PE `.pdata` runtime-function records and matched pointer addresses to function ranges where a matching range exists.
- Disassembled the actual function ranges and resolved RIP-relative diagnostic references to strings.
- For entries without a normal `.pdata` start record (including some short diagnostic thunks/fragments), used the pointer target's own disassembly only to identify an explicit diagnostic string; did not infer a full function boundary.
- Kept unresolved entries unresolved.

## Implications for the GuildMatch investigation

- The callback pointer sequence is a useful way to find client-side GuildMatch event handlers, but slot order is not an opcode map.
- The GetGuildInfo callback at slot 0 remains the correct success-callback candidate.
- Task47's 72-byte record-consumer observations are independent of these slot-label corrections and remain unchanged.
- No evidence from this slot reconciliation establishes ACK646's wire body or the routine that constructs the 72-byte vector.

## Engineering decision

Keep ACK646 serialization unchanged. Keep raw80 fail-closed and ACK1991 withheld. Do not implement a slot-to-opcode mapping from pointer order or diagnostic strings.

## Validation limits

Static PE metadata parsing, disassembly, and string cross-references only. No server source changed. No C# build, automated test, packet capture, or live client acceptance test is claimed.


## Follow-up interface evidence (Task49)

Task49 subsequently showed that slots 12, 22, and 23 all perform an RTTI-based cast from `CTRGameRoomUIBase` to `CGuildMatchRecvInterface` and then call interface vtable byte offsets `+0x18`, `+0x20`, and `+0x28`, respectively. This does not change the corrected slot labels above. Slot 22 remains semantically unnamed because no diagnostic string or registration mapping identifies its event name. See [Task49](../Task49/Task49_R187237_GuildMatch_RecvInterface_RTTI_Dispatch.md).

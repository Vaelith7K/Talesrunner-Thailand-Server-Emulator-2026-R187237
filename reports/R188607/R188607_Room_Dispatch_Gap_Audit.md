# R188607 Room Dispatch Gap Audit

Date: 2026-12-13  
Branch: `work/r187237-room-inner-opcode-compat`

## Scope

Compared the RoomServer R188607 inner-opcode translator, the RoomServer `RoomOpcodes` enum, and the receive switch in `RoomServer/RoomServer/AgentServer.cs`.

This is a source-level routing audit only. It does not prove live Client use of every opcode.

## Confirmed findings

The translator contains exact-name mappings for the following seven request opcodes, but the receive switch has no corresponding dispatch case:

| Client wire | Legacy logical | Opcode | Status |
|---:|---:|---|---|
| 1723 | 591 | `eRoom_SELECT_RANDOM_INSTANCE_TEAM_REQ` | No handler route |
| 513 | 1171 | `eRoom_SIEGE_MODE_BASE_CHANGED_REQ` | No handler route |
| 1628 | 1657 | `eRoom_IN_GAME_PORTAL_ACTIVE_REQ` | No handler route |
| 1322 | 787 | `eRoom_IN_GAME_PORTAL_ENTER_REQ` | No handler route |
| 2198 | 2203 | `eRoom_Runlympic_RACE_END_REQ` | No handler route |
| 2257 | 2262 | `eRoom_ROUND_START_REQ` | No handler route |
| 2260 | 2265 | `eRoom_ROUND_ALIVE_REQ` | No handler route |

The previous RoomServer switch had no `default` branch, so a successfully translated but unsupported opcode could be silently discarded. A default warning is now emitted with profile, user, room, logical opcode, enum name, packet length, and remaining bytes. The log intentionally omits packet contents.

The following request was also checked:

- R188607 `eServer_USE_ITEM_BY_BUTTON_REQ`: wire 2064 -> logical 1121.
- The active Agent receive dispatch has no dedicated handler for logical 1121.
- The comparison R186937 server source also has no `USE_ITEM_BY_BUTTON` receive case or corresponding `ItemHandle` method. This is not evidence of a newly introduced R188607 regression.
- A stale `LobbyUnhandledHandle` case for logical 771 incorrectly sent `USE_ITEM_BY_BUTTON_ACK`. Logical 771 is `eServer_NEW_ATTENDANCE_RECV_REWARD_REQ`, already consumed by `PackedAckMap` before `LobbyUnhandledHandle`; the stale branch was unreachable in the current receive order and has been removed. No handler or guessed ACK was added for logical 1121.

## Changes

- `RoomServer/RoomServer/AgentServer.cs`: add fail-closed diagnostic logging for translated Room opcodes without a dispatch case; no state mutation or synthetic ACK.
- `AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs`: remove the stale logical-771 use-item stub.
- `tools/tests/r188607_protocol_profile_acceptance.js`: add static guards for the seven known Room dispatch gaps, diagnostic visibility, and the 771-vs-1121 opcode distinction.

## Not changed

No speculative Room handlers, packet layouts, ACK serializers, or database writes were added. The seven missing Room handlers and the Use Item by Button handler require Client packet-layout/behavior evidence before implementation.

## Verification boundary

- Source-level mapping/dispatch comparison completed.
- Static acceptance assertions were updated but have not yet been executed in the user's local checkout.
- No Release build or live Client test was run for this change set.

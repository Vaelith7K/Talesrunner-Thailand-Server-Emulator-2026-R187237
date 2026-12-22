# Task 20 — Guild Match protocol boundary findings

## Scope

Continue the R187237 Friendly War / Guild War preparation-room investigation on branch `work/r187237-room-inner-opcode-compat`. This task is read-only research and does not change packet dispatch, opcode mappings, serializers, or gameplay behavior.

## New source findings

### 1. The legacy guild-info serializer is a different protocol

The active branch's `eGuildProtocol.cs` defines:
- `GET_GUILD_INFO_REQ = 573` as an inner operation under `eServer_GUILD_OPERATION_REQ`.
- `GET_GUILD_INFO_ACK = 50` as the corresponding legacy inner ACK.

The legacy `GuildInFoACK` serializer writes outer `eServer_GUILD_OPERATION_REQ`, inner `GET_GUILD_INFO_ACK`, then a variable-length guild record (guild number, member counts, level, kind, names, message, experience, points and skill records).

This is not the standalone R187237 outer opcode pair:
- 1642 `eServer_GUILDMATCH_GET_GUILD_INFO_REQ`
- 646 `eServer_GUILDMATCH_GET_GUILD_INFO_ACK`, CSV descriptor `b4 b4`
- 1518 `eServer_GUILDMATCH_GET_GUILD_INFO_FAILED_ACK`, CSV descriptor `b2 b2`

Therefore the existing `GuildInFoACK` cannot be reused as the response to 1642. The descriptor establishes field widths only; it does not establish field meanings or values.

### 2. Opcode 1306 is intercepted before the legacy dispatcher

In `ClientConnection.HandleReceived`, raw wire 1306 is intercepted before `switch ((Opcodes)num)` because the same numeric value collides with an R186632 TalesKnight logical opcode. The dedicated handler currently only decodes the eight-byte scalar and records diagnostic mode values 9 (Friendly War) and 4 (Warzone).

The captured client sequence is:
- 1306, body value 9
- 1642, empty body
- 1306, body value 4

No 1459, 1469, or 295 request appears in the capture. The current code therefore has no evidence that the client has reached the legacy search/action/enter-room sequence.

### 3. Cross-repository reference is not sufficient to implement R187237

A separate TalesLand server source has a different raw opcode (1406) named `eServer_GUILDMATCH_PROTOCOL` and consumes it without a response. A separate TRKR server source uses yet another wire ID (913) for the same named protocol. These are different client/version opcode maps. They are useful evidence that this packet can be a protocol selector/notification, but they do not prove R187237's behavior and must not be copied as a runtime mapping or ACK contract.

No public search result located an implementation of the exact R187237 standalone 1642/646/1518 contract.

## Conclusions supported by current evidence

1. The immediate known missing behavior is the unimplemented response to raw 1642; the current handler explicitly sends nothing.
2. The existing legacy guild-info serializer is structurally incompatible with the standalone 646 descriptor.
3. Raw 1306 currently has diagnostic-only behavior, but the evidence does not establish that it requires an ACK or should directly invoke `Handle_PickGuildForMatch`.
4. The legacy preparation-room path is already present behind logical opcodes 1216, 541 and 1492. Their R187237 candidate wires (1459, 1469 and 295) remain unobserved in the supplied runtime capture and their request bodies remain unverified.

## Implementation gate

Do not:
- synthesize 646/1518 field values from the two width descriptors;
- reuse `GuildInFoACK` for 646;
- map raw 1306 directly to a legacy search handler;
- approve 1459/1469/295 before observing their bodies and matching them to legacy parser requirements.

To implement the 1642 response safely, obtain one authoritative R187237 response capture from a functioning compatible server, or establish the exact client-side response parser/field semantics from the R187237 client binary. The needed evidence is the decrypted 646 or 1518 response frame, including body bytes and sequence byte. Once the field meanings are established, implement a dedicated standalone serializer and acceptance test; do not route it through the legacy guild-operation envelope.

## Current branch state

- Branch: `work/r187237-room-inner-opcode-compat`
- Parent before this report: `f540ff60a89015ad98a49de755f62330e02878be`
- No runtime code changed in this task.
- No build or CI success is claimed.

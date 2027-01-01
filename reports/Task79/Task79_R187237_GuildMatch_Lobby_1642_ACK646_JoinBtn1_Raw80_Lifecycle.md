# Task79 — GuildMatch Lobby showDialog → GET_GUILD_INFO → JoinBtn1 Raw80 callback

## Scope

Connect the Client's raw 1642 GuildMatch GET_GUILD_INFO request to the Raw80 sender found in Task77. Recover the ACK646 parser/callback contract and determine what this proves—and does not prove—about room creation timing.

Client binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
Image base: `0x140000000`

## Executive findings

1. The function `0x141029F50–0x14102A8D1` is positively attributed by its embedded string to `CTRGuildMatchLobbyUI::showDialog`.
2. During that function, the Client registers callback function `0x14102BB10` against the GUI control ID `JoinBtn1` (string VA `0x141D673A0`). That callback is the same function traced in Task77; it loads `lobby\\Lobby_GuildJoinGuide.gui` and can call the standalone Raw80 helper.
3. The same `showDialog` function logs `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo` and conditionally sends raw opcode 1642 through helper `0x14068E200`.
4. Therefore the 1642 request and JoinBtn1→Raw80 callback are parts of the same GuildMatch Lobby UI setup. The 1642 send happens during dialog setup; the Raw80 callback is registered for later UI activation.
5. ACK646 is not merely two fixed Int32 values when its second field is nonzero. The Client parser reads two Int32 fields, treats the second as a record count, parses that many variable records (72-byte in-memory stride), builds a vector, and invokes the success callback. The CSV's `b4 b4` reflects the two leading fixed-width fields, not the whole conditional body.
6. The current Server serializer sends the two Int32 fields `matchType, 0`, which is the empty-record-list shape. This matches the Client parser's zero-count path, but does not supply any GuildMatch list records.
7. The binary does **not** prove whether the user clicks JoinBtn1 before or after the 1642 ACK arrives, nor whether the server has already placed the account into a RoomServer room at that point. UI context is proven; precise network/room timing is not.
8. The Server's `TryCreateWaitingRoom` side effect after ACK646 is not demanded by the observed Client packet contract. It may be an intentional server policy to emulate missing newer behavior, but it remains a Server-side design choice rather than a proven Client protocol requirement. No change is made in this task.

## 1. Parent function: CTRGuildMatchLobbyUI::showDialog

Runtime-function metadata in PE `.pdata` places `0x14102A6CB` inside function range:

- Start: `0x141029F50`
- End: `0x14102A8D1`

The function references the literal string:

- `0x141D67360` → `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo`

### Raw1642 request

At `0x14102A6AE`, the function logs the request string above.

It then checks:

- `[r14+0x5618]` against `r15`
- if they differ, it calls `0x14068E200` at `0x14102A6CB`

The helper `0x14068E200` constructs a packet whose first and only fixed field is raw opcode `0x066A = 1642`, then submits it through the generic send helper. No request body is appended.

The R187237 manifest independently identifies:

- `1642,eServer_GUILDMATCH_GET_GUILD_INFO_REQ`

This confirms that raw1642 is sent as part of the GuildMatch Lobby dialog setup, not from a RoomServer room handler.

## 2. JoinBtn1 callback registration

Earlier in the same `showDialog` function:

- `0x14102A433` loads the GUI control ID string at `0x141D673A0`.
- The string table identifies that address as `JoinBtn1`.
- `0x14102A495` loads callback function address `0x14102BB10`.
- `0x14102A4CC` passes the callback object to `0x1415E1B10` for registration.

Function `0x14102BB10` is the exact Task77 Raw80 caller:

- It loads `lobby\\Lobby_GuildJoinGuide.gui`.
- It checks Lobby/UI state.
- It obtains the GuildMatch subobject.
- It calls helper `0x14141B4D0`, which constructs standalone Raw80 + Int32 EDX.
- One branch passes EDX=79 and R8D=81; Task74 proved EDX is the Raw80 body value and R8D is a separate condition-table key.

Thus the Raw80 sender is not just near the Lobby code by address. It is registered as the callback for the `JoinBtn1` control in the GuildMatch Lobby dialog.

### Ordering boundary

Within `showDialog`, JoinBtn1's callback is registered before the function's conditional raw1642 send. This is setup order only. It does not mean Raw80 is sent immediately after 1642: the Raw80 helper runs when the registered UI callback is activated.

The static binary does not establish whether the server's ACK646 has arrived by then. Do not infer a strict request → ACK → click ordering from registration order alone.

## 3. ACK646 Client parser contract

The Client parser is function `0x140722AF0–0x140722DA5`.

It performs these operations:

1. Reads a 4-byte leading field at `0x140722B22` (temporary `[rbp-0x41]`).
2. Reads a 4-byte count at `0x140722B39` (temporary `[rbp-0x61]`).
3. If the count is nonzero, loops over that many records starting at `0x140722B60`.
4. Parses each record's fixed fields and variable string data; the in-memory record stride used by the callback vector is `0x48` (72 bytes).
5. Builds a vector of parsed records.
6. Invokes `CTRNetEventHandler` vtable slot `+0x1BD8` at `0x140722D6F`.

The `CTRNetEventHandler` vtable at `0x141DC7EB0` resolves:

- `+0x1BD8` → `0x141522CD0` success callback.
- `+0x1BE0` → `0x141522E10` failure callback.

### Success callback

Function `0x141522CD0` logs the literal:

- `eServer_GUILDMATCH_GET_GUILD_INFO_ACK onRecvGuildMatchGetGuildInfo (%d)(%d)`

It computes the vector count from the begin/end pointers using a 72-byte record stride, calls Lobby UI update helper `0x14102B530` with the leading 32-bit field, then processes each returned record. The callback branches on each record's field at offset `+0x38` and invokes Lobby UI update functions including `0x14102C170`, `0x14102C850`, and `0x14102D3C0`.

### Failure callback

Function `0x141522E10` logs:

- `CTRNetEventHandler::onRecvGuildMatchGetGuildInfoFailed`

It reads two 16-bit values for its failure reporting path.

### Manifest cross-check

R187237 opcode manifest:

- `646,eServer_GUILDMATCH_GET_GUILD_INFO_ACK,b4 b4`
- `1642,eServer_GUILDMATCH_GET_GUILD_INFO_REQ`

The two `b4` entries match the two leading 4-byte fields. The parser then conditionally reads the count-dependent records. A zero count consumes no record payload.

## 4. Server behavior at this Task79 snapshot (superseded by Task82)

Current Server implementation in `GuildMatchR187237Handle.Handle_GetGuildInfoRequest`:

- validates raw1642 has an empty request body,
- sends raw ACK646 with two Int32 values: `matchType` and `0`,
- after the ACK write is submitted, calls `TryCreateWaitingRoom`.

### What is compatible

The two-Int32 ACK body is a structurally valid zero-record response according to the Client parser: the first field is delivered to the Lobby callback, and the second field is recordCount=0.

### What remains unproven

- Whether first field should be mode 4/9, a result code, or another value is not established by this task.
- Whether the Lobby should receive a nonempty GuildMatch record list is not established.
- Whether the server should create a RoomKind79 waiting room as a side effect of GET_GUILD_INFO_REQ is not established by the Client request/ACK path.
- Whether JoinBtn1 Raw80 fires before or after the server's room-creation operation is not established.

Do not change the Server's room-creation behavior solely from this evidence. Keep it marked as a Server policy that requires separate validation.

Task82 subsequently traced ACK1991 success to the Client's raw448 MAKE_ROOM_REQ and removed the server-side TryCreateWaitingRoom side effect from raw1642. The behavior described in this section is historical, not the current branch behavior.

## 5. Corrected room-timing conclusion

Task77's Lobby UI attribution remains valid. Its earlier wording suggesting a proven pre-room timing was too strong and has been corrected.

The supported conclusion is:

- Raw80 is a JoinBtn1 callback in the GuildMatch Lobby UI.
- The same dialog setup sends raw1642 GET_GUILD_INFO_REQ.
- The Client parser handles ACK646 as a result/count plus optional GuildMatch records.
- The exact time when the user activates JoinBtn1 relative to ACK646 and RoomServer room entry is still unresolved.

Accordingly, the Server Raw80 handler should keep room state diagnostic-only. This is a conservative protocol boundary, not a claim that Raw80 always arrives before room entry.

## 6. Next work

1. Trace the server RoomServer create/join lifecycle started by `TryCreateWaitingRoom` and determine whether it can complete before the user can activate JoinBtn1.
2. Trace the ACK646 success callback's Lobby state transitions and identify whether it enables/disables JoinBtn1.
3. Recover the semantic meaning of the ACK646 leading Int32 and the 72-byte record layout.
4. Trace the JoinBtn1 callback's runtime fields `[r14+0x5618]`, `[rdi+0x5430]`, `[rdi+0x55EC]`, and `[rdi+0x55D8]` against ACK646 state and room-entry state.
5. Only then decide whether the Server's RoomKind79 creation belongs on raw1642, on Raw80, or on a distinct request.

## Verification and limits

- Resolved `0x141029F50–0x14102A8D1` as the parent function using PE runtime-function metadata.
- Verified the parent function's embedded `CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo` string.
- Verified `JoinBtn1` control ID and callback registration to `0x14102BB10`.
- Verified helper `0x14068E200` writes raw opcode 1642 with an empty body.
- Disassembled ACK646 parser `0x140722AF0–0x140722DA5`, success callback `0x141522CD0`, and failure callback `0x141522E10`.
- Resolved success/failure vtable slots `+0x1BD8` and `+0x1BE0`.
- Cross-checked opcode names/body descriptors against `csv/trgame_unpacked_opcode.csv`.
- No Server code change, C# build, full Node acceptance run, or live Client test is claimed.

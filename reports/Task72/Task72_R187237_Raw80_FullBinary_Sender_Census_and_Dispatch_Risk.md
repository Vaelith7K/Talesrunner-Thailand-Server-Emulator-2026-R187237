# Task72 — R187237 Raw80 full-binary sender census and dispatch risk

**Client binary:** `trgame_unpacked.exe`  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive finding

A full disassembly scan of the uploaded binary found exactly three direct immediate writes of UInt16 opcode `0x0050` in executable code. All three known construction paths have caller contexts outside a positively identified GuildMatch UI action:

1. Farm Point compound packet path.
2. Myroom dialog close path.
3. Guild Farm / room-kind condition path.

The third path writes a 4-byte value from its caller into the Raw80 body; one inspected caller passes `79` and `81` as the helper's room-kind/context arguments. The helper contains Guild Farm entry-condition diagnostics.

This does **not** prove that no dynamic/table-driven GuildMatch sender exists. It does prove that the three previously identified direct Raw80 senders must not be treated as one homogeneous empty-body GuildMatch request.

A second important finding is that current Server dispatch intercepts every logged-in raw wire 80 before the legacy enum switch. In the R186632 enum, logical opcode 80 is `eServer_GET_AVATAR_ITEMS_REQ`. The explicit raw-wire interception is understandable because of this collision, but it makes correct R187237 request-context classification essential. Do not remove the interception or route by body length alone until the connection/namespace and sender mapping are proven.

## 1. Binary-wide immediate-write census

The complete executable disassembly was generated from the uploaded binary and searched for direct instructions of the form:

```asm
mov WORD PTR [...], 0x50
```

Exactly three matches were found:

| Instruction VA | Sender function | Body after opcode |
|---|---|---|
| `0x1406B4B2A` | `0x1406B4890` | No body bytes in this construction block; packet buffer also contains preceding opcode 1192 |
| `0x1406C19C3` | `0x1406C1600` | UInt16 string length + string bytes |
| `0x14141B8CD` | `0x14141B4D0` | Int32 copied from the caller's `edx` |

**Scope limitation:** this is exhaustive only for the direct immediate-store instruction encoding above. It does not exclude opcode 80 being emitted through a variable register, a lookup table, a generic packet builder, or another indirect construction path.

## 2. Sender context details

### 2.1 Farm Point compound packet — `0x1406B4890`

Caller: `0x1411A63ED`, inside `0x1411A6140–0x1411A66E9`.

The caller function references Farm Point failure diagnostics, including `FAILED_BUY_FARM_POINT_CREATE_FARM` and `FAILED_BUY_FARM_POINT`. The packet construction writes opcode 1192 (`eServer_FARM_REQ`) before opcode 80 and submits the shared buffer once.

This is a Farm Point-related construction, not positive evidence of the GuildMatch GetPartyID sender. Because opcode 1192 precedes 80 in the same buffer, do not assume this construction reaches the Server's top-level `wire == 80` branch as a standalone frame.

### 2.2 Myroom close — `0x1406C1600`

Caller: `0x1411B2176`, inside `0x1411B1F70–0x1411B21E4`.

The caller contains the diagnostic string `CTRMyroomDlg::close`. The sender writes opcode 80 followed by a UInt16 string length and the string bytes.

This is a distinct body contract from both the empty-body and Int32-body constructions. The network endpoint/namespace used by this call has not yet been proven to be the same endpoint that receives GuildMatch GetPartyID.

### 2.3 Guild Farm / room-kind condition helper — `0x14141B4D0`

The function writes opcode 80 and then writes the saved incoming `edx` as a 4-byte body field. Its diagnostics include:

- `MSG_ENTER_GUILD_FARM_NEED_CONDITION`
- `MSG_NOT_USE_CHARACTER_ROOMKIND`

Inspected caller sites:

| Caller | Values passed to helper |
|---|---|
| `0x140164287` | `edx=[rbx+0x08]`, `r8d=[rbx+0x04]`, `r9b=[rbx+0x10]` |
| `0x1401672F4` | `edx=[rbx+0x08]`, `r8d=[rbx+0x04]`, `r9b=[rbx+0x10]` |
| `0x141028FF9` | `edx=[r14+0x58]`, `r8d=[r14+0x5C]`, `r9b=1` |
| `0x14102BD4E` | `edx=79`, `r8d=81`, `r9b=1` |

The hardcoded caller proves the transmitted Raw80 body field is 79 in that call. The helper is associated with Guild Farm entry-condition diagnostics, but the exact semantic meaning of both integer arguments and the destination socket still need confirmation. In particular, do not infer from the value 79 alone that this is the GuildMatch waiting-room request: Server source uses RoomKindID 79 for its GuildMatch waiting-room implementation, while the Client call path is associated with Guild Farm condition handling. This discrepancy requires a protocol/endpoint-level explanation.

## 3. Current Server raw-wire dispatch behavior

Current source inspected:

`AgentServer/AgentServer.Network.Connection/ClientConnection.cs`, `HandleReceived`.

Observed order:

1. Decrypt frame when logged in.
2. Read raw `wire` opcode.
3. Resolve `Profile.Rx.Resolve(wire)` to logical `num`.
4. Record RX diagnostics.
5. Handle special packed-room envelope.
6. If `wire == 80` and logged in, call `GuildMatchR187237Handle.Handle_GetPartyIdRequest` and immediately return.
7. Only after that does the ordinary `switch ((Opcodes)num)` run.

Current R186632 enum source:

`AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs`

- Logical enum value 80 is `eServer_GET_AVATAR_ITEMS_REQ`.
- GuildMatch logical values in the old enum are separately assigned, including GET_PARTY_ID_REQ=798 and GET_PARTY_ID_ACK=706.

Thus the raw 80 branch intentionally protects the old enum switch from a numeric collision. However, the branch is unconditional for every logged-in top-level raw 80 frame; it does not distinguish the Farm/Myroom/GuildFarm caller contexts.

Current `Handle_GetPartyIdRequest` then checks that the account is already in a room and that the room is kind 79 with positive `GuildMatchRoomID`. It does not parse the observed body. Every other context is logged and withheld.

## 4. Risk assessment

The current code may be correct if all top-level raw-80 frames arriving on the AgentServer connection are semantically GuildMatch GetPartyID requests, and the other observed senders target different server endpoints or are embedded inside another packet protocol.

That crucial endpoint/namespace premise is not yet proven.

If the Guild Farm sender reaches the same AgentServer top-level receive path, the current unconditional raw-80 interception will consume it as a GuildMatch request. Since the handler withholds ACK1991 unless the account is already in a valid RoomKindID 79 room, a legitimate Guild Farm operation could stall. The Myroom close sender presents a second possible namespace collision.

Conversely, blindly allowing raw 80 to fall through is unsafe because it can reach the legacy enum value 80 (`GET_AVATAR_ITEMS_REQ`). Body-length routing alone is also unsafe: the Client has multiple body shapes and one of them is a 4-byte integer.

**Decision:** no dispatch code change in Task72. The connection/endpoint identity must be proven before changing the raw-80 route.

## 5. Relation to Task70 and Task71

Task70 still proves that MyPartyInfo and ACK1991 write the same Client Network Manager qword at `+0x9450`, and that the MyPartyInfo qword is a 64-bit GuildMatch UI map key.

Task71 still establishes the existing Server candidate:

```text
(1UL << 32) | (uint)room.GuildMatchRoomID
```

Those findings identify a strong PartyID value candidate, but they do not identify which top-level raw-80 sender is the request that should receive ACK1991.

## 6. Next work

1. Determine the exact connection/socket object passed to `0x1406705A0` by each of the three Raw80 senders.
2. Identify the Client network endpoint used by the ACK1991 parser and compare it with those senders.
3. Inspect all callers of `0x14141B4D0` and identify which UI flow produces each caller.
4. Search for dynamic/table-driven packet construction of raw 80 beyond the three direct immediate stores.
5. Find a GuildMatch UI action that reaches a top-level Raw80 send, if one exists.
6. Only after the namespace and request body are proven, refine Server dispatch and ACK1991 behavior. Keep legacy logical opcode 80 protected.


## 7. Additional caller attribution and separation from the MyPartyInfo callback

A follow-up inspection of caller `0x14102BD4E` found a RIP-relative reference to the UI asset string:

```text
lobby\\Lobby_GuildJoinGuide.gui
```

The same caller passes `edx=79`, `r8d=81`, and `r9b=1` to `0x14141B4D0`. Together with the helper's Guild Farm entry-condition diagnostics, this strengthens the classification of this particular call path as a Guild/Guild-Farm join-guide or room-kind condition flow. It still does not identify the request as a GuildMatch GetPartyID operation; the semantic roles of 79 and 81 and the network endpoint remain open.

Separately, Task70's MyPartyInfo success callback at `0x141562410` is corroborated by the Client string table entry `CTRNetPlayManager::onRecvGuildMatchMyPartyInfoOK`. That callback calls `0x14141BB20` to update the GuildMatch party-info model. This confirms the MyPartyInfo callback attribution used by Task70. It does **not** establish that Raw80 helper `0x14141B4D0` is called by that callback or is exclusively GuildMatch; the Raw80 helper has its own caller set and Guild Farm diagnostics.


## Verification

- Uploaded binary SHA-256 checked in this task.
- Full executable disassembly scanned for direct immediate UInt16 writes of `0x0050`; exactly three matches found.
- Caller code around the three sender functions inspected.
- Current AgentServer raw dispatch and old opcode enum inspected.
- No source code behavior changed in this task.
- No C# build, Node tests, CI success, or live Client test is claimed.

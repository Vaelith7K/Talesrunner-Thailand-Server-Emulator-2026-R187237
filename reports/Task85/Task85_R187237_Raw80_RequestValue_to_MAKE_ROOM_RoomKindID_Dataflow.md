# Task85 — Raw80 request value 79 is serialized as MAKE_ROOM_REQ RoomKindID

## Scope

Revisit the remaining Task82/Task83 uncertainty about whether Raw80's saved request value becomes the RoomKindID in the subsequent Client MAKE_ROOM_REQ. Trace the value through the ACK1991 success callback, MakeRoom wrapper, descriptor constructor, serializer, and Server parser.

Client binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`.

## Executive findings

1. In the ACK1991 success continuation, the saved Raw80 request value at callback object `[rbp+0x24]` is passed as R9D to MakeRoom wrapper `0x140697620`.
2. The wrapper forwards R9D into descriptor constructor `0x140280230`. The constructor stores R9D as the first Int32 field of its local descriptor.
3. The MakeRoom wrapper later loads that descriptor Int32 into R8D and passes it to serializer `0x141866F10`.
4. The serializer stores this R8D value into its body object at offset `+0x58`.
5. The body writer `0x141867AD0` writes the Int32 at body-object offset `+0x58` to the packet after the four-Int32 header and three strings. The Server parser reads the corresponding field as `RoomKindID`.
6. Therefore, for the JoinBtn1 branch where Raw80 body EDX=79, the subsequent MAKE_ROOM_REQ serializes RoomKindID=79. Task82/83's earlier caution that the exact RoomKindID had not yet been proven is superseded by this direct dataflow.
7. The separate condition-table key 81 is not the serialized RoomKindID. It is used in the Client's configuration/condition path.
8. This does not solve ACK1991's pre-room PartyID source. The qword in manager +0x9450 remains independent from the RoomKindID field.

## 1. Raw80 caller inputs

Task74 established that the standalone Raw80 helper writes EDX as the four-byte request body and uses R8D as a separate condition-table key.

For the GuildMatch Lobby JoinBtn1 caller:
- EDX = 79 → Raw80 Int32 body.
- R8D = 81 → separate condition-table key.
- R9B = 1 → helper flag.

Task79 tied this callback to the JoinBtn1 control registered by `CTRGuildMatchLobbyUI::showDialog`.

## 2. ACK1991 success callback forwards the saved request value

Success callback: `0x141523A70`.

In the continuation:
- `0x141523B3B` loads the separate saved condition key from `[rbp+0x28]` and calls configuration helper `0x140CA7D60`.
- `0x141523B43` loads the saved Raw80 request value from `[rbp+0x24]` and calls `0x140CA8300` as a separate configuration lookup argument.
- `0x141523B54` loads the same `[rbp+0x24]` value into R9D.
- `0x141523B61` passes the manager's `+0x5608` string address in RDX.
- `0x141523B58` passes the callback's local string address in R8.
- `0x141523B85` calls `0x140697620`.

The two saved values are therefore not interchangeable: `[rbp+0x24]` is the Raw80 request value, while `[rbp+0x28]` is the separate condition/config key.

## 3. MakeRoom wrapper and descriptor construction

### Wrapper 0x140697620

The wrapper:
- preserves the manager/context in RBX;
- copies the caller's stack arguments into local argument slots;
- calls `0x140280230` to construct a local MakeRoom descriptor;
- passes that descriptor to `0x1406976C0`.

RDX, R8, and R9 from the ACK callback remain the constructor's first three non-destination arguments. In particular, R9D carries the saved Raw80 request value.

### Constructor 0x140280230

The constructor receives:
- RCX = destination descriptor;
- RDX = first string source (manager +0x5608);
- R8 = second string source (callback local string);
- R9D = saved Raw80 request value.

At `0x1402802EB`, it stores EBP (copied from R9D at function entry) into the descriptor's first DWORD `[descriptor+0]`.

Thus the request value 79 is preserved as an Int32 descriptor field; it is not replaced by a lookup result or the condition key 81.

## 4. Descriptor value reaches the serializer

In `0x1406976C0`, the descriptor pointer is retained in R15.

At the serializer call setup:
- `0x1406978A1`: loads `[r15]` into R8D.
- `0x1406978A4`: loads `[r15+4]` into R9D.
- `0x1406978AC`: calls `0x141866F10`.

Since the constructor stored the original callback R9D at `[descriptor+0]`, the serializer receives the exact saved Raw80 request value as R8D.

## 5. Serializer maps the value to the RoomKindID body field

Serializer: `0x141866F10`.

At entry:
- `0x141866F46`: copies R8D into ESI.
- `0x141866FA1` and adjacent stores build the local body object.
- The local body object passed to `0x141867AD0` begins at the serializer's `[rsp+0x30]`.
- From the serializer's stack frame, `[rbp-0x51]` aliases local body-object offset `+0x58`.
- `0x141866FA1` stores ESI (the original Raw80 request value) at that location.

This is a direct field-level mapping: saved Raw80 EDX → constructor R9D → descriptor DWORD[0] → serializer R8D → body-object DWORD[+0x58].

## 6. Body writer and Server parser agreement

Body writer: `0x141867AD0`.

At `0x141867BF1`, it reads DWORD `[bodyObject+0x58]` and writes exactly four bytes to the packet stream.

The preceding writes in this writer emit:
1. Four leading Int32 fields.
2. Three separate length-prefixed strings.

The Server parser in `GameRoomHandle.ReadCreateRoomRequest` consumes:
1. Four Int32 header fields (skipping the first three and retaining the fourth as MapNum).
2. Three distinct strings (room name, auxiliary string, password).
3. The next Int32 as `RoomKindID`.

Therefore the DWORD emitted from body-object offset +0x58 is the RoomKindID field read by the Server.

For the JoinBtn1 branch:
- Raw80 body value = 79.
- The subsequent MAKE_ROOM_REQ RoomKindID = 79.

The Server's existing `num3 == 79` branch is therefore aligned with this observed Client path.

## 7. Correction to Task82/Task83 boundary

Task82/Task83 correctly established that:
- ACK1991 success is followed by raw448 MAKE_ROOM_REQ.
- The new RoomServer GuildMatchRoomID is allocated only after MAKE_ROOM_REQ reaches RoomServer.
- The ACK1991 PartyID qword is not directly copied into the MakeRoom body.

However, the earlier statement that the exact RoomKindID value had not been proven is now superseded for the JoinBtn1 EDX=79 path. The request value itself is propagated into the MakeRoom RoomKindID field.

This does not prove that every Raw80 caller always supplies 79. Other callers pass runtime EDX values; their request values must be evaluated per caller before generalizing.

## 8. Server impact

No production source change is required for this finding:
- The Server already parses RoomKindID from the correct post-string field.
- The RoomKind79 path already applies the GuildMatch pending guard and forwards the Client-originated MAKE_ROOM_REQ to RoomServer.
- The Task82 removal of premature room creation after raw1642 remains correct.
- ACK1991 remains withheld because its positive pre-room PartyID source is still unknown.
- Do not return the later MyPartyInfo room-derived qword as ACK1991 merely because it is available after room creation.

## 9. Next investigation

1. Trace the manager +0x9450 pre-room identity's first valid value and its owner/lifetime.
2. Determine whether ACK1991 returns an existing GuildMatch party identity, allocates a new party identity, or retrieves a guild-scoped session ID.
3. Trace whether the pre-room PartyID is consumed by the subsequent packed Room operations before MyPartyInfo overwrites the slot.
4. Keep the RoomKind79 MAKE_ROOM path as the authoritative room-creation boundary.

## Verification and limits

- Re-disassembled `0x141523A70`, `0x140697620`, `0x1406976C0`, `0x140280230`, `0x141866F10`, and `0x141867AD0`.
- Verified the saved request value's register/stack dataflow and exact four-byte store.
- Matched the Client body writer's field position to the Server parser's RoomKindID read.
- This is static binary analysis. No C# build, full acceptance suite, or live Client test is claimed.

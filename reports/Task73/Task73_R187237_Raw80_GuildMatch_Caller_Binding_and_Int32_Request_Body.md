# Task73 — R187237 Raw80 GuildMatch caller binding and 4-byte request body

## Scope

Continue Task72 using the uploaded `trgame_unpacked.exe` and the current `work/r187237-room-inner-opcode-compat` source. This task re-evaluates the four direct callers of Client helper `0x14141B4D0`, traces the GuildMatch UI subobject and ACK1991 continuation, and compares the resulting body contract with the current AgentServer handler.

This is a binary/source evidence report. It does not change packet behavior.

## Executive findings

1. **All four known direct callers of `0x14141B4D0` first obtain the same lazily-created subobject through `0x141562010`.** The getter reads/stores the subobject at its parent object's offset `+0x868`, allocating `0xE8` bytes when absent. This is the same GuildMatch UI state object used by the Task70 MyPartyInfo callback path. This materially strengthens the classification of the Raw80 helper as a GuildMatch-manager operation; Task72's Guild Farm wording alone was not enough to classify it.
2. **The helper sends Raw80 followed by exactly one Int32.** It copies the incoming `edx` to `r15d`, writes raw opcode `0x0050`, then writes `r15d` as four bytes. The request is not empty-body.
3. One caller associated with `lobby\\Lobby_GuildJoinGuide.gui` passes `edx=79`, `r8d=81`, `r9b=1`. Other callers pass those first two values from structure fields. These values are preserved separately in the GuildMatch subobject at offsets `+0x24` and `+0x28`.
4. The ACK1991 success callback obtains that same subobject, requires its pending flag, validates the shared Network Manager qword at `+0x9450` as non-sentinel and positive, and then builds a follow-up packed request using the stored values at `+0x24` and `+0x28`. This ties the Raw80 request and ACK1991 continuation to the same GuildMatch UI state machine.
5. **The exact semantic role of the two Int32 values and the correct server room-state precondition are still not fully proven.** The current AgentServer handler ignores the four-byte body and assumes the account must already be in a RoomKind 79 room. That assumption must not be treated as confirmed merely because one caller transmits 79.

## 1. Caller cross-reference

The four direct calls to `0x14141B4D0` are:

| Caller call VA | Getter call VA | Getter result used as helper RCX | Input values |
|---|---|---|---|
| `0x140164287` | `0x14016422F` | `rdi` | `edx=[rbx+0x08]`, `r8d=[rbx+0x04]`, `r9b=[rbx+0x10]` |
| `0x1401672F4` | `0x140167298` | `rsi` | `edx=[rbx+0x08]`, `r8d=[rbx+0x04]`, `r9b=[rbx+0x10]` |
| `0x141028FF9` | `0x141028FA0` | `rbx` | `edx=[r14+0x58]`, `r8d=[r14+0x5C]`, `r9b=1` |
| `0x14102BD4E` | `0x14102BCFB` | `rbx` | `edx=79`, `r8d=81`, `r9b=1` |

Each getter call is `0x141562010`. The getter's disassembly:

- Reads parent object field `[rcx+0x868]`.
- If absent, allocates `0xE8` bytes, initializes the subobject and stores it at `[parent+0x868]`.
- Returns the existing/new subobject.

The same getter is used by the Task70 MyPartyInfo UI callback and the ACK1991 success callback. This is stronger evidence than the helper's diagnostic strings alone: all four direct Raw80 callers are operating through the same GuildMatch manager subobject.

## 2. Raw80 request body construction

At helper entry `0x14141B4D0`:

- `r15d = edx`
- `r14d = r8d`
- `r12d = r9b`

On the successful branch, it records:

- `[subobject+0xA8] = 1` (pending/active state flag)
- `[subobject+0x24] = r15d` (the incoming `edx` value)
- `[subobject+0x28] = r14d` (the incoming `r8d` value)
- `[subobject+0x51] = r12b`

It then builds the packet:

- `0x14141B8CD`: writes UInt16 raw opcode `0x0050`
- `0x14141B8F8`: writes DWORD `r15d` immediately after the opcode
- `0x14141B90F`: submits the packet through `0x1406705A0`

Therefore the directly observed request shape is:

```text
Raw80 frame body:
  Int32 request_value = incoming EDX
```

For the hardcoded GuildJoinGuide caller, the transmitted value is 79. The value 81 is a separate context parameter stored in the subobject; it is not written into the Raw80 body by this helper.

## 3. ACK1991 success continuation

Client success callback `0x141523A70`:

1. Obtains the GuildMatch subobject through `0x141562010`.
2. Requires `[subobject+0xA8] != 0`.
3. Checks the manager-held qword at `[networkManager+0x9450]`:
   - Rejects the global sentinel at `0x14274B328`.
   - Rejects values `<= 0`.
4. Reads the stored request/context values:
   - `[subobject+0x24]` — the Raw80 body Int32.
   - `[subobject+0x28]` — the separate context Int32.
5. Builds a follow-up packed operation using these values and the manager-held PartyID qword, then calls `0x140697620`.

This establishes that ACK1991 is not just an informational reply: it gates a follow-up GuildMatch operation and the qword must be valid before that continuation runs.

## 4. Shared PartyID qword remains independently confirmed

Task70's parser evidence remains unchanged:

- MyPartyInfo parser `0x140723F50` reads the PartyInfo qword and writes it to `[networkManager+0x9450]`.
- ACK1991 parser `0x1407240B0` reads exactly 8 bytes into the same `+0x9450` field before invoking the success callback.
- The existing RoomServer MyPartyInfo serializer emits adjacent Int32 values `GuildMatchRoomID` and `1`, giving the current candidate:
  `(1UL << 32) | (uint)room.GuildMatchRoomID`.

This proves the client storage slot and gives the server a concrete candidate value source. It does not, by itself, prove every request should be answered with that value in every room/context.

## 5. What this corrects from Task72

Task72 correctly identified three immediate-store Raw80 construction sites and warned that the body shapes differ. Task73 narrows the GuildMatch classification:

- The Farm Point and MyRoom constructions place Raw80 after another opcode in a compound packet buffer; they are not the same standalone Raw80 request shape seen in `0x14141B4D0`.
- The standalone Raw80 helper's four direct callers all acquire the same GuildMatch UI subobject through `0x141562010`.
- The GuildJoinGuide asset reference and the helper's Guild Farm condition diagnostics are compatible with this GuildMatch UI state machine; they should not be used alone to classify the packet as an unrelated feature.

The remaining namespace question is whether the two compound packets are parsed as inner operations by their own outer opcode handlers. They must not be treated as standalone top-level Raw80 frames solely because the byte sequence contains `0x0050`.

## 6. Server-side mismatch and safe next gate

Current source:

- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs` intercepts every logged-in top-level raw 80 before the legacy enum switch.
- `GuildMatchR187237Handle.Handle_GetPartyIdRequest` currently records only body length and does not parse the request's Int32.
- It requires `InGame`, a mirrored room for `CurrentRoomId`, `RoomKindID == 79`, and positive `GuildMatchRoomID`, then withholds ACK1991 because the request/value binding is still unverified.
- AgentServer `Rooms.RoomList` is a mirror keyed by room session; `Rooms.GetRoom(CurrentRoomId)` returns that mirrored `NormalRoom`.

The client evidence now supports a strict four-byte request parser. It does **not yet** authorize assuming that the request Int32 is a PartyID, nor that the current room must be kind 79. The hardcoded caller transmits 79 while retaining 81 separately, so the server precondition must be reconciled with the client's two-value state before ACK behavior changes.

### Next implementation gate

1. Parse Raw80 body as exactly one LE Int32 and reject all other lengths without falling through to legacy logical opcode 80.
2. Trace the semantic roles of request value 79 and context value 81 from the four callers and the follow-up packed request at `0x140697620`.
3. Verify the account's expected room state at the time Raw80 is sent, including whether the current room is kind 79, kind 81, or no room.
4. Verify that the candidate qword from the MyPartyInfo serializer is the correct ACK1991 value for this exact request lifecycle.
5. Then implement the 8-byte ACK with strict validation and tests; keep ordinary `Account.CurrentPartyID` (Int32) separate.

## Verification

- Uploaded binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`.
- Re-disassembled all four direct helper callers and the common helper.
- Re-disassembled getter `0x141562010`, ACK1991 success callback `0x141523A70`, MyPartyInfo parser `0x140723F50`, and ACK1991 parser `0x1407240B0`.
- Fetched and inspected current AgentServer `ClientConnection.cs`, `GuildMatchR187237Handle.cs`, `Rooms.cs`, `Account.cs`, and `GameRoomHandle.cs` from the work branch.
- No production source behavior changed.
- No C# build, Node tests, CI success, or live Client test is claimed.

# Task92 — R187237 Raw295 second Int32 provenance re-audit

## Scope

Re-open the uploaded `trgame_unpacked.exe` and trace the exact value supplied as Raw295 field 2. Task87 called it a "caller-provided room-session candidate"; this task tests whether that interpretation is actually supported by the machine code.

Client artifact:
- File: `trgame_unpacked.exe`
- Size: 49,935,360 bytes
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- ImageBase: `0x140000000`

The SHA-256 matches the binary identity recorded in Task87.

## Executive findings

1. The Raw295 sender still writes three Int32 values, a length-prefixed password, and a trailing Int64 PartyID.
2. Field 2 is loaded by the Raw295 caller from local stack slot `[rbp-0x50]` into `r12d`, then passed as the helper's `r8d` argument.
3. The Raw295 builder copies that `r8d` argument directly into the second Int32 slot. This proves the immediate source at the packet boundary, but **does not prove that the value is a room session ID**.
4. In the Raw295 path, no direct assignment to `[rbp-0x50]` appears before it is read. The only explicit store to that same stack displacement in the enclosing disassembly is in a separate branch at `0x141513B72`; that branch initializes the slot for a different helper call and then exits the function. It is not a reaching definition for the Raw295 send path.
5. The Raw295 path's call to `0x141562010` lazy-initializes an object member at `+0x868`; it does not receive the stack-slot address and does not establish the value of `[rbp-0x50]`.
6. Therefore Task87's "room-session candidate" label is downgraded to **UNKNOWN**. The AgentServer's current use of field 2 as `Rooms.GetRoom(roomsession)` remains an unverified interpretation, not a Client-proven contract.

## 1. Raw295 caller read site

At `0x14151236A–0x141512419`:

- `0x14151236A`: compares `dword ptr [rbp-0x50]` with `-1`.
- `0x141512374`: loads that dword into `r12d`.
- `0x141512378`: rejects the `-1` sentinel.
- `0x141512382`: loads the first field from `[rax+0x1C]` into `r15d`.
- The caller selects the third field as 79, 80, 143, or 144.
- `0x1415123C2–0x1415123C9`: loads the qword from Network Manager `+0x9450`.
- `0x14151240D–0x141512419`: passes first field in `edx`, field 2 in `r8d`, third field in `r9d`, plus the string and qword arguments to `0x1406C2ED0`.

The caller therefore uses a local stack value as field 2. The instructions do not name it, load it from a room object, or demonstrate a room-session lookup.

## 2. Raw295 builder confirmation

At `0x1406C2ED0`, the helper saves:
- `edx` into `r14d`;
- `r8d` into `r15d`;
- `r9d` into `ebx`.

The direct Raw295 builder at `0x1406C31F0` writes:
- opcode 295;
- field 1 from `edx`;
- field 2 from `r8d`;
- field 3 from `r9d`;
- the length-prefixed password;
- the eight-byte qword argument from the caller's stack argument slot.

This independently confirms the second packet Int32 is exactly the caller's `r8d` value, which originates from `[rbp-0x50]`.

## 3. Why the separate stack-slot store does not resolve Raw295

A separate block at `0x141513B72–0x141513BAD`:
- writes zero to `[rbp-0x50]`;
- passes its address to `0x14050E3C0` with `r13d`;
- if the helper reports a nonzero result, calls a virtual method at slot `+0x3590`;
- then jumps to the enclosing function epilogue.

The helper can assign status values 3, 4, or 5 based on its own lookup/threshold checks. But this block is a distinct branch that terminates the function. It is not evidence that the Raw295 branch's earlier read receives one of those values. Do not transfer the helper's status semantics to Raw295.

## 4. Stronger stack-lifetime finding

A second disassembly pass recovered the complete PE runtime-function range containing the Raw295 caller:

- Runtime function: `0x141511680–0x14151508C`.
- Prologue sets `RBP = entry_RSP - 0x1C8`, then allocates the frame; `[rbp-0x50]` is a local stack location, not a positive-offset caller argument.
- Across the complete function body, the only explicit store to `[rbp-0x50]` is at `0x141513B74`.
- The same block is reached through the function's indirect switch table. The table index for `0x141513B72` is 13, corresponding to `r15d = 14`.
- The Raw295 path checks `r15d == 0x1E` at `0x14151234E`, reads `[rbp-0x50]` at `0x14151236A/0x141512374`, sends Raw295, and then jumps to the common epilogue at `0x141514F24`.
- The Raw295 path does not fall through to the switch dispatcher at `0x14151351A`; it exits before that dispatcher. There is no direct branch from the Raw295 block to the `r15d=14` case.
- No address of `[rbp-0x50]` is passed to a helper on the Raw295 path. The one `lea r8,[rbp-0x50]` occurs only in the separate `r15d=14` case.

Therefore the Raw295 path has **no reaching definition for this local slot within the current invocation** in the disassembled function. Its value is consistent with an uninitialized/stale stack read, not a demonstrated object property or session ID. This is a stronger conclusion than merely "semantic source unknown". It is a binary-level control-flow/data-flow finding; confirm against a live capture before attributing intent or deciding whether this is a Client defect.

## 5. Server-side consequence

Current AgentServer code in `AgentServer/AgentServer.Packet/GameRoomHandle.cs` reads field 2 into `roomsession` and calls `Rooms.GetRoom(roomsession)`. If a room is found, it forwards the room ID and other fields to RoomServer; otherwise it sends the generic enter-room error.

That server behavior is real, but its premise is not yet proven by the Client binary. A field that happens to be an Int32 is not automatically a room session. No production change is made in this task because the correct field-2 meaning and replacement route are not established.

## 6. Corrected interpretation of Task87

Task87 remains valid for:
- the Raw295 packet's field widths and ordering;
- field 1's observed MyPartyInfo-backed UI model source;
- field 3's observed 79/80/143/144 selection;
- the trailing PartyID source at Network Manager `+0x9450`;
- the fact that the current Server ignores the trailing PartyID.

The following Task87 statement is superseded:
- Previous label: field 2 is a caller-provided room-session candidate.
- Correct label: field 2 is copied from caller stack slot `[rbp-0x50]`; its semantic source and meaning are UNKNOWN.

## 7. Next proof required

1. Obtain a decrypted capture of repeated Client-originated Raw295 requests and compare field 2 across attempts and room states.
2. Check whether field 2 tracks stack residue, a stable sentinel, or any server-side room/session identifier.
3. Inspect the caller's event construction and any cross-invocation stack reuse that could explain the value.
4. Only then decide whether `Rooms.GetRoom(field2)` is correct or whether Raw295 needs a different lookup/dispatch path.

Do not add a PartyID equality check, do not relabel field 2 as a room ID, and do not change the Server route based on a guess.

## Verification limits

- Materialized and hashed the uploaded binary; SHA-256 matches Task87.
- Disassembled the Raw295 caller, the packet helper/builder, the separate stack-slot write block, and the lazy-initializer called by the Raw295 path.
- No local C# build, Node acceptance execution, or live Client test is claimed.

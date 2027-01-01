# Task93 — R187237 Raw295 field-2 sentinel and stack-lifetime audit

## Scope

Continue Task92 by re-checking the Raw295 sender's exact control-flow predecessor, the value in `r14d` at the two field-2 guards, and whether those guards provide any semantic evidence for the second Int32.

Client artifact:
- File: `trgame_unpacked.exe`
- SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`
- ImageBase: `0x140000000`

Enclosing function:
- Runtime range: `0x141511680–0x14151508C`
- Entry: `0x141511680`

## Findings

1. The Raw295 branch is selected by `r15d == 0x1E` at `0x14151234E`.
2. Before this branch, the common path enters the `r13d` classifier at `0x141511C22` and explicitly sets `r14 = -1` at `0x141511C3F`.
3. The Raw295 path does not execute any later write to `r14` before its field-2 checks. The alternate paths that increment `r14` are separate string-processing branches and do not flow into the Raw295 send block.
4. Consequently, the two checks at `0x14151236A` and `0x141512378` are the same non--1 sentinel requirement on this path:
   - `cmp dword ptr [rbp - 0x50], r14d` where `r14d == -1`;
   - load that stack value into `r12d`;
   - `cmp r12d, -1`.
5. This confirms only that the sender refuses to continue when field 2 equals `-1`. It does **not** establish a room-session ID, GuildMatchRoomID, PartyID fragment, or any other semantic type.
6. Task92's stack-lifetime result remains unchanged: the only explicit store to `[rbp-0x50]` in the enclosing function is at `0x141513B74`, inside a separate `r15d=14` dispatch case. That case initializes the slot to zero and passes its address to helper `0x14050E3C0`; it is not a reaching definition for the Raw295 `r15d=30` path.
7. The Raw295 caller loads this local into `r12d` at `0x141512374` and passes it as `r8d` to helper `0x1406C2ED0` at `0x141512419`. The builder copies that value into the second Int32 of the Raw295 frame.

## Instruction evidence

Raw295 branch and sentinel checks:

```asm
14151234e: 41 83 ff 1e                  cmp r15d, 0x1e
141512352: 0f 85 6b 11 00 00            jne 0x1415134c3
14151236a: 44 39 75 b0                  cmp dword ptr [rbp - 0x50], r14d
14151236e: 0f 84 4f 11 00 00            je 0x1415134c3
141512374: 44 8b 65 b0                  mov r12d, dword ptr [rbp - 0x50]
141512378: 41 83 fc ff                  cmp r12d, -1
14151237c: 0f 84 41 11 00 00            je 0x1415134c3
```

Common-path sentinel initialization:

```asm
14151196f: 0f 85 ad 02 00 00            jne 0x141511c22
141511c22: 41 8d 45 d8                  lea eax, [r13 - 0x28]
...
141511c3f: 49 c7 c6 ff ff ff ff         mov r14, -1
```

Only explicit local-slot store in this function:

```asm
141513b72: 33 c9                        xor ecx, ecx
141513b74: 89 4d b0                     mov dword ptr [rbp - 0x50], ecx
141513b77: 4c 8d 45 b0                  lea r8, [rbp - 0x50]
141513b7b: 41 8b d5                     mov edx, r13d
141513b7e: e8 3d a8 ff fe               call 0x14050e3c0
```

The `0x141513B72` block is reached from the later indirect dispatch table, index 13 / `r15d=14`; it is not a predecessor of the earlier Raw295 branch. The Raw295 path reaches the send helper and then exits through the function epilogue.

## Compatibility decision

- Keep field 2 classified as **UNKNOWN**.
- Do not treat the non--1 guard as proof of a room-session ID.
- Do not add a PartyID equality check or change `Rooms.GetRoom(roomsession)` based only on this disassembly.
- The current AgentServer interpretation remains provisional. The next discriminating evidence is a decrypted capture of multiple Raw295 requests, correlated with the actual room IDs and room state at send time.
- No production handler or serializer behavior is changed by Task93.

## Validation limits

- Re-disassembled the exact function range from the uploaded binary and checked all explicit references to `[rbp-0x50]`.
- Confirmed the Raw295 branch's sentinel setup and its separation from the other dispatch case.
- No C# build, Node acceptance-suite execution, or live Client test is claimed.

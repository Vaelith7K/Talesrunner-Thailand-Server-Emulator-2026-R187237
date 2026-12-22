# Task76 — Raw80 immediate-value false-positive audit in executable .text

## Scope

After Tasks72–74 identified the three direct UInt16 Raw80 stores and the GuildMatch helper, perform a broader scan of the executable `.text` section for other immediate stores of `0x50` that might be mistaken for additional Raw80 packet construction.

Binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`.

This is a focused immediate-constant audit, not proof that all register/table-driven packet builders have been found.

## Executive findings

- The `.text` section scan found the already-known three direct UInt16 immediate Raw80 construction sites:
  - `0x1406B4B2A` — Farm Point compound buffer.
  - `0x1406C19C3` — MyRoom close compound buffer.
  - `0x14141B8CD` — standalone GuildMatch helper.
- Additional DWORD stores of `0x50` exist, but the examined contexts are object fields, config/map records, lookup-table data, string/parser defaults, or allocator sizes. They are not packet opcode writes.
- One especially relevant false positive at `0x141560EC2` creates an 8-byte record `{0x50, currentState}` and inserts it into an internal ordered map through `0x141629180`; it is not sent to the network.
- No fourth standalone top-level Raw80 packet builder was identified in these immediate-store candidates.

## 1. Confirmed packet opcode constructions

| VA | Width | Context | Classification |
|---|---:|---|---|
| `0x1406B4B2A` | UInt16 | Parent opcode 1192, then Raw80 | Nested Farm Point compound buffer |
| `0x1406C19C3` | UInt16 | Parent opcode 1299, then Raw80 and string | Nested MyRoom-close compound buffer |
| `0x14141B8CD` | UInt16 | Standalone helper, followed by Int32 | GuildMatch Raw80 request |

The exact body and common GuildMatch caller chain are documented in Task73 and Task74.

## 2. DWORD 0x50 false positive: GuildMatch-adjacent state map

At `0x141560EC2`, a function allocates 8 bytes and writes:

```text
DWORD key   = 0x50
DWORD value = [r14+0x174]
```

It passes the record to `0x141629180` with the object returned by `0x141628DC0`.

The callee `0x141629180`:

- Treats `EDX` as an ordered-tree key.
- Searches a tree rooted at `[object+0x50]`.
- Creates/inserts a tree node when no matching key exists.
- Copies the supplied record/value into the tree node.

This is an internal client state/configuration registry update, not a packet send. The function does not call the generic network submit helper `0x1406705A0`, and its 8-byte record is passed as a map value through the tree insertion path.

## 3. Other DWORD 0x50 candidates inspected

| VA | Observed operation | Classification |
|---|---|---|
| `0x14041B0A7` | Writes 0x50 to object field `+0x8`, then installs vtable and initializes object fields | Object constructor |
| `0x14076970F` | Writes 0x50 to object field `+0x28`, sets state flag; nearby code uses `+0x50` as object/string storage | Object initialization/state |
| `0x140C07351` | Switch-like helper writes 0x50/0x51/0x52/0x53/0x65/0x71 to output structure field `+0x8` | Enum/value mapping |
| `0x140C0AF52`, `0x140C0B2B0` | Writes pairs such as `(0x18,0x50)`, `(0x19,0x51)`, `(0x50,0x8D)` into a static growable table | Lookup/config data |
| `0x140C0E618` | Stores 0x50 in a global config field after string/config helper calls | Configuration initialization |
| `0x1413B6EAF` | Writes 0x50 into object field `+0x28`; nearby code initializes strings and vtable | Object constructor |
| `0x1413B78EB`, `0x1413B7A72`, `0x1413B82A0`, `0x1413B8CB9` | Writes 0x50 into local parser/default records passed to `0x1413B71D0` | String/config parsing, not network submission |
| `0x1416C3D4E` | Writes 0x50 into object state fields `+0x214` and `+0x218` | UI/object state |
| `0x141919A0E` | Writes 0x50 into a local record passed to a later object callback | Local state/config record |
| `0x141922239` and nearby helpers | Uses 0x50 as allocation/copy length while constructing fixed-size temporary objects | Allocator/container support |

Other appearances of `0x50` in stack arguments and allocation calls were excluded as sizes or offsets, not opcode stores.

## 4. Send-helper cross-check for non-store encodings

A bounded scan of 907 direct calls to the generic send helper `0x1406705A0` looked back 100 disassembly lines for a literal immediate `0x50` in a move/push/LEA instruction. Five callsites matched:

- Three are the already-known direct Raw80 stores at `0x1406B4B43`, `0x1406C1A63`, and `0x14141B90F`.
- Two are false positives where 0x50 is a memory-management value, not a packet opcode.

### 4.1 Callsite 0x1403283C6

- The nearby `mov ecx,0x50` at `0x140328268` is passed to allocator `0x1419ECE30` to allocate an 80-byte temporary object.
- The actual packet builder is called with `EDX=0x658` at `0x1403283AD`.
- Builder `0x140641100` writes the UInt16 value `0x0658` to the packet buffer at `0x1406411CA`.
- The buffer is then submitted at `0x1403283C6`.

This is a real send-helper call, but its top-level opcode is `0x0658`, not Raw80.

### 4.2 Callsite 0x140E12C46

- The nearby `mov edx,0x50` at `0x140E12A41` is passed to a memory deallocation helper for a 0x50-sized object.
- The packet body is built later at `0x140E12C29`, where the code writes UInt16 `0x0156`.
- The completed buffer is submitted at `0x140E12C46`.

This is also a real send-helper call, but its top-level opcode is `0x0156`, not Raw80.

These two callsites close the most relevant false-positive gap from the immediate-argument scan: a nearby literal 0x50 can be an allocation/deallocation size even when the function eventually sends a packet.

## 5. Dispatch conclusion

The expanded scan does not reveal a new standalone Raw80 request sender beyond the GuildMatch helper. The two other direct UInt16 Raw80 stores remain nested behind their parent opcodes 1192 and 1299.

This supports keeping the AgentServer's top-level raw-80 interception focused on the standalone GuildMatch request. It does not authorize treating inner Raw80 values inside parent packets as top-level requests.

## 6. Limits

This scan covers immediate constant forms in the executable `.text` section and manually classifies the relevant DWORD candidates. It does not prove the absence of:
- a Raw80 value loaded from a register or lookup table,
- a generic writer receiving 80 as a runtime argument,
- a packet assembled by a different serializer abstraction,
- a different Client build using another construction path.

The next protocol-level confirmation should still come from the captured R187237 Client traffic or the complete dynamic sender/call graph, not from the numeric constant alone.

## 7. Verification

- Disassembled the complete `.text` section (VMA `0x140001000`, size `0x01B08000`).
- Filtered immediate DWORD/WORD stores and register-immediate loads involving `0x50`.
- Examined 907 direct send-helper callsites and the five with a nearby literal 0x50; the two additional senders were identified as opcode 0x0658 and opcode 0x0156.
- Re-disassembled the candidate functions listed above.
- Confirmed the GuildMatch-adjacent `0x50` DWORD record is inserted into an internal ordered tree, not submitted as a network packet.
- No server source behavior changed in this task.

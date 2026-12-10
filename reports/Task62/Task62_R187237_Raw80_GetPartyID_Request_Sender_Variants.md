# Task62 — R187237 Raw 80 GET_PARTY_ID Request Sender Variants and Body Contract Conflict

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`

## Executive finding

The previous empty-body assumption for raw 80 is not safe.

The CSV identifies raw 80 as `eServer_GUILDMATCH_GET_PARTY_ID_REQ` but supplies no body descriptor. Direct disassembly found multiple packet-construction paths that write UInt16 opcode 80 and then submit through the common network send helper `0x1406705A0`:

| Sender function | Body written after raw 80 | Observed context |
|---|---|---|
| `0x1406B4890` | No body bytes | Writes opcode 1192 (`eServer_FARM_REQ`) then raw 80 and sends; caller `0x1411A63ED` |
| `0x1406C1600` | UInt16 byte/string length + string bytes | Caller `0x1411B2176`; receives a string-like input and several numeric/float parameters |
| `0x14141B4D0` | Int32 value from incoming `edx` | Caller sites include `0x140164287`, `0x1401672F4`, `0x141028FF9`, `0x14102BD4E`; function includes Guild Farm entry-condition diagnostics |

These are real packet-buffer writes at the opcode header location and are submitted through `0x1406705A0`. They show that the current Server assumption that raw 80 must always have an empty body is not proven.

**Important limitation:** this report does not claim all three sender paths are semantically the same GuildMatch request. The function contexts suggest that at least some paths may belong to other request flows or protocol contexts that share the same numeric opcode. The raw-80 request identity/body must be classified by caller and connection context before implementing a parser.

## 1. Empty-body sender candidate — VA 0x1406B4890

Runtime-function range: `0x1406B4890–0x1406B4C5C`.

At:

- `0x1406B4AFB`: writes UInt16 opcode `0x04A8` (1192, `eServer_FARM_REQ`).
- `0x1406B4B26`: writes UInt16 opcode `0x0050` (80).
- `0x1406B4B39`: advances packet cursor by the 2-byte opcode only.
- `0x1406B443`: submits the packet through `0x1406705A0`.

No body field is written after raw 80 in this construction block. The caller at `0x1411A63ED` invokes this function after a string/length comparison. This is one concrete empty-body raw-80 sender, not proof that every raw-80 sender is empty.

## 2. String-body sender candidate — VA 0x1406C1600

Runtime-function range: `0x1406C1600–0x1406C1D06`.

At:

- `0x1406C19C3`: writes UInt16 opcode `0x0050` (80).
- `0x1406C1A11`: writes a 16-bit value `cx` immediately after the opcode; it is the computed string length.
- `0x1406C1A3D–0x1406C1A50`: copies the string bytes into the packet body.
- `0x1406C1A5C–0x1406C1A63`: submits through `0x1406705A0`.

The function accepts a string-like source at `[rbp+0xE8]` and derives its length from the associated data. Its caller is `0x1411B2176`.

This is a different body shape from the empty-body sender. The function's full business-level operation has not yet been identified, so it is not attributed to GuildMatch PartyID without further caller analysis.

## 3. Int32-body sender candidate — VA 0x14141B4D0

Runtime-function range: `0x14141B4D0–0x14141B9D0`.

At function entry:

- `0x14141B4FC`: saves `r9b` into `r12d`.
- `0x14141B500`: saves `r8d` into `r14d`.
- `0x14141B503`: saves `edx` into `r15d`.

At packet construction:

- `0x14141B8CD`: writes UInt16 opcode `0x0050` (80).
- `0x14141B8F8`: writes `r15d` as a 4-byte body field.
- `0x14141B90F`: submits through `0x1406705A0`.

The function has diagnostic strings `MSG_ENTER_GUILD_FARM_NEED_CONDITION` and `MSG_NOT_USE_CHARACTER_ROOMKIND`, so the caller context appears associated with a Guild Farm entry path. This is a concrete raw-80 + Int32 packet construction, but it is not yet proven to be the same semantic request as the CSV GuildMatch entry.

## 4. Consequence for Server raw-80 handler

The existing `Handle_GetPartyIdRequest` rejects any non-empty body as malformed. That check is too strong because the Client binary contains valid-looking raw-80 packet construction paths with different body shapes.

The safe behavior is:

- Validate only that the outer frame is structurally present.
- Record raw opcode and body length only.
- Do not parse or log body contents while sender identity is unresolved.
- Do not send ACK 1991 until the caller context and server-side PartyID source are verified.

This avoids falsely classifying a potentially valid raw-80 variant as malformed and avoids parsing a string or Int32 as a PartyID request.

## 5. Next reverse-engineering work

1. Recover the caller function names and UI actions for `0x1406C1600` and `0x14141B4D0`.
2. Identify which connection/session each sender submits through and whether all use the same outer protocol namespace.
3. Determine whether the empty-body sender at `0x1406B4890` is the actual GuildMatch GetPartyID request.
4. Trace how the successful ACK's positive Int64 value is allocated and used.
5. Keep the request parser opaque until the sender-to-opcode identity is unambiguous.

## Validation

Static disassembly and caller inspection only. No live Client test, C# build, Node test execution, or GitHub Actions success is claimed.


## 6. Caller-context classification update

Caller inspection narrows the three constructions:

- The caller of `0x1406B4890` is inside function `0x1411A6140–0x1411A66E9`, which references diagnostics `FAILED_BUY_FARM_POINT_CREATE_FARM` and `FAILED_BUY_FARM_POINT`. The constructor writes `FARM_REQ` (1192) before raw 80 in the same submitted buffer. This is a Farm Point context, not proof of GuildMatch GetPartyID.
- The caller of `0x1406C1600` is inside `0x1411B1F70–0x1411B21E4`; its diagnostic string is `CTRMyroomDlg::close`. It sends the UInt16-length-prefixed string body. This is a Myroom dialog close context, not proof of GuildMatch GetPartyID.
- `0x14141B4D0` includes `MSG_ENTER_GUILD_FARM_NEED_CONDITION` and `MSG_NOT_USE_CHARACTER_ROOMKIND`, narrowing it to a Guild Farm entry path.

Therefore none of these three paths is positively identified as the GuildMatch GetPartyID request. The first is a compound Farm request, the second is a Myroom close operation, and the third is Guild Farm entry. Keep the Server raw-80 boundary opaque; the actual GuildMatch-specific sender remains unidentified.

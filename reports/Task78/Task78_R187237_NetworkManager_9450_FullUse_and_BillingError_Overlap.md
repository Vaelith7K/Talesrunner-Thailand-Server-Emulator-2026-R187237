# Task78 — Network Manager +0x9450 full-use audit and BillingError overlap

## Scope

Continue the PartyID lifecycle trace by enumerating every direct reference to Network Manager offset `+0x9450` in the uploaded R187237 Client binary and identify writes that can affect the qword used by MyPartyInfo and ACK1991.

Client binary SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
Image base: `0x140000000`

## Executive findings

1. A full `.text` disassembly scan found 14 instruction references containing displacement `0x9450`: 13 memory reads/writes/comparisons plus one address formation. The adjacent `+0x9451` byte write is a separate instruction in the same BillingError sequence and is listed for context, not counted among the 14 exact `+0x9450` references.
2. The two established GuildMatch parsers still prove:
   - MyPartyInfo parser `0x140723F50` writes an 8-byte qword to manager `+0x9450` at `0x140723FB0`.
   - ACK1991 parser `0x1407240B0` reads exactly 8 bytes into manager `+0x9450` and then reads the qword for its success callback.
3. New finding: the Client's raw opcode `702` (`eServer_BILLING_ERROR_NOTIFY`, CSV body width `b4`) packet path writes byte value `1` to manager offsets `+0x9450` and `+0x9451` at `0x14065EAB4` and `0x14065EABB`, before invoking the virtual callback at event-handler vtable slot `+0xDD8`. The dispatch table uses `rawOpcode - 2`; table index `700` routes to this branch.
4. The vtable resolves that callback to `0x1414E39B0`, whose function explicitly logs `CTRNetEventHandler::onRecvBillingError` and maps billing error codes to billing-error UI messages. This identifies the write path as BillingError handling, not a GuildMatch PartyID parser.
5. Therefore `+0x9450` is not safe to model as an always-stable, GuildMatch-only qword without lifecycle qualification. The billing path overwrites the low two bytes of the same manager offset with `0x01,0x01` (the resulting low 16 bits are `0x0101`). The exact business meaning of those two bytes is not established; do not call them PartyID or reset flags without further proof.
6. No ACK1991 value is approved by this task. No source behavior was changed.

## 1. Complete direct-reference inventory

Command basis: disassemble the complete PE `.text` section with Intel syntax and filter instructions containing displacement `0x9450`.

| VA | Operation | Classification |
|---|---|---|
| `0x1402755B3` | qword read | Passes current manager value into a logging/diagnostic formatter |
| `0x14065EAB4` | byte write `1` | BillingError dispatch path; low byte of +9450 |
| `0x14065EABB` | byte write `1` | Same BillingError path; next byte +9451 |
| `0x140675D8B` | qword read | Diagnostic/formatting helper path |
| `0x140675DFB` | qword read | Second diagnostic/formatting helper path |
| `0x14068E962` | qword read | Serializes manager qword into a packed GuildMatch-related request |
| `0x14068EC22` | qword read | Serializes manager qword into another packed request variant |
| `0x14068F334` | qword read | Serializes manager qword into packed outer 1885 / inner 1266 path |
| `0x140723FB0` | qword write | MyPartyInfo parser stores the 64-bit PartyInfo identity |
| `0x1407240C0` | address formation | ACK1991 parser passes manager +9450 as the destination for an exact 8-byte read |
| `0x1407240DC` | qword read | ACK1991 parser reads the resulting qword for callback processing |
| `0x140D98CAC` | qword read | Diagnostic/formatting helper path |
| `0x1415123C2` | qword read | GuildMatch UI/request continuation passes the current value as a separate argument to a helper |
| `0x141523AF1` | qword read | ACK1991 success callback validates the current value against sentinel and positive-value checks |
| `0x141523CC5` | qword compare | GuildMatch UI member/Party map compares the current manager value against a map key |

The inventory includes one address-formation instruction at `0x1407240C0`; it is counted as a reference but is not itself a memory read or write. The `0x14065EABB` row is the adjacent `+0x9451` write, not an additional `+0x9450` reference.

## 2. BillingError write path

### Incoming opcode identification

The dispatcher at `0x14064D43D` reads the 16-bit incoming opcode, subtracts 2, and indexes the relative jump table at `0x14066D164`. The table entry at index `700` targets `0x14065EAAC`, so the incoming raw opcode is `700 + 2 = 702`. The R187237 opcode manifest independently names raw `702` as `eServer_BILLING_ERROR_NOTIFY` with a four-byte body (`b4`).

### Packet-dispatch writes

At `0x14065EAB4` and `0x14065EABB`:

```asm
mov rax, qword ptr [rsp+0x80]
mov byte ptr [rax+0x9450], 1
mov byte ptr [rax+0x9451], 1
```

The same branch then reads a 32-bit value from the packet buffer and invokes the event-handler vtable callback at offset `+0xDD8`.

### Vtable resolution

The known `CTRNetEventHandler` vtable slots for ACK1991 success/failure are:

- `+0x1CB8` → `0x141523A70` (GetPartyID success callback)
- `+0x1CC0` → `0x141523BC0` (GetPartyID failure callback)

The vtable pointer at `0x141DC7EB0` contains:

- `+0x1CB8` → `0x141523A70`
- `+0x1CC0` → `0x141523BC0`
- `+0x0DD8` → `0x1414E39B0`

Function `0x1414E39B0`:

- copies the incoming error code from EDX,
- logs the literal `CTRNetEventHandler::onRecvBillingError`,
- maps several error-code branches to strings including `MSG_BILLING_ERROR_USER_INFO_QUERY_ERROR`, `MSG_BILLING_ERROR_UNKNOWN_ERROR`, and `MSG_BILLING_ERROR_CONNECT_ERROR`.

This proves the callback identity for the branch. It does not prove the product-level purpose of the two byte fields written immediately before the callback.

### Interpretation boundary

The dispatcher object is the same event/network manager object whose `+0x6608` field points to the event handler and whose `+0x9450` field is read by the GuildMatch parsers. The byte writes therefore overlap the low two bytes of the qword slot used by the GuildMatch paths.

Do not infer that BillingError intentionally assigns PartyID 257. The evidence only establishes the raw memory writes and callback path. The field may be a union/overlaid state area, or those bytes may be an unrelated subfield whose layout shares the same offset. The exact class layout and semantic ownership are unresolved.

## 3. GuildMatch uses of the qword

The following packet-building functions read the current qword and write it as an 8-byte field into outbound packet buffers:

- `0x14068E962`: packet builder writes opcode `0x075D`, inner `0x0544`, a 16-bit status, then the manager qword.
- `0x14068EC22`: packet builder writes opcode `0x075D`, inner `0x06A7`, a 16-bit status, then the manager qword.
- `0x14068F334`: packet builder writes opcode `0x075D`, inner `0x04F2`, a 16-bit status, then the manager qword. This is consistent with the previously traced packed outer 1885 / inner 1266 path.

The current manager qword is therefore reused by more than ACK1991: it participates in multiple GuildMatch request continuations. This still does not establish that it is equal to the `GuildMatchRoomID` candidate at every lifecycle point.

## 4. ACK1991 and MyPartyInfo remain distinct writers

- MyPartyInfo parser at `0x140723F50` obtains the 64-bit field from the parsed PartyInfo structure and stores it at `+0x9450`.
- ACK1991 parser at `0x1407240B0` reads an 8-byte response directly into the same offset.
- ACK1991 success callback at `0x141523A70` reads that qword and rejects the global sentinel or non-positive values.
- MyPartyInfo callback uses its PartyInfo qword as a 64-bit key in the GuildMatch UI party map.

Shared storage is proven; exact identity equality, freshness, and overwrite ordering are not.

## 5. Adjacent manager-state region

A bounded scan of direct displacements around `+0x9440–+0x9460` shows that this is a structured manager-state region, not an isolated scalar:

| Offset | Observed operations | Safe interpretation |
|---|---|---|
| `+0x9448` | Constructor at `0x14064C2FF` writes zero DWORD | Initialized manager field; purpose unknown |
| `+0x944C` | Constructor clears it; packet helpers check/set it; `0x14064A200` clears it | Strongly consistent with a send/reentrancy guard |
| `+0x9450` | MyPartyInfo/ACK1991 qword storage and reads; BillingError writes byte 1 | Shared/overlaid 8-byte storage; GuildMatch identity is one proven use, not its only observed use |
| `+0x9458` | DWORD write from a parsed 16-bit value at `0x14064D485`; other branches set byte 1 at `0x14069F23B` and `0x14069F266` | State/result field; exact semantic owner unresolved |
| `+0x9459` | Two branches set byte 1 at `0x1406A2303` and `0x1406A232F` | State flag; exact semantic owner unresolved |
| `+0x945C` | Constructor clears it; packet parser writes a DWORD; timer path compares elapsed time and updates it | Tick/time or counter-like field is plausible; exact unit/owner not fully proven |
| `+0x9460` | Constructor clears a qword; a later state gate compares its low DWORD to 1 or 2 | State value with at least two recognized cases |

Additional details:

- `0x14064C2FF` initializes `+0x9448`, `+0x944C`, `+0x945C`, and `+0x9460`; it does not explicitly initialize `+0x9450` in the observed constructor block.
- `0x1406C2ED0` checks `+0x944C`, sets it before constructing/submitting a packet, and the manager exposes a clear operation at `0x14064A200`. This supports interpreting `+0x944C` as a send/reentrancy guard.
- `0x140699C40` compares the current tick against `+0x945C`; when the difference exceeds `0x2710` (10,000 decimal), it updates the field and submits a packet through the generic send helper. The exact timer unit is not independently established here.
- `0x1411571B7` and `0x1411571D7` branch on `+0x9460 == 1` or `== 2`, confirming a small state machine but not its business label.

This adjacent-field audit does not resolve whether the BillingError byte writes are an intentional union overlay, a sentinel/state marker, or an unintended clobber of the GuildMatch qword. It strengthens the reason to avoid assuming that `+0x9450` is a durable PartyID across unrelated Client event paths.

## 6. Server consequence

No Server ACK implementation is justified yet.

- Keep Raw80's four-byte request parser and Lobby-safe room-independent handling.
- Keep ACK1991 withheld.
- Do not source ACK1991 from `CurrentPartyID`, `GuildMatchRoomID`, or the MyPartyInfo candidate solely because the values are available.
- Do not add a Server-side `+0x9450`-equivalent field based on the offset alone.
- Future lifecycle work must account for BillingError and other non-GuildMatch writes/overlays before treating the Client slot as a durable PartyID.

## 7. Remaining work

1. Recover the object/class layout around manager offsets `+0x944C` through `+0x9458` to determine whether the byte writes are an intentional union/overlay.
2. Identify the incoming packet opcode that selects the BillingError branch and determine whether this path can occur during GuildMatch UI/request processing.
3. Trace all known GuildMatch writes to `+0x9450`, including initialization and any clear/reset paths that use non-literal or wider stores not caught by the direct-displacement scan.
4. Correlate the manager qword with the Lobby GuildJoinGuide object fields and ACK1991 success continuation fields before selecting the Server response source.

## 8. Verification and limits

- Full `.text` disassembly scan found the 14 direct references listed above.
- Resolved `CTRNetEventHandler` vtable base/slots from the binary's read-only data and confirmed the `+0xDD8` target.
- Recovered the dispatch-table index for `0x14065EAAC` and cross-checked raw opcode `702` / `eServer_BILLING_ERROR_NOTIFY` / four-byte body against the Client opcode manifest.
- Confirmed callback identity from the literal string reference in `0x1414E39B0`.
- Inspected all three packet-builder qword consumers listed above.
- No C# build, full Node acceptance run, live Client test, or successful GitHub Actions run is claimed.

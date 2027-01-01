# R188607 Reward Step Request Send and Callback Argument Revalidation

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`
Server branch: `work/r187237-room-inner-opcode-compat`
HEAD at start: `4ace3b8c97283edf952f41fc03868c77e883010a`

## 1. Primary request sender — exact write sequence

Re-disassembly of the verified Client binary confirms the request path and clarifies the combined sender:

- Caller routine: `0x1400F8830`; relevant callsite: `0x1400F8BF4`.
- Sender: `0x140701E20`; only observed direct caller in this binary is the Helper Reward Step request routine.
- Network send helper: `0x1406E8F90`.

Caller packs an 8-byte pair at stack address `[rbp-0x21]`:
1. DWORD 0: MissionInfo descriptor payload DWORD at `+0x0C` (neutral name; semantic meaning remains unresolved).
2. DWORD 1: selected Helper MissionID.

It obtains the selected StepIndex separately and passes it in `r8d`. The sender writes:
- native opcode WORD `0x0673` (decimal 1651) at packet buffer offset `+8`;
- the caller's 8-byte pair immediately after the opcode;
- the saved `r8d` DWORD after that pair;
- then sends through `0x1406E8F90`.

Thus the Client request payload after the 16-bit opcode is exactly 12 bytes / three DWORDs in this order:

| Payload offset | Width | Source |
|---:|---:|---|
| 0 | 4 | MissionInfo descriptor payload `+0x0C` |
| 4 | 4 | MissionID |
| 8 | 4 | selected StepIndex |

This agrees with CSV raw1651 descriptor `b8 b4` and the earlier request-field report. Do not assign a business meaning to the first DWORD beyond its proven source.

## 2. Conditional Guild Mission refresh sidecar

The same sender `0x140701E20` sends a second packet after the raw1651 send, conditional on the `EnableMissionSystem` configuration value:

- It looks up the key `EnableMissionSystem`.
- It checks whether the resulting string equals exactly `false`.
- If it equals `false`, the second packet is skipped.
- Otherwise, it writes only native opcode WORD `0x05A9` (decimal 1449), adds no body fields in the inspected builder, and sends through the same `0x1406E8F90` helper.

This resolves the dual role of `0x140701E20`: it sends raw1651 Reward Step request first, then conditionally emits raw1449 as a no-body sidecar. Raw1449 is not a field inside the Reward Step request and must remain a separate Server dispatch/response path. CSV labels raw1449 `eServer_GUILD_MISSION_GET_USER_GUILD_MISSION_REQ`; existing Server logical1777 handler is a candidate implementation, but runtime mapping approval remains separate.

## 3. Success callback argument use

Success wrapper `0x1415EC0D0` receives:
- `rdx`: pointer to an 8-byte header object;
- `r8`: vector-like reward record collection.

It reads header DWORD `+4` for the log call, clears the in-flight flag, computes record count from vector begin/end pointers using a 20-byte stride, triggers Helper user-list refresh, and forwards the vector to `0x141666610`.

The consumer `0x141666610` reads the first three DWORDs of each 20-byte record and forwards them as class, rewardID, and amount. It does not consume the final eight bytes in this callback path.

No semantic assignment is proven for either success-header DWORD. In particular, header DWORD `+4` is only observed as a logging argument in this wrapper; it is not proven to be StepIndex or MissionID.

## 4. Failure callback argument use

Failure wrapper `0x1415EC170` receives a separate parsed failure-value object in `r8` and the 8-byte header pointer in `rdx`:

- It reads/logs header DWORD `+4`.
- It separately dereferences DWORD `[r8]`.
- It forwards that parsed DWORD to `0x141727200`, the Client error/resource UI path.

The error UI path uses the forwarded DWORD as its error selector (including a special branch for value `0x27`). Therefore the callback's parsed failure DWORD is demonstrably used as an error code by the Client UI. Do not confuse it with header DWORD `+0` or `+4`; the raw parser's normalization and exact wire source remain untraced.

## 5. Helper user-list ACK consumer boundary

Success wrapper `0x1415ECB20` forwards its parsed payload to `0x1400F3600`, which logs `CTRCollectionHelperMissionManager::onRecvUserCollectionHelperMissionListOK` and copies the incoming ordered-tree/map object into the Helper manager state at `this+0x28` through `0x1400E8BC0`.

The manager subsequently traverses mission-keyed state and uses it to refresh Helper UI/progression state. This confirms the post-parser consumer expects a tree/map-like object, but does not establish the raw312 wire record encoding, key/value widths, or count placement.

Failure wrapper `0x1415ECB40` logs `CTRNetEventHandler::onRecvUserCollectionHelperMissionListFailed`. The raw312 parser that builds the success map or normalizes the failure response remains unidentified.

## 6. What remains unresolved

- Raw success ACK parser: exact source/meaning of both header DWORDs, count framing, bounds validation, and trailing two DWORDs in each reward row.
- Raw failure ACK parser: how wire fields are normalized into the separate parsed failure DWORD and the 8-byte header.
- Raw312 Helper user-list ACK parser: exact wire-to-tree conversion and failure code path.
- Authoritative Server event validation and atomic claim persistence for class100 item + class2904 point.
- Client SQL schema and stored procedures remain unavailable.

## Verification boundary

- Static disassembly of the SHA-verified Client: completed for the functions listed above.
- Client CSV descriptors: rechecked.
- Server source validation: no changes in this increment.
- Build, runtime, packet capture, and live Client verification: not performed.
- No production Server source, opcode approvals, SQL, or runtime configuration changed.

## Exact next work

1. Trace the raw receive dispatcher/parser that calls the success/failure wrappers; identify the packet callback table or registration path and exact raw836/raw1851 handling.
2. Trace raw312 parser to the ordered-tree/map object passed to `0x1400F3600`.
3. Only after parser contracts are proven, implement ACK serializers and exact opcode mappings.
4. Continue authoritative Helper condition event-source and grant-transaction analysis before implementing Reward Step persistence.


## 7. CTRNetEventHandler RTTI/vftable correlation

The Client's MSVC RTTI data was inspected to associate the callback wrappers with the `CTRNetEventHandler` virtual function table:

- Type descriptor string: `.?AVCTRNetEventHandler@@`.
- Complete Object Locator and vftable resolve to vftable base VA `0x141F51F08`.
- Constructor `0x1416467E0` stores that vftable pointer at global event-handler object field `0x142ADBA28`; accessor `0x14010EF50` returns the singleton object rooted at `0x142ADBA10`.

The following callback functions are entries in that vftable:

| Vftable offset | Slot index | Function | Observed role |
|---:|---:|---:|---|
| `+0x788` | 241 | `0x1415EC0D0` | Reward Step success callback wrapper |
| `+0x790` | 242 | `0x1415EC170` | Reward Step failure callback wrapper |
| `+0x830` | 262 | `0x1415ECB20` | Helper user-list success wrapper |
| `+0x838` | 263 | `0x1415ECB40` | Helper user-list failure log wrapper |

This establishes the exact callback object/vftable association and method slots. It does **not** establish which raw opcode selects each slot, nor does it reveal the raw receive parser. The next reverse-engineering target is the generic receive dispatcher or registration/lookup path that maps raw836, raw1851, and raw312 to these event-handler callbacks.

Do not treat slot numbers as opcode values or add them to the Server mapping manifest.

# R188607 Collection Helper — Wire Opcode Mapping Correction

- Target branch: `work/r187237-room-inner-opcode-compat`
- Target Client: R188607
- Scope: reconcile the generated name-matched opcode table with captured AgentServer wire traffic.
- Status: evidence correction / investigation gate. No production mapping changed in this note.

## 1. Conflict found

The current `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs` contains:

| Name | Current table RawWire | Logical |
|---|---:|---:|
| `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_REQ` | 615 | 1747 |
| `eServer_COLLECTION_HELPER_MISSION_GET_USER_MISSION_ACK` | 312 | 1976 |

However, the retained `intercept.txt` capture shows the AgentServer outer protocol traffic:

| Direction | Captured wire raw | Logical | Packet size | Captured bytes |
|---|---:|---:|---:|---|
| C→S Request | 1485 (0x5CD) | 1747 (0x6D3) | 3 | `CD-05-01` |
| S→C ACK | 742 (0x2E6) | 1976 (0x7B8) | 6 | `E6-02-00-00-00-00` |

The capture identifies both packets as Collection Helper Mission and reports `map=yes`. This is stronger evidence for the actual wire values seen by the AgentServer than the name-matched CSV row alone.

## 2. Important namespace distinction

The Client sender helper previously identified at VA `0x140703B30` constructs opcode `0x0267` (615) and emits a zero-body request builder. The captured AgentServer wire value is 1485. These observations are not necessarily contradictory: 615 may be a pre-transport/client-internal opcode that is transformed before the packet reaches the Server. The exact transformation point has not yet been proven.

Likewise, the manifest's raw 312 / `Wire=b4` annotation must not override the captured AgentServer wire ACK 742. The captured ACK body is six bytes including its two-byte opcode, with four zero bytes following it.

## 3. Why the current table is unsafe for this route

The broad mapping set is generated directly from `R188607OpcodeTable.All`. Therefore, with the current entries, it will resolve raw 615 to logical 1747 and raw 312 to logical 1976, but it will not resolve the captured AgentServer raw values 1485 and 742 to those logical IDs.

The CSV also contains other namespace entries at raw 1485 and raw 742 (including a Room opcode at 1485 and a different Server opcode at 742). This is a namespace collision, not permission to change those unrelated protocol routes globally.

## 4. Required investigation before implementation

1. Trace the Client's outbound packet path after the sender helper at VA `0x140703B30` and identify the exact conversion from 615 to 1485.
2. Trace the Server's TX path and determine whether logical 1976 is transformed to raw 742 at the final outer-protocol boundary.
3. Confirm the protocol namespace and connection phase in which raw 1485 and raw 742 are interpreted.
4. Add a narrowly scoped AgentServer R188607 mapping override at the correct protocol boundary, preserving RoomServer and other namespace meanings.
5. Add regression tests proving both the existing legacy behavior and the captured R188607 behavior.

## 5. Implementation guardrails

- Do not simply replace the shared CSV row for raw 1485; it is also used by another protocol namespace.
- Do not add raw 1485 / 742 as global aliases to the shared bidirectional table until TX uniqueness and namespace ownership are handled.
- Do not route Collection Helper Request 1747 to ordinary `CollectionMissionInfo_ACK`.
- Do not implement a guessed Collection Helper ACK schema. The request is zero-body in the captured packet, but the response's full Client decode contract remains unverified.
- Preserve the separate raw 127 / logical 365 Collection Mission route.

## 6. Verification boundary

This note is based on the retained capture evidence and the current branch source audit. No production mapping, handler, SQL, or packet serializer was modified. No build or live Client test was performed.

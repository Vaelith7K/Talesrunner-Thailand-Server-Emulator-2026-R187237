# Task59 — GuildMatch PartyID Lifecycle Inventory and Match Action Status Call Sites

> **Update:** The raw-80 empty-body assumption described in this historical inventory was superseded by Task62, which found multiple Client sender constructions with different body shapes. The current Server boundary keeps raw-80 bodies opaque and withholds ACK 1991.

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive result

This pass narrows the next implementation gate:

1. The outer request 1469 sender helper is shared by several Client call sites.
2. The observed Status values passed to that helper are **0, 1, 2, and 3**.
3. A RoomKind 79 caller at VA `0x141099090` explicitly labels the 64-bit value as PartyID and passes **Status 3**. Its caller is a cancel path; this is the only status whose semantic label is established in this pass.
4. The existing AgentServer and RoomServer account models each contain a legacy `CurrentPartyID` property typed as **Int32**. The room models separately carry `GuildMatchRoomID` as Int32 and room session IDs as Int32.
5. No inspected server source provides an authoritative R187237 **Int64 PartyID** allocator, lookup, ownership, or invalidation lifecycle.

Consequently, 1469 must remain fail-closed. ACK 1991's body contract is now known to be Int64 PartyID, but the server-side value source is not.

## 1. Shared outer 1469 sender and status call sites

All observed call sites below invoke helper VA `0x14068F2D0`, which builds outer opcode 1469 with an Int16 status and an Int64 value.

| Caller VA | Status | 64-bit value source | Evidence level |
|---|---:|---|---|
| `0x141020286` | 0 | qword loaded from an indexed object/list entry | Observed call arguments; higher-level action label not established |
| `0x141021451` | 1 | `[rbx+0x98]` | Observed call arguments; semantic label not established |
| `0x14102159C` | 2 | qword loaded from an indexed collection object's `+0x30` | Observed call arguments; semantic label not established |
| `0x14102162D` | 2 | `[rdi+0x98]` | Observed call arguments; semantic label not established |
| `0x141021698` | 2 | qword loaded from an indexed collection object's `+0x30` | Observed call arguments; semantic label not established |
| `0x14102183F` | 2 | `[rsi+0x30]` | Observed call arguments; semantic label not established |
| `0x141021B92` | 2 | `[rbx+0x30]` | Observed call arguments; semantic label not established |
| `0x141021BD3` | 2 | `[rbx+0x30]` | Observed call arguments; semantic label not established |
| `0x1410990DD` | 3 | `[rbx+0x30]` | RoomKind 79 guarded caller; diagnostic explicitly says `CANCEL : PartyID[%ld]` |

The first eight callers establish that Status 0, 1, and 2 are genuinely used by this shared request helper, but their exact semantic meanings are not yet assigned. Do not infer accept/reject/leave/confirm meanings from numeric values alone.

## 2. Status 3: confirmed cancellation call site

Caller function range: `0x141099090–0x1410990E8`.

The relevant sequence:

1. Requires the caller object's enabled flag at `[rcx+0xD0]`.
2. Calls the room/context accessor and checks the current room kind against `0x4F` (79).
3. Requires a non-null object at `[rbx+0x70]`.
4. Loads the qword at `[rbx+0x30]`.
5. Sends that value to the diagnostic string `CANCEL : PartyID[%ld]`.
6. Calls helper `0x14068F2D0` with `edx = 3` and `r8 = [rbx+0x30]`.

This is strong evidence that **Status 3 is the cancel operation** for this RoomKind 79 PartyID path. It does not establish the semantics of Status 0, 1, or 2.

## 3. Existing Server ID model inventory

The current branch has these relevant fields:

| Server model | Field | Type | Meaning supported by source |
|---|---|---|---|
| AgentServer `Account` | `CurrentPartyID` | Int32 | Legacy account field; no R187237 Int64 lifecycle established |
| RoomServer `Account` | `CurrentPartyID` | Int32 | Legacy account field; no R187237 Int64 lifecycle established |
| AgentServer `Account` | `CurrentGuildMatchRoomId` | Int32 | Current GuildMatch room lookup key |
| RoomServer `Account` | `CurrentGuildMatchRoomId` | Int32 | Current GuildMatch room lookup key |
| AgentServer `NormalRoom` | `GuildMatchRoomID` | Int32 | GuildMatch waiting-room identity |
| RoomServer `NormalRoom` | `GuildMatchRoomID` | Int32 | GuildMatch waiting-room identity |
| AgentServer / RoomServer `Rooms` | `RoomList` key | Int32 | Room session lookup |

The AgentServer and RoomServer room models allocate GuildMatchRoomID using an Int32 counter. That is an existing server-room identifier, not evidence that it is the Client's 64-bit PartyID.

No widening or aliasing was applied. A blind cast from Int64 PartyID to Int32 GuildMatchRoomID would lose information and could resolve the wrong room.

## 4. Request and ACK status

The CSV manifest declares:

- Raw 80: `eServer_GUILDMATCH_GET_PARTY_ID_REQ`, no body descriptor listed.
- Raw 1991: `eServer_GUILDMATCH_GET_PARTY_ID_ACK`, descriptor `b8`.

The Client parser at VA `0x1407240B0` reads exactly 8 bytes for ACK 1991 and passes the resulting qword to callback vtable slot `+0x1CB8`. Task58 documents this parser.

The empty-body behavior currently enforced for raw 80 remains a server-side assumption based on the request manifest and existing route; this pass did not recover a dedicated raw-80 sender. Do not elevate that assumption to a fully disassembled sender contract yet.

## 5. Source maintenance

Updated `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs` comment for raw 80:

- It now accurately records that ACK 1991's Int64 PartyID body has been recovered.
- It states the remaining blocker is the authoritative server-side allocation/lookup source.
- It explicitly prohibits synthesizing PartyID from the legacy Int32 room ID.

No protocol behavior was enabled or changed.

## 6. Implementation decision

Do not yet add an Int64 PartyID field to the current Account/NormalRoom models solely because the wire uses 8 bytes. The server must first establish the PartyID's identity scope and lifecycle. The correct implementation may be a distinct GuildMatch party entity or a mapping service, not necessarily a property on the legacy room object.

Next reverse-engineering tasks:

1. Identify the callback implementation behind vtable slot `+0x1CB8` and its success-path state transition.
2. Recover the Client call sites that supply Status 0, 1, and 2, including UI/action names.
3. Recover the raw-80 request sender and prove its body.
4. Determine when the 64-bit PartyID is allocated, returned, retained, and invalidated.
5. Only then design the AgentServer/RoomServer PartyID mapping and enable 80/1991/1469.

## Validation

Static disassembly and repository source inspection only. No live Client run, C# build, Node test execution, or GitHub Actions success is claimed.


## 7. Task64 sender-helper clarification

Task64 disassembled helper `0x14068F2D0` beyond the raw-1469 construction:

- For nonzero Status, it first submits a packed RoomServer message: outer 1885, inner 1266, Int16 Status, and Int64 PartyID loaded from Network Manager `+0x9450`.
- It then reads a server-setting value with default `"true"`. If the setting is exactly `"false"`, it skips the direct raw-1469 send; otherwise it submits raw 1469 with Int16 Status and the caller's Int64 PartyID.
- Status 0 skips the packed 1885/1266 part but still reaches the setting-gated raw-1469 path.

The original status table remains valid: Status 3 is explicitly labelled `CANCEL : PartyID`; Status 0 is now identified as the ApplyBtn/TeamList path (Task67), though its backend transition remains unknown; Task66 narrows Status 1 to the Accept dialog Yes path and Status 2 to its No path plus collection operations. The helper therefore emits more than one protocol message for some statuses, and the direct raw-1469 path is configuration-gated.


## 8. Task65 UI-context refinement for Status 0, 1, and 2

Additional caller inspection recovered UI contexts, but it does not yet assign a definitive protocol action name to Status 0, 1, or 2:

- **Status 0** call at `0x141020286` is inside function `0x14101FD70–0x14102043A`. That function references GuildMatch UI controls `CancelBtn`, `GuildSearchBtn`, `AllViewBtn`, `NextBtn`, `PrevBtn`, `Search`, and `ApplyBtn`, and obtains a 64-bit value from an indexed collection entry. The exact button/action branch responsible for Status 0 is not yet isolated.
- **Status 1** call at `0x141021451` is inside `0x141021410–0x1410215C7`. The same function subsequently iterates party/list entries and invokes Status 2 at `0x14102159C` for their qword `+0x30` values. This establishes a Status 1 action followed by Status 2 operations over a collection, but not the business meaning of either status.
- **Status 2** call at `0x14102183F` is inside function `0x141021730–0x1410218D4`, whose diagnostic string is `GUILD_MATCH_UI::CGuildMatchAcceptDlg::onButtonEventNotify`. This places one Status 2 invocation in the GuildMatch Accept dialog's button-event path. The binary evidence does not distinguish whether the button event means accept, decline, or another action.
- Other Status 2 callsites are in collection/update loops and continue to pass qword PartyID values from objects at `+0x30`.

Task66 subsequently resolved the button branch: the Yes label invokes the Status 1 path; the No label directly invokes Status 2 for the selected Party. Status 2 also appears in collection operations, so this is a dialog-specific mapping rather than a universal enum definition. Task67 later identifies the Status 0 ApplyBtn/TeamList caller; its backend transition remains unknown.


## 9. Task65 — Raw 1469 body and dual PartyID source confirmation

Task65 disassembled the Client packet helper `0x14068F2D0` and confirms:

- For nonzero Status, packed outer 1885 / inner 1266 writes Int16 Status followed by an 8-byte qword read from Network Manager `+0x9450`.
- The separate raw 1469 packet writes Int16 Status followed by an 8-byte qword from caller-supplied `r8`.
- Therefore the raw-1469 body produced by this helper is 10 bytes total (2-byte Status + 8-byte PartyID).
- Status 0 caller `0x141020286` supplies a qword from an indexed record offset `-0x30`.
- Status 1 caller `0x141021451` supplies `[rbx+0x98]`.
- Status 2 in the GuildMatch Accept dialog at `0x14102183F` supplies `[selectedItem+0x30]`; collection loops at `0x141021B92` and `0x141021BD3` also supply qwords at entry `+0x30`.

This strengthens the distinction between manager-held PartyID and caller-selected/list PartyID. Their equality and exact semantics remain unproven. Keep raw 1469 fail-closed until Status 0/1/2 actions and server state transitions are understood.


## 10. Task66 — Accept dialog button labels narrow Status 1/2 semantics

The Client function `GUILD_MATCH_UI::CGuildMatchAcceptDlg::onButtonEventNotify` at `0x141021730` compares the dialog button text against literal `"Yes"` and `"No"`:

- The Yes branch (`esi == 3`, text `"Yes"`) invokes `0x141021410`; that helper sends Status 1 at `0x141021451`, then iterates Party/list entries and sends Status 2 for their `+0x30` qwords.
- The No branch (`esi == 2`, text `"No"`) resolves the selected item, loads `[selectedItem+0x30]`, sets Status 2, and calls `0x14068F2D0` at `0x14102183F`.

This supports naming these as **Yes-path Status 1** and **No-path Status 2** for this dialog only. It does not establish a universal meaning for Status 2 because that status is also used by collection loops. Status 0 remains unresolved; server-side state transitions remain unproven.


## 11. Task67 — Status 0 is the ApplyBtn TeamList path

The caller at `0x141020286` is reached from the `ApplyBtn` label branch in `0x14101FD70–0x14102043A`. That branch parses `TeamList`, indexes a record using stride `0xB0`, loads qword `[record-0x30]`, sets Status 0, and calls `0x14068F2D0`.

This identifies Status 0 as the **ApplyBtn / selected TeamList entry** path. It does not establish the backend state transition beyond that UI label. The separate CancelBtn branch invokes `0x14101FBC0`, not the raw-1469 helper.


## 12. Task68 — enableMakeGuildParty setting gate

The Client helper `0x14068F2D0` resolves ServerSetting key `enableMakeGuildParty` (assembled from the 16-byte block at VA `0x141B8E170` plus its four-byte tail at `0x141B8E180`) with default `"true"` constructed on the stack. If the resolved value equals literal `"false"` (VA `0x141B52568`), the helper skips the direct raw-1469 send. This is strong feature-context evidence for the Make Guild Party family, but not a definition of its backend status transitions.


## 14. Server-side follow-up — constrained Raw1469 routing

The earlier decision in this inventory to keep Raw1469 fail-closed is superseded by the later implementation recorded in Task57 Section 12. The server now preserves the full Int64 PartyID at the R187237 boundary, validates the canonical high DWORD and positive low DWORD, resolves exactly one live RoomKind79 mirror on the caller's RoomServer, and only then forwards the low room key through the existing internal RoomServer message.

This does not treat all PartyIDs as aliases for the caller's ACK1991 value. The request may carry a selected TeamList party ID; the resolver must find that exact target among the current room mirrors. Malformed, unknown, ambiguous, cross-RoomServer, self, and same-guild targets remain rejected.

Status values 0–3 are admitted because the client callsite inventory and UI-path investigations identify those as the observed set. The legacy RoomServer behavior remains unchanged: status 1 follows its acceptance branch; non-1 values follow its existing notification branch. Runtime verification is still required before claiming the full GuildMatch interaction works.

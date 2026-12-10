# Task77 — Raw80 sender lifecycle: Lobby GuildJoinGuide path and room-timing boundary

## Scope

Trace the four direct callers of the standalone Raw80 helper `0x14141B4D0`, with emphasis on caller `0x14102BD4E`, which was previously associated with `lobby\\Lobby_GuildJoinGuide.gui`. Determine the UI context of Raw80 and reassess whether the binary proves its timing relative to RoomServer room entry.

Client binary: `/mnt/data/trgame_unpacked.exe`  
SHA-256: `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
Image base: `0x140000000`

## Executive findings

1. The direct caller at `0x14102BD4E` is inside a UI function that constructs/loads the exact asset `lobby\\Lobby_GuildJoinGuide.gui` at VA `0x141D4F6E0`. It then calls the standalone Raw80 helper with `EDX=79`, `R8D=81`, and `R9B=1`.
2. A second caller at `0x141028FF9` also references the same `Lobby_GuildJoinGuide.gui` asset and calls the same helper with runtime values from an object at `[r14+0x58]` and `[r14+0x5C]`.
3. Therefore Raw80 is not exclusively a request emitted from an already-entered GuildMatch room. At least one confirmed sender path belongs to the Lobby GuildJoinGuide UI. This identifies the UI context, but does not by itself prove whether the account has already entered a RoomServer room when the user activates the control. The Server must not impose a room-state precondition until that temporal relationship is proven.
4. This does **not** prove the exact PartyID value for ACK1991. Task70's shared manager slot proof remains valid, but the Lobby sender may run before a new MyPartyInfo response for the room being requested. The existing MyPartyInfo-derived qword remains only a candidate until its lifecycle is linked to this Lobby request.
5. The Server Raw80 handler has been adjusted so room state is diagnostic context only. It still validates the exact four-byte body and withholds ACK1991.

## 1. Lobby GuildJoinGuide caller at 0x14102BD4E

Caller function begins at `0x14102BB10`.

Relevant string construction:

- `0x14102BDA1` sets a string length of `0x1E`.
- `0x14102BDA7` loads the source address `0x141D4F6E0`.
- `strings -a` maps the corresponding file string to `lobby\\Lobby_GuildJoinGuide.gui`.

The caller checks several client/UI state fields before entering the Raw80 path:

- `[rdi+0x5430]` is constrained by subtracting 3 and accepting only values 3 or 4.
- `[rdi+0x5618]` must be nonzero for the branch that reaches the Raw80 request.
- If `[rdi+0x55EC] == 1`, then `[rdi+0x55D8]` must not be positive for that branch.
- It then calls `0x1400E8870`, obtains the GuildMatch subobject via `0x141562010`, and constructs the request.

Exact argument setup:

| VA | Instruction / value |
|---|---|
| `0x14102BD3D` | `R9B = 1` |
| `0x14102BD40` | `EDX = 0x4F = 79` |
| `0x14102BD45` | `R8D = 0x51 = 81` |
| `0x14102BD4E` | Calls `0x14141B4D0` |

Task74 established that EDX is the four-byte Raw80 body value, while R8D is a separate condition-table key. Thus this Lobby GuildJoinGuide sender emits Raw80 body Int32 79 after its local condition/state checks.

The function's asset reference and caller context establish a Lobby UI path. They do not, by themselves, prove whether a user may have a stale/current PartyID from an earlier session.

## 2. Second GuildJoinGuide caller at 0x141028FF9

Caller region `0x141028EAC–0x141029022` also references `0x141D4F6E0`, the same `Lobby_GuildJoinGuide.gui` asset.

Before sending, it:

- checks the global manager's `+0x5618` state,
- enters a branch that calls `0x141028840`,
- obtains the same GuildMatch subobject through `0x141562010`,
- passes `[r14+0x58]` as EDX and `[r14+0x5C]` as R8D,
- sets `R9B=1`,
- calls `0x14141B4D0`.

This is a second dynamic-value caller in the same Lobby GuildJoinGuide resource flow. The values are runtime fields; their product-level meaning remains unresolved.

## 3. Other two direct callers

The two other direct callers remain:

- `0x140164287`: EDX = `[rbx+0x08]`, R8D = `[rbx+0x04]`, R9B = `[rbx+0x10]`.
- `0x1401672F4`: same field arrangement from the corresponding object.

Both obtain the shared GuildMatch subobject via `0x141562010` before calling `0x14141B4D0`. This task did not positively identify their top-level UI resource or prove their precise room/lobby timing. Do not generalize the Lobby asset finding to every caller.

## 4. Helper behavior and absence of a current-room precondition

At `0x14141B4D0`, the helper:

- saves EDX as the request value and R8D as the separate condition key,
- checks a global context at `+0x180`,
- obtains/initializes a GuildMatch subobject at `[global+0xAD80]`,
- runs the condition lookup using R8D,
- constructs Raw80 followed by the four-byte EDX value,
- submits the packet through `0x1406705A0`.

The helper does not read a current RoomServer room ID or require the MyPartyInfo manager qword `+0x9450` to be populated before sending. ACK1991's success callback separately validates that manager qword as non-sentinel and positive.

This separates the request precondition from the response-success precondition: the Client can send Raw80 through a Lobby UI callback, while the success continuation later requires a usable PartyID state. The precise room-entry timing is not established by this helper.

## 5. Consequence for Server identity/lifecycle

The earlier Server-side diagnostic classified `account_not_in_room`, `room_mirror_missing`, or `guildmatch_room_id_missing` as the apparent reason for withholding ACK. The new caller evidence shows that these are not valid Raw80 request rejection reasons.

A Lobby UI callback sends Raw80, but the current disassembly does not prove whether that callback fires before or after the server has moved the account into a RoomServer room. Therefore:

- Do not reject Raw80 because `Account.InGame == false`.
- Do not require `CurrentRoomId` or a RoomServer room mirror to parse the request.
- Do not use the current room's `GuildMatchRoomID` as the ACK1991 value solely because it is available.
- Continue recording room state only as optional diagnostics.
- Keep ACK1991 withheld until the PartyID owner/source and Lobby request lifecycle are proven.

## 6. Server change

Updated `AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs`:

- Kept invalid-frame rejection and exact four-byte body validation.
- Kept explicit LE Int32 parsing.
- Replaced room-dependent `reason` classification with `reason=request_binding_unverified`.
- Added `inGame` to diagnostics.
- Kept RoomServerID, RoomKindID, GuildMatchRoomID, and room ID as context-only observations.
- Did not add ACK1991 or any room-state gate.

No speculative PartyID source or RoomKind semantics were introduced.

## 7. Remaining work

1. Trace the parent `CTRGuildMatchLobbyUI::showDialog` and determine the exact event sequence between GET_GUILD_INFO_REQ/ACK and the JoinBtn1 Raw80 callback (Task79 continues this).
2. Identify the object owning the Lobby GuildJoinGuide's runtime fields and determine when the Client populates them.
3. Trace the manager `+0x9450` value across Lobby entry, GuildMatch UI opening, room creation, MyPartyInfo receive, and room leave.
4. Establish whether the Raw80/ACK1991 exchange returns a pre-existing GuildMatch party identity, allocates a new identity, or retrieves a room/session identity.
5. Only then implement the ACK value and Raw1469 server-side ownership/status transitions.

## Verification and limits

- Re-disassembled caller `0x14102BB10–0x14102BF78`.
- Re-disassembled caller `0x141028EAC–0x141029022`.
- Re-disassembled helper `0x14141B4D0` and confirmed the request body write remains UInt16 Raw80 + Int32 EDX.
- Verified the GUI asset string in the binary string table and its VA mapping.
- Inspected the current Server handler and adjusted only diagnostic interpretation.
- No C# build, full Node acceptance run, live Client test, or successful GitHub Actions run is claimed.

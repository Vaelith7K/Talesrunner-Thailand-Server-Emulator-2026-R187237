# R188607 MissionInfo Request Field +0x0C — Structural Analysis

Date: 2026-12-15
Client: `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Branch: `work/r187237-room-inner-opcode-compat`
HEAD before this documentation update: `4fbeee81ab6535e64e2d4f3d67d09aacf908cb8e`

## Finding

The first DWORD in the 12-byte Reward Step request payload is sourced from `[MissionInfoAccessorResult + 0x0C]`. It must not be named `MissionType`, `CategoryID`, or another semantic field without more evidence.

### Accessor path

- Request method: `0x1400F8830`.
- MissionInfo accessor: `0x141726D80`.
- Accessor searches the shared MissionInfo tree at context `+0x50` by MissionID.
- It returns the address of the stored MissionInfo payload at RB-tree node `+0x28`.
- The request method reads the DWORD at payload `+0x0C`, then packs it as DWORD 0 of the request; MissionID is DWORD 1 and StepIndex is DWORD 2.

### Parser object construction

The MissionInfo parser begins at `0x141720480` and inserts descriptors into context `+0x50`.

For each descriptor it:

1. Allocates a `0xC8`-byte payload object.
2. Loads the RB-tree sentinel pointer from the MissionInfo context tree header.
3. Initializes the payload object's first three QWORDs (`+0x00`, `+0x08`, `+0x10`) from that sentinel pointer.
4. Initializes the following tree-header size/flag field at `+0x18`.
5. Stores a parsed DWORD at `+0x20`.
6. Initializes a nested tree at `+0x28`.
7. Inserts the payload object into the outer MissionInfo tree.

Therefore payload DWORD `+0x0C` overlaps the high 32 bits of the QWORD pointer stored at payload `+0x08`. That QWORD is initialized from the MissionInfo context tree's sentinel pointer; it is not shown being parsed from a scalar MissionInfo CSV column in this path.

## Consequence

The request's first DWORD is pointer-derived in the inspected object layout, not an established business field. It may be a stable high-word value in the current 64-bit Client process, but static analysis alone does not establish its runtime value or whether the Server validates it.

Do not decode it as a MissionType or use it as a reward-selection key. Keep the wire field named `MissionInfoPayloadPlus0C` (or an equivalent neutral name) until a live packet or additional Client code proves its value/meaning.

## Remaining proof

- Obtain a runtime packet capture for raw 1651 and record the first DWORD across multiple MissionIDs/sessions.
- Trace any runtime writer to the payload tree header to establish whether the pointer value can change after load.
- Locate the actual MissionInfo resource/parser schema, which was not present in the research-repository paths checked in this increment.
- Do not change Server request parsing or add a semantic enum for this DWORD yet.

## Verification boundary

Static disassembly only. No Server source changes, opcode approvals, SQL changes, build, runtime test, or Live Client verification.

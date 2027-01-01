# G01 — R188607 Client binary static verification: PartyType parser and Atelier GUI assets

Date: 2027-01-01
Client artifact: Library file `trgame_unpacked(1).exe`
SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Size: 50,590,720 bytes
Format: PE32+ x86-64, ImageBase `0x140000000`

## 1. Artifact identity

Materialized the exact Library executable and computed SHA-256. It matches the previously recorded Client binary hash; the static addresses below are therefore tied to this exact artifact, not an assumed build.

The executable's ASCII strings include these Atelier resources:
- `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui`
- `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui`
- `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui`
- `gui3/2025_Atelier/Lobby/2025_Atelier_TeamJoin_%s_%d.gui`
- `MyAtelierBtn`

This proves the binary knows the dedicated Atelier child resource names/paths. It does not by itself prove which GUI bytes the installed Client currently loads or how the parent GUI route resolves at runtime.

## 2. PartyUserInfo parser — direct disassembly

At `0x14079CC00` the function:
1. Calls the common packet reader for a 4-byte result/status into `[rbp-0x79]`.
2. Tests the result at `0x14079CC45–0x14079CC47`; nonzero branches to the error path.
3. At `0x14079CC4D`, forms destination `manager + 0x9788`.
4. At `0x14079CC54`, sets read length to 2.
5. At `0x14079CC5D`, calls the common packet reader with that destination and length.
6. Reads the next 2 bytes into `manager + 0x978A` at `0x14079CC62–0x14079CC72`.
7. Reads the event row count as a 4-byte value only after those header fields.

Thus, when status=0 and the raw327 parser is actually entered, PartyType is consumed into manager+0x9788 before the nested event rows. This matches the Server serializer's status Int32 + PartyType Int16 + SubPartyType Int16 header.

## 3. TypeID47 root gate and GUI readiness

At `0x140D3F574`, the Client reads WORD [manager+0x9788]. It compares that value against the dialog object's lower and upper bounds at `this+0x1EC` and `this+0x1EE`; values outside the configured range branch to the no-load path.

If the range check passes:
- `0x140D3F59D–0x140D3F5AC` prepares the GUI route/load arguments.
- `0x140D3F5AC` calls `0x1413E1CA0` (GUI/resource load path).
- `0x140D3F5B1` stores the returned root pointer at `owner+0x30`.
- `0x140D3F5B5–0x140D3F5B8` rejects a null root.

The readiness helper at `0x140D3FFF0`:
- reads root pointer from `owner+0x30`;
- returns false if null;
- otherwise returns bit 1 of `DWORD [root+0x18]` (shift right 1, mask 1).

This gives a clean runtime discriminator: first verify PartyType at the root gate; if valid, verify the GUI load return and readiness bit separately.

## 4. Direct references to manager+0x9788 found in the binary

A full objdump text search for direct references to `+0x9788` found:
- `0x1406C6513`: direct DWORD initialization of manager+0x9788 to the current zeroed register value during manager initialization.
- `0x140790660`: a 2-byte packet read into manager+0x9788 in the login-side parser. The current Server LOGIN_OK serializer intentionally sends zero in this field.
- `0x14079CC5D`: 2-byte read into manager+0x9788 in the PartyUserInfo parser.
- `0x14079D4CC`: 2-byte read into manager+0x9788 in the PartyJoin ACK parser.
- Other direct xrefs found in this search are reads/comparisons, not immediate stores.

This is not a proof that no indirect writer exists; it is a direct-instruction cross-reference inventory. The PartyJoin ACK parser is a separate potential writer, but the current R188607 login path intentionally avoids sending JoinOK merely to populate empty membership.

## 5. Server wire path cross-check

Server source confirms:
- logical 358 `eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK` → raw 327 in `protocol-maps/R188607/agent_tx_broad.tsv`.
- `ClientConnection.SendAsync(NetPacket)` applies `Profile.Tx.Resolve` inside `EncryptPacket` before encryption/framing.
- Existing Jan 1 runtime evidence parsed the submitted raw327 ACK body as PartyType148/SubPartyType0, with EventType34 row.

The write submission does not prove remote socket delivery or Client parser execution. No opcode or ACK rewrite is justified from this static pass.

## 6. Priority remains the GUI child-route mismatch

The separate resource report already proves that the Atelier parent GUI snapshot routes:
- SelectMode to the 2024 Nightmare SelectMode child despite an Atelier-specific child existing.
- Sylinder to the 2024 Nightmare Sylinder child despite an Atelier-specific child existing.

The executable's strings independently confirm that the Atelier-specific SelectMode and Sylinder resource names exist in this Client artifact. Therefore the next work remains:
1. Verify the installed Client's parent GUI bytes against the Research resource blob.
2. If matching, make a reversible copy with the two routes changed to the Atelier-specific child paths, repack/reload, and visually verify Join_1..Join_10.
3. Click Join_1 and capture raw207.
4. Only then continue QuickJoin/RoomKind/MapInfo server work.

Do not rework PartyType, PlayerCount, Season Schedule, or raw327 mapping as the next step.

## Verification boundary

- Confirmed by local SHA-256, PE identification, objdump disassembly, and strings extraction from the exact Library executable.
- Confirmed by GitHub source/resource readback.
- No debugger/live Client run, GUI repack, Server build, DB mutation, or runtime UI verification was performed.

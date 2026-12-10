# Task68 — R187237 Raw 1469 enableMakeGuildParty Setting Gate

**Client:** R187237 unpacked binary  
**SHA-256:** `caa4328d361ede1756525f198a17c5834a78d0f9ae6354213b96580fc1f95922`  
**Branch:** `work/r187237-room-inner-opcode-compat`

## Executive result

The configuration gate inside Client helper `0x14068F2D0` is now identified by its literal ServerSetting key:

`enableMakeGuildParty`

The helper constructs a setting lookup with default string `"true"`. If the resolved setting value is exactly `"false"`, it skips the direct raw-1469 send. Otherwise it constructs and submits raw opcode 1469.

This is strong evidence that raw 1469 belongs to the Client's Make Guild Party feature path. It does not by itself define the status state transitions or establish that the setting is equivalent to any server-side enable flag.

## 1. Exact string evidence

The helper at `0x14068F2D0`:

- Builds the setting-key string from Client read-only data at VA `0x141B8E170`.
- The string at that address is `enableMakeGuildParty`.
- The four bytes at `0x141B8E180` are the final four characters `arty` of the key; the complete key is assembled from the 16-byte block at `0x141B8E170` plus this four-byte tail.
- The default string `"true"` is constructed on the stack at `[rsp+0x60]` by writing DWORD `0x65757274` (little-endian bytes `true`) and a null terminator at `[rsp+0x64]`.
- The helper resolves the setting through the Client ServerSetting lookup path.
- It compares the returned setting value against literal `"false"` at VA `0x141B52568`.

The diagnostic format at `0x141C063A8` is `not found ServerSettingKey : %s(default:%s)`, confirming the lookup is for a named ServerSetting key with a supplied default.

## 2. Raw 1469 branch behavior

The control flow is:

1. Construct and submit packed outer 1885 / inner 1266 for nonzero Status, with Int16 Status and manager-held Int64 at Network Manager `+0x9450`.
2. Resolve ServerSetting `enableMakeGuildParty`, default `"true"`.
3. If the setting value equals `"false"`, skip the direct raw-1469 packet.
4. Otherwise submit raw 1469 with Int16 Status and caller-supplied Int64 PartyID.

Status 0 skips step 1 but still reaches the setting lookup and can send raw 1469 when enabled.

## 3. Interpretation boundary

Supported:

- Raw 1469 is controlled by Client setting `enableMakeGuildParty`.
- The default setting value in this helper is `"true"`.
- Raw 1469 body for this helper is Int16 Status + Int64 caller-supplied PartyID.
- The packed inner-1266 packet uses the manager-held PartyID and is separate from raw 1469.

Not established:

- Whether Server setting and Client-side default are synchronized at runtime.
- Whether every raw-1469 sender is governed by this same helper.
- The server-side state transition for Status 0/1/2/3.
- Whether manager PartyID and caller PartyID are always distinct or sometimes equal.

## 4. Server implementation decision

This is enough to name the raw-1469 family as a Make Guild Party feature request family in documentation, but not enough to implement state transitions. Keep server handling fail-closed until the Server-side ownership and lifecycle contract is specified.

## Validation

Static disassembly and read-only string inspection of the uploaded R187237 Client. No live Client test, C# build, Node test execution, or successful GitHub Actions run is claimed.

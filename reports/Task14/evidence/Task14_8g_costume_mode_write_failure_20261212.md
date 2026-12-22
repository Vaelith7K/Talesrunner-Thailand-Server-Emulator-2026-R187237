# Task 14.8g — Costume Mode write-failure handling (2026-12-12)

## Scope
MyRoom only. No GuildMatch, Shop, opcode mapping, or Stats changes.

## Source finding
`Handle_SaveCharSetting` first persists the Real and Costume wear halves through `MyRoomSetCharacterSetting(..., true, true, false)`. If the wire Costume Mode differs from the current account mode, it then makes a separate call with `bChangeRealAvatar:false`, `bChangeCostumeAvatar:false`, and `bChangeAvatarMode:true`.

The second call's boolean result was previously ignored. `MyRoomSetCharacterSetting` returns false when `usp_myRoomSetCostumeModeSetting` throws/fails. The handler nevertheless merged the requested mode into account memory and sent the normal SaveCharSetting success ACK. That allowed a failed DB mode write to appear successful in memory until reload/reconnect.

## Change committed
The handler now checks the mode-only call result. If it fails:
- It logs the failed requested mode and prior mode.
- It restores the incoming mode field to the account's previous mode before `MergeWireKeepMaxIntoAccount`.
- The successful Real/Costume wear writes remain successful; no attempt is made to roll them back.

This keeps in-memory mode aligned with the last known persisted mode rather than claiming an unconfirmed mode transition.

## Change Flags decision
The three Change Flags are still read and ignored by the handler. This is not a new regression: the same behavior exists in the original baseline commit `1ee6667a84437648b3a072d8992383b394f2ba31`. Existing Thai suit-apply compatibility comments and measured record routing support keeping both avatar halves in the save path for now. Do not change this without new Client evidence.

## Verification status
- Source patch: committed.
- Source-level acceptance check: added to `tools/tests/r187237_myroom_savecharsetting_parser_acceptance.js`.
- Release build: not run, per Owner's instruction to defer build until the MyRoom repair set is complete.
- Live Client test: not run.
- Live DB procedure existence/definition for `usp_myRoomSetCostumeModeSetting`: not independently verified in the latest supplied Navicat evidence. If this procedure is absent or its update fails, the new handler now preserves the old in-memory mode and emits a warning instead of silently switching only in memory.
- No database mutation performed by this workflow.

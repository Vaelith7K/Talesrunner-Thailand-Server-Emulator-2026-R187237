# Task 14.8g — R187237 SaveCharSetting flags and persistence audit

Date: 2026-12-12  
Active target Client: R187237  
Branch: `work/r187237-room-inner-opcode-compat`  
Scope: source-only inspection of AgentServer SaveCharSetting. No build, no live client test, no DB mutation.

## 1. Client evidence already established

The Task 14.8f disassembly report records three mode/change bytes emitted before the Real Transform Map, Avatar Diff Vector, and Costume Transform Map. Their write sites are:

- `0x1406BDE96–0x1406BDEBF`
- `0x1406BDECC–0x1406BDEF5`
- `0x1406BDF02–0x1406BDF28`

The main serializer is `requestSaveCharacterSetting` at `0x1406BD7F0`. The disassembly confirms the bytes are emitted, but the currently tracked report does not establish the semantic name or polarity of each byte. Captured frames show the values vary independently; that alone is not enough to assign meanings safely.

## 2. Current server behavior (confirmed source)

In `AgentServer/AgentServer.Packet/MyRoomHandle.cs`, `Handle_SaveCharSetting`:

1. Reads `m_bIsUseCostume`.
2. Skips one byte.
3. Reads three additional booleans but discards their values.
4. Initializes `bChangeRealAvatar=true`, `bChangeCostumeAvatar=true`, `bChangeAvatarMode=false`.
5. Parses the three tail sections in the client-confirmed order.
6. Calls `checkInvalidItemDescNum` for Real and Costume independently.
7. Persists Real and Costume using their separate procedures.
8. If the in-memory Costume Mode differs from the incoming mode, performs a separate mode-only persistence call.
9. If the mode-only write fails, restores the previous in-memory mode before merging the wire wear values.
10. Recalculates item attributes, refreshes dye mapping, sends success, and updates RoomServer avatar state when the account is in a room.

The handler does not call `SanitizeSuitApply`. That helper remains present but dormant.

## 3. Stored-procedure and sentinel alignment

The live Real Avatar procedure supplied by the Owner uses `65535` as KEEP and zero as a clear value; the incorrect `transAcWrist` upper-bound predicate was corrected directly by the Owner in Navicat.

The supplied Costume Avatar procedure also uses the `65535` KEEP sentinel and permits zero as a clear value.

The C# persistence arguments are bound separately for Real and Costume, including Expansion, Wrist, Booster, and Tail. The memory overlay helper likewise skips only `ushort.MaxValue`, allowing zero to clear the corresponding in-memory slot.

The Owner reports that `usp_myRoomSetCostumeModeSetting` was replaced successfully with an atomic upsert on 2026-12-12. This workflow has not independently queried the live definition.

## 4. Why the dormant sanitizer was not re-enabled

Commit `fc440acefd569abcf80f60c45255338f12a1de56` introduced a heuristic path that can move wear data from the Real half into the Costume half based on Costume Mode and relative worn-part counts. Commit `aa22d372cb4d387dfaa3bc5a56b4aab82042cb75` explicitly restored the prior two-half parsing/persistence path and removed that routing call.

Re-enabling the heuristic without first proving the three flag meanings and the exact Client conditions would risk reintroducing the Real/Costume layer swap. The current audit therefore makes no behavior change based on those flags.

## 5. Current conclusion

- Tail order and bounds: client-confirmed and implemented.
- Real/Costume procedure parameter routing: source-confirmed.
- Costume Mode persistence: source path exists; Owner reports DB upsert applied.
- Change-flag semantics: emitted by Client and consumed (read) by Server, but semantic mapping remains unproven in the tracked disassembly evidence.
- Sanitizer: dormant by design in the restored handler; do not reconnect based solely on the current heuristic.
- No Release build or live Client acceptance has been performed.

## 6. Next bounded investigation

Inspect the three flag-byte stores at the listed serializer addresses and trace their source variables backwards to the UI/apply actions that set them. Record each byte's semantic name and polarity, then correlate against the existing captures. Only after that should the handler decide whether to use those values for selective persistence. Preserve the currently working Real/Costume separation until that proof exists.

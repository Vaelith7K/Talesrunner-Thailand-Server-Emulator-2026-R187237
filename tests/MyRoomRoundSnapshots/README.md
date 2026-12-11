# MyRoom round-by-round source snapshots

This is an isolated reference/test folder. It does not modify `main` or `work/r187237-room-inner-opcode-compat`.

## How to use

1. Download this folder's snapshot files into a separate local directory (PowerShell command below).
2. Back up the current `AgentServer/AgentServer.Packet/MyRoomHandle.cs`.
3. Copy **one** snapshot's `MyRoomHandle.cs` into the working tree at a time.
4. Build and test the same in-MyRoom action sequence, then restore the backup before trying the next snapshot.
5. Do not combine snapshots or copy the diagnostics snapshot together with parser experiments unless that is the specific test.

The snapshots are complete source files, not partial patches. The active working branch remains unchanged by this test branch.

## Snapshot matrix

| Folder | Source commit | What it represents | Test purpose |
|---|---|---|---|
| `00-original-baseline-1ee6667` | [1ee6667](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/1ee6667a84437648b3a072d8992383b394f2ba31) | Initial repo MyRoom implementation; original pair-list reader before Task 14.8-D guard | Historical baseline only |
| `01-4byte-guard-02a78db` | [02a78db](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/02a78dbfb224039a76e32abb5806731e7af251c9) | Legacy 4-byte `(slot, kind)` pairs, separate Real and Costume lists; malformed count is rejected instead of clamped/walked | Compare legacy parser with original baseline |
| `02-8byte-parser-783b764` | [783b764](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/783b7649b7e84bdcf9cf3de68a333ef3046c1e7d) | New 8-byte record parser: flags, character, slot, kind; one combined record list routed to Real/Costume by flags | Test only if the 4-byte parser is proven not to decode the client frame |
| `03a-8byte-costume-route-v1-9156650` | [9156650](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/9156650ac34166a947908e5a322a757158508e25) | First Costume-mode heuristic: when Costume mode is ON and the selected outfit appears in Character half, move its wear data and part map to Costume | Test first routing heuristic |
| `03-8byte-costume-route-v2-927821c` | [927821c](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/927821c398f962698d5959f75d4889ecb4f8b903) | Revised Costume-mode heuristic; exact same source blob as active-branch experiment [fc440ac](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/fc440acefd569abcf80f60c45255338f12a1de56) | Test revised routing heuristic |
| `04-8byte-without-route-582a30a` | [582a30a](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/582a30a81031a14133dd073d99b006a293cde834) | Keeps 8-byte parser but removes heuristic Real-to-Costume cross-routing | Compare parser-only vs parser+route |
| `05-restored-4byte-current-aa22d37` | [aa22d37](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/aa22d372cb4d387dfaa3bc5a56b4aab82042cb75) | Current working branch restoration: separate legacy 4-byte Real/Costume pair reads; no 8-byte parser and no cross-routing heuristic | **Recommended first test** |
| `06-status-diagnostics-627946a` | [627946a](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/627946a242e60b92feda753ff6d05cb7217a9070) | Separate diagnostic branch adding MyRoom status reset/confirm logs and DB result counts; not an equipment parser fix | Optional diagnostics test only |
| `07-task14.8B-equip-path-2b60832` | [2b60832](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/2b60832ddb9551321b250cbb55bacd97d7165564) | MyRoom `Handle_ItemOnOff`: removes the first-item 58018 swallow and adds a refusal ACK outside a room | Isolate Task 14.8-B equip handling |
| `08-task14.8C-refusal-silence-b765a6e` | [b765a6e](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/b765a6ed31023d9d785f842a132735f2702006be) | Changes failed equip/unequip refusal back to no response; parser unchanged | Compare Task 14.8-C refusal behavior |

## Related changes outside the SaveCharSetting parser

These are separate concerns and should not be mixed into the parser A/B test:

- [2b60832 — Task 14.8-B](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/2b60832ddb9551321b250cbb55bacd97d7165564): changed `Handle_ItemOnOff` in `MyRoomHandle.cs` (removed the one-time 58018 swallow and added an out-of-room refusal ACK); also changed `CubeHandle.cs`, `ShopHandle.cs` (NULL guards for gift list reads), `Account.cs` (removed `ChangedTalesBook`), and `BroadTestMappingSet.cs` (storage-list TX mapping). This was not a SaveCharSetting parser change.
- [b765a6e — Task 14.8-C](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/b765a6ed31023d9d785f842a132735f2702006be): removed the refusal ACK for failed equip/unequip attempts; SaveCharSetting parser unchanged.
- [02a78db — Task 14.8-D](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/02a78dbfb224039a76e32abb5806731e7af251c9): changed only the SaveCharSetting part-list malformed-count handling in MyRoomHandle; no 8-byte parser was added by this commit.
- [627946a — status diagnostics](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/627946a242e60b92feda753ff6d05cb7217a9070): status reset/confirm request and DB diagnostics only; no change to stat calculation formula or SaveCharSetting parser.
- Item transform lookup guard experiment was reverted by [06db4c7](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/06db4c7a7322a00c5fc7f417a77e4bf2a84f5494). It is not part of the current working MyRoom parser snapshot.
- GuildMatch trace instrumentation [11b03f9](https://github.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/commit/11b03f90e1d7dd1e29986ff79dd5008e5a40baf9) is separate; it added metadata-only tracing and RoomServer readiness logs, not MyRoom save behavior.

## Test order

1. `05-restored-4byte-current-aa22d37` — first, because this is what the active working branch currently contains.
2. `01-4byte-guard-02a78db` — compare with the earlier guarded 4-byte parser. These two files are currently byte-identical (same blob SHA).
3. `00-original-baseline-1ee6667` — only if you specifically want to compare the original pre-guard behavior.
4. Only after the legacy parser is demonstrated to fail to decode a captured client request, test `02`, then `04`, then `03` to isolate the 8-byte parser and routing separately.
5. To test the separate equip/unequip behavior, compare `07` then `08`; do not mix these with SaveCharSetting parser tests.
6. If the routing hypothesis is specifically under test, compare `03a` (first routing) and `03` (revised routing) only after parser format is established.
7. Keep `06` out of the parser tests unless the issue is specifically Stat Reset/Confirm.

## Download to a separate local folder (does not switch branches)

```powershell
$root = "C:\Users\PC\Desktop\sa\MyRoom-Round-Tests"
$branch = "test/myroom-round-snapshots"
$base = "https://raw.githubusercontent.com/Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237/$branch/tests/MyRoomRoundSnapshots"

$folders = @(
  "00-original-baseline-1ee6667",
  "01-4byte-guard-02a78db",
  "02-8byte-parser-783b764",
  "03a-8byte-costume-route-v1-9156650",
  "03-8byte-costume-route-v2-927821c",
  "04-8byte-without-route-582a30a",
  "05-restored-4byte-current-aa22d37",
  "06-status-diagnostics-627946a",
  "07-task14.8B-equip-path-2b60832",
  "08-task14.8C-refusal-silence-b765a6e"
)

New-Item -ItemType Directory -Force -Path $root | Out-Null
foreach ($folder in $folders) {
  $dest = Join-Path $root $folder
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Invoke-WebRequest -Uri "$base/$folder/MyRoomHandle.cs" -OutFile (Join-Path $dest "MyRoomHandle.cs")
}
Write-Host "Snapshots downloaded to $root"
```

## Important interpretation

The active branch's restored `MyRoomHandle.cs` at `aa22d37` and the 4-byte guarded source at `02a78db` have the same blob SHA. The 8-byte parser is a distinct experiment and is not the default. No snapshot here changes the database or SQL procedures. Build and live-client test results must be recorded by the operator; this folder makes no claim that any snapshot has passed runtime testing.

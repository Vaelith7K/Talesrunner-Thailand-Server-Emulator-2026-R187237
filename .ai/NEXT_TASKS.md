# CURRENT G01 NEXT ACTION — static Client gate/visibility trace for Atelier (2027-01-01)

**Primary goal:** resolve Lobby Event → 2025 Atelier blank/empty page by reading the R188607 Client executable's conditions and comparing them with Emulator behavior. Continue static analysis. Do not assign debugger, x64dbg, Visual Studio, or other Client-side steps to the user.

## Confirmed SelectMode local path

- Type47 constructor `0x14016C050–0x14016C08A` passes SelectMode GUI, `Atelier_roominfo.txt`, and `Atelier_mapDropList.data` to `0x140D4DA10`; controller is stored at owner `+0x60`.
- SelectMode stores RoomInfo path at controller `+0x98`, child GUI pointer at `+0x10`, and local row/list containers at `+0x58/+0x68/+0x78`.
- Parent root invokes child controller vtable `+0xB8` at `0x140D3FB32`.
- `0x140D4DE80` loads the SelectMode child GUI using `0x1413E1CA0` at `0x140D4DEFA`; null result enters cleanup and skips RoomInfo population.
- On non-null child GUI, local RoomInfo load runs through vtable `+0x130` at `0x140D4DF76`, implementation `0x140D4A440`, which calls ResourceManager/file helper `0x14020A920` and returns Boolean.
- Only on true does vtable `+0x158` run at `0x140D4DF8F`, implementation `0x140D4A600`, which materializes local resource rows into controller containers.
- Outer controller `+0xBC` update-enable is initialized to 1. The separate nested object at outer `+0xD0` has its own +0xBC initialized to 0; do not conflate them.
- `0x140D4EA20` / `0x140D4EC00` performs a later room-state overlay using Client live-room collection `manager+0x9778`. This is separate from the local creation of base Join_1..Join_10 controls.
- Exact resource details and proof boundary: `reports/R188607/G01_Atelier_SelectMode_Local_Resource_Gates_and_Server_Separation_2027-01-01.md`.

## Next static-only research actions

1. Continue tracing Type47 parent root activation after `0x140D3F510`: the calls that attach/bind the Parent GUI, request readiness, and set parent/window visibility. Identify the exact Client conditions that can leave the root hidden even when PartyType and root resource gates pass.
2. Continue tracing how the SelectMode child is attached to Parent Frame `SelectMode`, and which later state/visibility conditions can suppress it. Use the static disassembly and the known GUI resource control hierarchy.
3. Trace the Sylinder optional branch only to establish whether its failure can affect the whole Parent page or only the Sylinder panel. Do not infer from raw2170 that the child loaded.
4. Compare any proven Client-side Server-data gate with already observed G01 logs/handlers. Change Server/DB only after a specific unmet contract is found; do not add speculative ACKs.

## Keep separate / do not repeat

- PartyType 148, useCompetitionEvent34 ClientVisible, Schedule, PlayerCount, broad opcode mapping, and current ACK serializers have already been checked; do not retest or change them without new contrary evidence.
- No raw207 QuickJoin request has been observed. Do not insert guessed RoomKind or MapInfo rows before a click/request and authoritative row values exist.
- Keep TR Auction raw2170 command4/command5 analysis separate from the Parent GUI display gate.
- Keep Kind19 SeasonPass row and rollback ledger separate pending that sub-UI test.
- Type155, paused raw220 TypeSelect/TeamSelect, and all other work groups remain out of scope while G01 is active.

**No action is currently required from the user.** The next work continues from the supplied Client binary statically; no debugger installation, runtime pointer capture, SQL change, or source modification is requested.

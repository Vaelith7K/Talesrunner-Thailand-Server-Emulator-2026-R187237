# R188607 EventChannelBtn Native Name-Dispatch Trace

- Date: 2026-12-23
- Target Client: R188607
- Client artifact: `trgame_unpacked(1).exe`
- SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
- Research repository: `Vaelith7K/TalesRunner-R188607-Server-Research`
- Research revision: `9be91d63932e102f3f6e887f44d81dd665279d94`
- Server repository/branch: `Vaelith7K/Talesrunner-Thailand-Server-Emulator-2026-R187237` / `work/r187237-room-inner-opcode-compat`
- Scope: native Lobby UI lookup and name-dispatch evidence for the visible Event Channel control.
- Evidence level: static PE string-xref and disassembly inspection. No runtime click trace or live Client test.

## 1. Native control lookup

The exact Client string `SubLobbyFrame/EventChannelBtn` is referenced by the native code at VA `0x14123CCB4`, inside the function range `0x14123C0A0–0x14123E3C4`.

At the reference:
- The code builds the exact 0x1D-byte control path.
- It passes that path to the native GUI lookup helper at `0x1416D72A0`.
- The returned control pointer is stored in the Lobby UI object at offset `+0xEC8`.

This establishes that the native Lobby UI initialization path looks up the named sub-control and retains its resolved control pointer. It is stronger than the prior resource-only observation, but it does not by itself prove which callback is attached to the pointer.

## 2. Native name-dispatch branch

The exact string `EventChannelBtn` has a code reference at VA `0x141242FC8`, inside function range `0x141242760–0x1412440AA` (range recovered from the PE exception-function table). The Client RTTI contains the exact nested lambda type string `.?AV<lambda_1>@?LO@??onButtonClick@CTRLobbyUI@@MEAA_NVCGUIControlID@@VCCommandID@@@Z@` at file offset `0x2916710`; this identifies the containing callback family as `CTRLobbyUI::onButtonClick`, whose encoded signature returns bool and takes `CGUIControlID` and `CCommandID`. Therefore the exact EventChannelBtn string comparison is in the native `CTRLobbyUI::onButtonClick` method, not merely an unrelated name-match routine.

The matching branch begins at `0x141242FD9`. Its observed direct actions include:
- local Lobby UI cleanup through `0x141061A80`;
- a state check/update using the Lobby UI state field at object offset `+0xF40`;
- cleanup/update of a child component at `+0x2CF8`;
- further local UI refresh/state helpers, including `0x141244960` and `0x141245040`.

No direct call to the named `CTRNetPlayManager::openEventChannel` symbol or `CTREventChannelLoader::loadFile` appears in this matching branch's direct call sequence. The string symbol's presence elsewhere in the executable is not evidence that this branch calls it. Indirect calls inside helpers have not been assigned an Event Channel opening meaning.

## 3. Combined conclusion

The static evidence now establishes both:
1. native Lobby UI initialization resolves `SubLobbyFrame/EventChannelBtn` and stores the resulting control pointer at `+0xEC8`; and
2. the native `CTRLobbyUI::onButtonClick` method contains an exact `EventChannelBtn` branch.

Still **not proven**:
- that the visible `EventChannelBtn` resource instance is the same object resolved by the native lookup in the active runtime layout;
- the exact event-system registration edge from that control pointer to the `CTRLobbyUI` name-dispatch method;
- that the name-dispatch branch opens the Event Channel selector or calls `CTRNetPlayManager::openEventChannel`;
- that the branch's helper calls cause selector population, Type47 factory selection, or any server request.

Do not wire the button to `GoToPark_169`, `openEventChannel`, `LobbyBtn`, or a guessed callback. Keep the native control registration → selector edge unresolved until a complete callback-registration chain or a click-correlated runtime trace is available.

## 4. Next trace

1. Resolve the GUI event registration path for the control pointer stored at `CTRLobbyUI+0xEC8`, including the callback target and any generic callback/lambda bridge.
2. Trace the selector open/population method and identify whether the EventChannelBtn branch reaches it through an indirect helper.
3. If static registration cannot be proven, use one live click-correlated trace that records control callback entry, selector construction/population, PartyType at activation, `loadGUI` outcome, and raw2170 command4 on the same connection/session.

## 5. Verification boundary

- Client SHA-256: verified against the materialized executable.
- Native path string reference and control lookup call: statically verified.
- EventChannelBtn name-dispatch string reference and direct branch: statically verified.
- Callback registration edge: unresolved.
- Selector open/population edge: unresolved.
- Server source/build/DB/live-client behavior: unchanged and not verified by this report.

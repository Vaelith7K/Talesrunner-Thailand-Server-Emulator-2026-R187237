# CURRENT G01 NEXT ACTION — runtime proof of Atelier child GUI load and attachment (2027-01-01)

**Primary goal:** fix Lobby Event → 2025 Atelier blank/empty page. Type47 RootReady is strongly corroborated by the post-gate Group23→Auction request pair. The direct static child-resource contract is now consistent; the remaining discriminator is runtime return/lookup/visibility state.

## Confirmed static contract
- Parent GUI Research blob `5282d6ebec169a4de6b76452642d3c81837b2216`, version6, has actual Frame controls `SelectMode` (file offset1587) and `Sylinder` (offset1265).
- Exact native resource paths:
  - SelectMode: `gui3/2025_Atelier/Lobby/2025_Atelier_SelectModeDlg.gui`, VA `0x141CD9AB8`.
  - Sylinder: `gui3/2025_Atelier/Lobby/2025_Atelier_Lobby_SylinderDlg.gui`, VA `0x141CD9908`.
- SelectMode resource blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, version6, root `2025_Atelier_SelectModeDlg`, contains Join_1–10, DisJoin_1–10, JoinMapTitle1–10.
- Sylinder blob `11a812345b23471a2e1f31dc38959a283b0ac932`, version6, root `2025_Atelier_Lobby_SylinderDlg`, contains MyAtelierBtn / TierImg / TierName.
- Type47 constructor `0x14016C050–0x14016C08A` passes SelectMode GUI path, Atelier_roominfo.txt and Atelier_mapDropList.data to `0x140D4DA10`; controller stored at owner+0x60.
- Parent root loader `0x140D3F510` calls the SelectMode controller vtable+0xB8 at `0x140D3FB32`.
- SelectMode method `0x140D4DE80` calls generic GUI loader at `0x140D4DEFA`, stores RAX at controller+0x10.
- Sylinder lookup key is resolved by `0x1416D6C70` at `0x14016CF34`; null branch goes to `0x14016D074`. If found, child loader wrapper `0x1400C46F0` calls generic loader at `0x1400C4730`, stores returned RAX at owner+0x248. If child non-null, native code binds its rectangle then looks up MyAtelierBtn at `0x14016D02B`.
- Generic GUI parser `0x1416EBE70` rejects only versions >6. The three inspected GUI files are version6 and pass that specific version gate.
- Parent SubDlgRouteJ/N still contain old 2024 Nightmare paths, but direct Type47 code supplies dedicated 2025 Atelier child paths. Active effect of those route strings is still unproven; don't patch them blindly.

## Required runtime discriminator
1. **SelectMode:** at `0x140D3FB32` confirm controller invocation; at `0x140D4DEFA` record generic loader return RAX at `0x140D4DEFF`; inspect `[owner+0x60]+0x10`. If null, trace resource resolution/parser `0x1416EBC10` / `0x1416EBE70`. If non-null, inspect Join_1–10 / JoinMapTitle1–10 attachment and visibility.
2. **Sylinder:** at `0x14016CF34` record lookup result at `0x14016CF39`; if non-null, break at `0x1400C4730`, record return at `0x14016CF82` and owner+0x248; if non-null, check MyAtelierBtn lookup at `0x14016D030` and callback attachment.
3. **If both child pointers and bindings succeed:** inspect root/display activation and visibility/handoff, not Server ACKs or PlayerCount.
4. Keep TR Auction command5 separate; field semantics remain unproven. Do not fabricate its ACK.

## Do not change
- No PartyType/useCompetitionEvent/PlayerCount/Schedule/raw2117/ACK serializer/opcode-map changes.
- No DB MapInfo rows until raw207 exists and authoritative values are sourced.
- Do not patch Parent SubDlgRouteJ/N solely because their strings are stale; direct native paths are confirmed.
- Keep Kind19 test row and rollback ledger until the separate SeasonPass UI test concludes.

Detailed report: `reports/R188607/G01_Atelier_Direct_Child_GUI_Resource_Contract_and_Loader_Gate_Audit_2027-01-01.md`.

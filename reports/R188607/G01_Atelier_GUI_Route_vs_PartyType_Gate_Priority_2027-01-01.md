# G01 — Atelier GUI route is the next blocker, not PartyType (2027-01-01)

Target: R188607 / 2025 Atelier
Server repository branch: `work/r187237-room-inner-opcode-compat`
Client resource repository: `Vaelith7K/TalesRunner-R188607-Server-Research` / `main`

## Purpose

Reconcile the recent PartyUserInfo/TypeID47 gate investigation with the already confirmed Atelier parent-child GUI route evidence. This report sets the correct next-work priority. It does not patch the Client resource pack or Server implementation.

## Server-side PartyType path is already internally consistent

Current source readback:

- `AgentServer/AgentServer.Packet/CompetitionEventHandle.cs`: blob `41444a574655c31448886aeb5eff4312806e4c36`
- `AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs`: blob `e4ed264dbcd25aa5d69afa9f70f2a19069bd8cde`
- `AgentServer/AgentServer.Network.Connection/ClientConnection.cs`: blob `87c481b008e9062745a30ad3cdfd137339e3608e`
- `AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs`: blob `72baf3793eeb60ab2081f0cf73f8970483d88a76`
- `protocol-maps/R188607/agent_tx_broad.tsv`: blob `3f9e19e4263d5391df4d8f5ea5f97708e01c43b2`

Confirmed TX mapping is logical 358 (`eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK`) → raw 327. The Client table and previous runtime capture agree: RX request raw957/logical65; TX ACK raw327/logical358. No opcode correction is indicated.

The current R188607 `Handle_PartyUserInfo` resolves membership for active EventType, emits PartyType/SubPartyType in the ACK header, and sends PlayerCount/Schedule after that ACK. The serializer writes status=0 then PartyType Int16 and SubPartyType Int16 before row count/records. `ClientConnection.SendAsync(NetPacket)` calls `EncryptPacket(payload)`, and `EncryptPacket` resolves the logical opcode through the connection's R188607 TX profile before framing. The durable TX event means Akka TCP write was submitted, not that the remote Client parsed/rendered it.

Latest recorded Jan 1 runtime evidence in the existing Atelier GUI route report:
- PartyUserInfo ACK raw327/logical358 body parsed as PartyType148/SubPartyType0, one EventType34 row.
- PlayerCount cacheCount=45; RoomKinds392–400 and 402 are present with Min1/Max8.
- Season Channel Schedule contains all ten Atelier RoomKinds.
- No raw207 QuickJoin request was present in the 64-entry history.

Therefore do not spend the next pass rewriting PartyType, PlayerCount, Season Schedule, or ACK opcode/serializer. Client parser/runtime proof remains a separate validation item, but there is a more upstream concrete UI route mismatch to address first.

## Client resource route mismatch — two exact cases

Research repository tree `main` was read directly. Exact resources:

1. Parent `gui3/2025_atelier/lobby/2025_atelier_lobby.gui`, blob `5282d6ebec169a4de6b76452642d3c81837b2216`.
   - Its SelectMode frame's `SubDlgRouteJ` targets `gui3/2024_nightmare/lobby/2024_nightmare_selectmodedlg.gui`.
   - Atelier-specific child exists: `gui3/2025_atelier/lobby/2025_atelier_selectmodedlg.gui`, blob `c6bdd72e24dea33d10919ac6c2435a5c26891358`, internal dialog `2025_Atelier_SelectModeDlg`, Join_1 through Join_10.
   - Referenced Nightmare child exists but has internal dialog `2021_EmotionIsland_SelectModeDlg` and Join_1 through Join_9.

2. Same parent’s Sylinder frame route `SubDlgRouteN` targets `gui3/2024_nightmare/lobby/2024_nightmare_lobby_sylinderdlg.gui`.
   - Atelier-specific child exists: `gui3/2025_atelier/lobby/2025_atelier_lobby_sylinderdlg.gui`, blob `11a812345b23471a2e1f31dc38959a283b0ac932`, internal dialog `2025_Atelier_Lobby_SylinderDlg`, with `TierImg`, `TierName`, `MyAtelierBtn`.
   - Referenced Nightmare child has internal dialog `2023_Blossom_Lobby_SylinderDlg` and has SeasonPass/Gauge controls instead of `MyAtelierBtn`.

This confirms two static parent-to-child route inconsistencies in the Research snapshot. The detailed prior report is `reports/R188607/G01_Atelier_Client_GUI_Route_Check_2027-01-01.md` (including resource hashes and room-entry contract).

## Correct next sequence

1. First establish whether the installed/running R188607 Client actually loads the same parent and child resource bytes as the Research repo snapshot. The research repo is a source of the files; its presence alone is not proof of the installed package version.
2. If exact hashes/bytes match, correct the two parent child-route strings to the Atelier-specific children in a reversible working copy, repack/reload the Client GUI resource pack, and verify that the SelectMode dialog opens and shows Join_1..Join_10. Do not modify the original source resources destructively.
3. After SelectMode is visibly open, click Join_1 only and capture raw207. That is the first point where AgentServer QuickJoin should be expected.
4. If raw207 arrives, continue with the already separate DB/Server blocker: RoomKind metadata and all seven Atelier MapInfo rows. Do not infer Server GameMode/Channel/PlayMode from Client RoomMode.
5. Keep PartyType Client parser/gate breakpoints as a fallback only if the SelectMode dialog still fails after the correct resource route is loaded.

## Evidence boundary

- Confirmed: Server ACK opcode mapping and header structure; prior runtime log submissions; static Client resource route targets and the existence/content distinction of the two correct Atelier children; absence of QuickJoin raw207 in the cited 64-entry capture.
- Not confirmed: installed Client hashes, actual live child-loader behavior, patched/repacked GUI runtime result, or a successful Join_1 request.
- No Server/DB/Client resource file was changed, and no build/repack/runtime test was performed in this pass.

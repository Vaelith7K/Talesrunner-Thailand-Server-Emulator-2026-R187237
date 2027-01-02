# R188607 — Royal Rumble ChannelInfo request/ACK contract (2027-01-02)

## Scope correction

The raw1463 / logical1811 request and raw350 / logical2055 ACK were investigated because they appeared near EventChannel initialization logs. Exact Client callsite and RTTI evidence show that this exchange belongs to the Royal Rumble competition-channel mode UI, not the TypeID47 / 2025 Atelier ten-stage list. It is therefore documented separately and removed from active G01 Atelier root-cause work.

## Client request contract

- Client sender: `0x1407296B0`.
- The sender writes logical opcode `1811` (raw1463), then an Int32 count, then exactly `count` Int32 IDs from the supplied vector.
- One direct caller is `0x140D0890F` inside the `CTRCompetitionChannelRoomModeUI` path.
- The class type descriptor resolves to `CTRCompetitionChannelRoomModeUI`.
- The `openUI` path uses Royal Rumble resources such as `gui/lobby/RoyalRumble/Lobby_RoyalRumble_Main.gui`, `Lobby_RoyalRumble_MapListDlg.gui`, `Lobby_RoyalRumble_MapButtonDlg.gui`, and `Lobby_RoyalRumbleGuideDlg.gui`.
- The same class resolves controls including `RumbleTime`, `CompetitionChannelMapListDlg`, `QuickJoinButton`, `MapTitle`, `NextRoomList` and `PrevRoomList`.
- The caller builds an Int32 vector from its current event/competition ID tree at `CNetClientManager+0x97E8` and passes that vector to the sender. This is not the Atelier RoomInfo local RoomKind list.

## Client ACK contract

- raw ACK `350` resolves to Client parser `0x14079DEC0`.
- It reads an Int32 result/status first.
- Only status `0` enters the success path.
- Success path reads exactly two Int64 values into `CNetClientManager+0x96D0` and `+0x96D8`, then calls the event receiver at vtable slot `+0x2008`.
- Any nonzero status takes the failure callback at slot `+0x2018` and does not read the two time values.

## Current AgentServer mismatch

Current `LobbyHandle.Handle_GetOfficialCompetitionOpenTime` reads one Int32 and discards it; the Client actually sends count followed by an Int32 ID array. The current handler does not read the IDs.

Current `GetOfficialCompetitionOpenTime_ACK` serializes Int32 status `1` followed by three zero Int32 fields. The Client therefore enters its failure callback and does not consume the two Int64 times required by its success parser.

This is a demonstrable request/ACK contract mismatch for the Royal Rumble Official Competition path. It is not evidence that TypeID47 Atelier is waiting for this ACK.

## Proof boundary

Confirmed:
- The raw1463 sender is reached from `CTRCompetitionChannelRoomModeUI` and its resource/control set is Royal Rumble.
- The request is count + Int32 ID array.
- The raw350 Client success discriminator is status zero, followed by two Int64 time fields.
- Current AgentServer request parsing and ACK serialization do not match those Client contracts.

Not established:
- The exact business meaning of every ID in the caller's `+0x97E8` tree.
- The authoritative Server/DB source and timezone semantics for the two Int64 values.
- Whether current `CompetitionEventPeriod_StartDateTime/EndDateTime` settings or another per-ID schedule source are appropriate. Do not substitute those settings without tracing the ID semantics.
- Any direct dependency between this Royal Rumble path and TypeID47 Atelier stage availability.

## Decision for G01

Park this as a separate R188607 compatibility issue. Do not change `GetOfficialCompetitionOpenTime_ACK`, its timestamps, or its DB source as part of Atelier work. Resume G01 from the TypeID47-specific Schedule/PartyUserInfo/PlayerCount/QuickJoin contracts and only connect other packets when the Client callsite proves a dependency.

No Server source, DB row, Client binary or resource was changed in this investigation. No C# build, deployment, or live Client test was performed.
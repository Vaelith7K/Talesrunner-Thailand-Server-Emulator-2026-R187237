# G01 — Atelier EventType34 PartyJoin and RoomKind follow-up (2026-12-30)

## Scope and rule

This records the user's SQL output following the EventType34 PartyJoin seed-contract investigation. R188607 Client behavior is the contract. EventType34 Atelier points are **personal**, not team-aggregated. Legacy EventType32/PartyType140 is a comparison only, not an implementation template to copy blindly.

## User-provided SQL evidence

1. Legacy event definitions include EventType32 / PartyType140. Existing event rows cover older EventTypes (including 19–32, with gaps); no EventType34 definition was returned.
2. GameData party rows include PartyType140 for EventType32. No EventType34 candidate was returned.
3. EssenCompetitionEventSubParty contains PartyType140 -> SubPartyTypes141 (Team A) and 142 (Team B).
4. GameDataCompetitionEventSubParty maps 141 and 142 with different legacy mapping values.
5. The queried membership result was empty for the user owning ItemNum132400.
6. No additional relevant result was supplied for this numbered query.
7. The returned legacy point/reward rows are for EventTypes 7, 19, 20, 21 and 22; they do not establish EventType34 Atelier reward thresholds or reward items. The many rows for 19–22 are legacy point-level definitions and must not be transplanted to EventType34.
8. No relevant result was returned.
9. `usp_getRoomKindID` selects `fdRoomKindID AS RoomKindID`, `fdGameMode AS GameMode`, `fdChannel AS Channel`, and `fdPlayMode AS PlayMode` from `essenroomkindid`.
10. `essencompetitionevent_playercount` has columns `fdRoomKindID` (PK), `fdMin`, `fdMax`, and `fdUse`. The returned index confirms a primary key on `fdRoomKindID`.

## Interpretation

- EventType32/PartyType140 is a useful legacy example of a **single main-party candidate**. It has two SubParty rows, 141 and 142, but this only proves the old event's faction/room subparty structure.
- Do not infer that Atelier EventType34 needs two score teams. The user's requirement remains personal score; no team aggregate or Team A/B point persistence is to be added.
- The GameData PartyJoin selection row and Essen event-definition row are separate inputs. Any compatibility path must satisfy both the selector and the AfterProcess membership resolver, or deliberately implement an R188607-only single-party adapter.
- Legacy reward rows for EventTypes 7 and 19–22 do not prove what the Atelier Type47 UI expects. No EventType34 reward seed is authorized by these results.
- The procedure body establishes the four RoomKind output fields, but the user has not yet supplied actual `essenroomkindid` values or player-count rows for Atelier RoomKinds 392–402. Thus Channel/PlayMode and enabled min/max capacity remain unproven.

## New read-only diagnostic committed

`database/diagnostics/G01_Atelier_RoomKind_PlayerCount_PartyJoin_ReadOnly.sql`

It requests:
- full column/index metadata for room-kind, player-count, event and membership tables;
- actual `essenroomkindid` rows and `essencompetitionevent_playercount` rows for RoomKinds 392–402;
- complete EventType32/PartyType140 and subparty comparison rows;
- deployed `SHOW CREATE PROCEDURE` for `usp_competitionEvent_partyJoin` and `usp_competitionEvent_partyJoin_AfterProcess`;
- current active event settings.

The script is strictly read-only: no DDL, DML, procedure calls or configuration changes.

## Proof boundary

Confirmed:
- EventType34 has no legacy DB definition in the queried rows.
- EventType32/PartyType140 is an existing legacy comparison with SubParty 141/142.
- EventType34 personal-score semantics are not to be replaced with team scoring.
- RoomKind channel/game-mode/play-mode are sourced from `usp_getRoomKindID` as defined above.
- Player count is keyed by RoomKindID and controlled by min/max/use columns.

Not confirmed:
- actual RoomKind 392–402 Channel/GameMode/PlayMode values;
- enabled player-count values for 392–402;
- exact deployed PartyJoin/AfterProcess selection and insertion behavior from the live procedure bodies;
- raw220 Client payload fields and whether the current legacy procedure can serve Atelier's one-party membership;
- any EventType34 reward thresholds or reward items.

## Next action

Execute the new read-only diagnostic and return the result sets, especially RoomKind 392–402, PlayerCount 392–402, and both SHOW CREATE procedure bodies. Then trace raw220 request fields against those procedure parameters and decide the smallest R188607-only single-party membership path. Do not seed PartyType148/149, SubParty, rewards or room caps from guesses. Keep raw1150 capture-only until membership and the atomic personal-score/item-debit transaction are proven.

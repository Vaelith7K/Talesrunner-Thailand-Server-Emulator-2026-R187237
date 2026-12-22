# R188607 Helper Type154 — Server Authoritative Progress Read Guard

Date: 2026-12-15
Target Client: R188607
Server branch: `work/r187237-room-inner-opcode-compat`

## Change

Updated `AgentServer/AgentServer.Holders/MissionHolder.cs` so MissionKind 15 progress updates for Condition Type154 no longer persist the client-submitted achievedPoint. The Server recomputes that condition from its existing Individual Game Record read contract.

### New read helper

`TryGetIndividualRecordDistance(userNum, out distance)`:

- Calls existing stored procedure `usp_IndividualRecordGetGame` with the known `userNum` parameter.
- Reads the already-used result column `fdDistance`.
- If the procedure returns no row, uses distance 0, matching the existing `LoginUserIndividualRecordGameRecord` serializer's zero-initialized snapshot behavior.
- If the DB operation throws/fails, returns false and logs the error. It does not fall back to client data.

The procedure body is not present in the repository. No schema or SQL behavior was invented.

### MissionKind 15 Type154 override

Inside `MissionHolder.UpdateByCondition` for kinds 2/3/15:

- Only when `kind == 15` and the submitted condition set contains a definition whose type is 154, the Server reads the Individual Game Record distance once.
- It calculates `distance / 100`, matching the Client Type154 evaluator's signed integer scaling.
- For an accumulative Type154 condition, it retains the greater of the previously persisted achievedPoint and the newly computed Server value.
- It persists this Server-computed value instead of the client-supplied value.
- If the authoritative DB read fails, it returns false. `Mission.Handle_UpdateMission` responds with `UpdateMissionFailed_ACK`; no client value is persisted for the failed request.
- Other condition types and mission kinds retain their previous behavior.

## Evidence supporting the change

- Client raw1989 `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY` has a 24-byte payload. The Client callback copies it into the Individual Record condition state and emits event (154,1).
- The second DWORD is the Server-returned `distance` field from `GameRoom_UpdateIndividualGameRecord`.
- Type154 evaluator reads state +0x08 (that second DWORD) and divides by 100.
- Existing AgentServer `LoginUserIndividualRecordGameRecord` calls `usp_IndividualRecordGetGame`, reads `fdDistance`, and serializes it as the second DWORD of the same six-field record.
- The Helper Mission23693 Type154 definition is accumulative.

Full receive/Server mapping: `R188607_Helper_Type154_IndividualGameRecord_Receive_And_Server_Crosswalk.md`.

## Scope and limitations

This is a narrow anti-forgery improvement for Type154 in the existing generic MissionKind15 progress update route. It does not implement the Helper Reward Step claim endpoint.

Still unresolved:
1. Server-owned StepIndex/cursor persistence and replay/concurrency protection.
2. Authoritative loading of Helper StepInfo thresholds in the Server process (the inspected MissionHolder loads ConditionGroup data but has no StepInfo loader).
3. Proven class-100 + class-2904 combined reward transaction and a player-facing class-2904 grant primitive.
4. Server validation for other Helper condition types; client-supplied achievedPoint remains unchanged for types other than 154.

No stored procedure, table, schema, opcode, ACK serializer, or production configuration was changed.

## Verification

- Static Client EXE disassembly and Server source crosswalk.
- Static source review of the new helper and kind15 branch.
- No Release build, unit/integration test, runtime, DB execution, packet capture, or live Client verification was performed.


## Additional boundary — legacy CompleteMission is not covered

The Type154 override runs when `MissionHolder.UpdateByCondition` is invoked for MissionKind15. It does not add Type154 to `MissionHolder.ConditionDBCheck`, whose existing switch still covers only types 12, 22, 26, 28, 37, 51, 75, 78, 94, and 113. `Handle_CompleteMission` calls that separate check and then `usp_mission_CompleteMission`; the procedure body is unavailable. Therefore this patch proves that new kind15 progress updates cannot forge Type154 achievedPoint, but it does not prove legacy completion eligibility is correctly gated by Type154 or that Reward Step claims are safe.

Also, old forged Type154 achievedPoint values persisted before this change may remain in the database. A future Reward Step claim handler must always re-read the authoritative Individual Record distance at claim time rather than trust cached or previously persisted condition progress.


## 2026-12-15 critical caveat — Type154 persisted distance is based on client-reported RaceDistance

The Type154 read guard is a Server-side persistence guard, not proof of authoritative movement:

- `GameRoomHandle.Handle_GameEndInfo` reads both RaceDistance and MapMaxDistance from the Client packet and stores them directly on Account/NormalRoom; no server-map validation is present in the method.
- `GameRoom_UpdateIndividualGameRecord` calls `usp_IndividualRecordUpdateGame` with `distance=User.RaceDistance` and sends the returned cumulative `distance` as the second DWORD of raw1989.
- Type154 consumes raw1989 DWORD #2 /100. The Type154 MissionHolder override reads the same persisted `fdDistance` via `usp_IndividualRecordGetGame`.
- `usp_IndividualRecordUpdateGame` C# call has no MapNum/MapMaxDistance parameter; SQL body is unavailable. Server MapInfo has no MapMaxDistance property. `GameRoomEvent` uses client-fed RaceDistance for finish/rank/drop and passes it to `usp_gameresultPlayer(raceRate)`.

Therefore the existing Type154 guard blocks direct client-supplied mission achievedPoint but does not block spoofed game-end RaceDistance. The metric is Server-persisted, not independently measured. Reward Step claim-time re-read is still necessary but is not sufficient for anti-cheat until game-end distance is validated using a proven Server-owned source. No safe clamp/maximum is established from current source. Do not call Type154 fully authoritative.

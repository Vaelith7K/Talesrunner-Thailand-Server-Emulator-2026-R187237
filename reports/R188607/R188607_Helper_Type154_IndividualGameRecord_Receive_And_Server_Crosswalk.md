# R188607 Helper Type 154 — Individual Game Record Receive and Server Source Crosswalk

Date: 2026-12-15
Target Client: R188607
Client EXE SHA-256: `9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4`
Client opcode CSV SHA-256: `0e79f33d391291d48376bb6585e6e6ed52a30c317ec1ab5ccc363ba32cc0397b`
Server branch: `work/r187237-room-inner-opcode-compat`

## Result

The raw receive source and Server-side data field for Helper Condition Type 154 are now cross-referenced:

- Client raw **1989**, `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`, has a fixed **24-byte** body.
- Its receive case calls `CTRNetEventHandler` vtable slot 292 (`+0x920`), function `0x1415ED490`.
- That callback copies the six-DWORD body into the Client Individual Record condition-state object at `+0x04..+0x1B`, then emits Client Mission event `(154,1)`.
- The Type154 evaluator uses Map Key 1 -> state DWORD `+0x08`, then divides by 100.
- Server serializers place the Individual Game Record `distance` field in the second DWORD. Thus the Client-side Type154 achieved value is **Server-returned individual-record distance / 100**.

This closes the previously unresolved Type154 raw receive and Server field-source edges. It does not yet implement a Server-side Helper step validator or establish the stored procedure's internal aggregation formula.

## 1. Client raw1989 receive parser

Generic Client receive dispatcher: `0x1406C7380`.
Opcode jump table: `0x1406E5B88`; dispatcher index is raw opcode minus 2.

For raw1989:

- Client CSV descriptor: `1989,eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY,b24`.
- Jump-table target/case: `0x1406D07CB`.
- Case calls stream-reader wrapper `0x140761DF0`.
- Wrapper sets `r8d=0x18` and enters common stream read primitive `0x1402DF230`.
- The parsed 24-byte object is passed to vtable offset `+0x920`.

The callback vtable is the RTTI-backed `CTRNetEventHandler` vtable:

- Vtable base: `0x141F51F08`.
- Complete Object Locator pointer at vtable[-1]: `0x142689728`.
- COL type-descriptor RVA resolves to decorated name `.?AVCTRNetEventHandler@@`.
- Slot292 at `0x141F52828` -> `0x1415ED490`.
- Slot293 at `0x141F52830` -> `0x1415ED570`.

Correction: an earlier intermediate note treated the subrange beginning at `0x141F52760` as a standalone callback array and called the two entries local slots25/26. That was an incorrect base calculation. It is a subrange of the `CTRNetEventHandler` vtable; the correct slots are 292/293. The prior conclusion that the table had no COL is withdrawn.

## 2. Callback A and Type154 field

Function `0x1415ED490`:

- Receives the parsed 24-byte record through RDX.
- Copies 16 bytes from payload +0x00 to state +0x04, then 8 bytes from payload +0x10 to state +0x14. Total copied: 24 bytes.
- When its session/state gate allows the update, it emits an 8-byte Client Mission event record containing DWORDs `154` and `1` through `0x1417224E0`.

The Type154 evaluator at `0x14172DC30` initializes and uses Map Key 1. The state map initializer `0x141104DE0` maps key1 to DWORD state +0x08. The evaluator scales the value by /100.

Therefore, the source for Type154 is payload DWORD +0x04 (the second DWORD) of raw1989.

## 3. Server raw1989 serializer and authoritative event boundary

Server sources:

- `RoomServer/RoomServer.Packet.Send/GameRoom_UpdateIndividualGameR.cs`
- `RoomServer/RoomServer.Packet/GameModeHandle.cs`
- `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs`
- `RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs`
- `RoomServer/RoomServer.Structuring/Account.cs`

`GameRoom_UpdateIndividualGameRecord`:

1. Calls `usp_IndividualRecordUpdateGame` with:
   - `userNum`
   - `clear`
   - `distance = User.RaceDistance`
   - `first`, `second`, `third`
2. Reads returned columns `playCount`, `distance`, `clearCount`, `firstCount`, `secondCount`, `thirdCount`.
3. Calls `WriteRoomOpcode(RoomOpcodes.eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY)`.
4. Serializes six Int32 values in this exact order:
   1. playCount
   2. distance
   3. clearCount
   4. firstCount
   5. secondCount
   6. thirdCount

`GameModeHandle.GameMode_MiniGame_RoundThread` sends this update to each player after the result path. The Client therefore receives the Server-returned individual-record distance in DWORD #2, exactly the field used by Type154.

Wire mapping:

- Server logical room opcode: `RoomOpcodes.eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY = 1451`.
- R188607 room translator maps raw1989 -> logical1451 and logical1451 -> raw1989.
- `RoomServer.Structuring.Account.SendAsync` detects `IsRoomOpcodePacket`, translates the logical room opcode through `RoomOpcodeTranslator.TryTranslateTx`, and wraps the inner packet before forwarding it to Agent.
- This establishes the RoomServer's R188607 TX path for the post-result update.

The procedure body for `usp_IndividualRecordUpdateGame` is not present in the inspected source. The C# caller proves the input and returned column names/order, but not whether the stored procedure adds, replaces, caps, or otherwise transforms distance. Do not invent that SQL behavior.

An AgentServer login snapshot serializer, `LoginUserIndividualRecordGameRecord`, independently reads `fdDistance` from `usp_IndividualRecordGetGame` and writes the same six-field order. Its send callsite was not established in this pass, so it is corroborating source only, not used as the runtime-path proof above.

## 4. Adjacent callback B — raw1124 Individual Miscellaneous

The adjacent callback is now also identified, correcting the earlier mistaken 24-byte copy length:

- Client raw1124 descriptor: `b32`.
- Receive case: `0x1406D0810`.
- Stream-reader wrapper `0x1407616B0` sets `r8d=0x20`, reading exactly 32 bytes.
- The case calls `CTRNetEventHandler` vtable slot293 (`+0x928`) -> `0x1415ED570`.
- Callback B copies two 16-byte blocks, total **32 bytes**, from RDX into state +0x1C..+0x3B. It does not emit the same Type154 event.

Server serializer `AgentServer/AgentServer.Packet.Send/LoginUserIndividualRecordMisce.cs` writes eight Int32 values for the Individual Miscellaneous record: SClassCount, AlchemistCount, LicenseChallengeCount, GrowthPotionCount, NutritionPotionCount, HarvestCount, EnchantCount, CleanCount. The R188607 outer opcode candidate table maps raw1124 -> logical874 (`eServer_INDIVIDUAL_MISCELLANEOUS_NOTIFY`).

This callback pair is therefore two distinct receive notifications updating adjacent parts of the same Client condition-state object:
- raw1989: six game-record DWORDs, Type154 event source.
- raw1124: eight miscellaneous-record DWORDs, no Type154 event emission.

## 5. Helper resource crosswalk

The verified Helper resource join contains one Type154 row:

| MissionID | GroupNum | ConditionNum | Type | Operator | GoalPoint | Accumulative |
|---:|---:|---:|---:|---:|---:|---|
| 23693 | 13284 | 62129 | 154 | 2 | 2,100,000,000 | true |

Mission23693 StepInfo thresholds are 100, 200, 500, 1000, 2000, 3500, 5000, 7000, 10000, and 15000.

The Type154 evaluator is fixed to Map Key1, so its metric is the Individual Game Record distance field divided by 100. The ConditionNum is not the map key. The large GoalPoint remains a separate condition-resource field; do not reinterpret it as the map key or infer SQL semantics from it.

## 6. Server implementation implications and remaining work

Proven now:
- Client raw1989 receive parser reads exactly 24 bytes.
- Callback and RTTI owner are identified.
- Type154 key1 maps to the second DWORD of that record.
- RoomServer post-result serializer writes the Server-returned `distance` as that second DWORD and has a verified R188607 room TX translation path.

Still unresolved:
1. Stored procedure body and exact persistence semantics of `usp_IndividualRecordUpdateGame` / `usp_IndividualRecordGetGame`.
2. A Server-side read/validation method that safely retrieves the authoritative distance for Reward Step claim time.
3. How to combine that source with the Helper MissionID step cursor and replay-safe item100/UserPoint2904 grant transaction.
4. Other Helper condition families' authoritative Server event sources.

Do not trust the generic kind15 client-supplied achievedPoint path as a Reward Step authorization source. The next implementation design should read the existing Server-owned Individual Game Record distance (using only the already observed procedure/result contract), convert it to the proven Client metric /100, and compare it against the Helper StepInfo threshold under a Server-owned claim transaction. Do not modify SQL or guess stored-procedure internals.

Verification: static Client EXE disassembly with SHA-256 verified; Client CSV descriptor cross-check; Server C# source and R188607 room TX translator validation. No build, runtime, DB, packet capture, or live Client test. No production source/opcode/SQL/config changed.


## Additional normal-room result callsite verified

A second, broader sender callsite was found in `RoomServer/RoomServer.Packet/GameRoomEvent.cs::Execute_GameEnd`:

- After computing player ranks and constructing/sending the game result, it iterates the result participants and sends `GameRoom_UpdateIndividualGameRecord` for each player.
- It then sends the corresponding `GameRoom_RewardResult`.
- This establishes the Individual Game Record update as part of the normal RoomServer game-end result path, not only the separate `GameModeHandle.GameMode_MiniGame_RoundThread` path.
- `NormalRoom` owns the authoritative room-side `PlayingMapNum`, `GameMode`, `RoomKindID`, and `RuleType` fields. The raw1989 Individual Record notification remains the six-DWORD record payload described above.

This additional callsite strengthens the Server source crosswalk. It does not reveal the SQL body of `usp_IndividualRecordUpdateGame` or the aggregation formula for distance.


## 2026-12-15 trust-boundary refinement — persisted distance is client-fed

The Type154 metric source is now cross-walked to the Server's Individual Game Record, but the input path is not independently authoritative:

1. `RoomServer.Packet.GameRoomHandle.Handle_GameEndInfo` reads `RaceDistance` (Single) and `MapMaxDistance` (Single) directly from the Client packet, then assigns them to `Account.RaceDistance` and `NormalRoom.MapMaxDistance`. The shown handler does not validate either value against server map metadata.
2. `RoomServer.Packet.Send.GameRoom_UpdateIndividualGameRecord` calls `usp_IndividualRecordUpdateGame` with `distance = User.RaceDistance`, then reads the returned `distance` and sends it as DWORD #2 of `eRoom_INDIVIDUAL_GAME_RECORD_NOTIFY`.
3. The Type154 Client evaluator reads that second DWORD and divides by 100. The AgentServer login snapshot independently reads `fdDistance` from `usp_IndividualRecordGetGame`.
4. The C# call to `usp_IndividualRecordUpdateGame` passes only `userNum, clear, distance, first, second, third`; it does not pass MapNum or MapMaxDistance. The procedure body is absent, so any internal validation/aggregation cannot be asserted.
5. `MapInfo` in this Server snapshot has no MapMaxDistance field. `MapHolder.LoadMapInfo` reads CanTimeAttack, RuleType, RewardLengthRate, GoalInLimitTime, PlayMode, Overhead, LimitLapTime, and RuleType_New only.
6. `GameRoomEvent` uses the client-fed RaceDistance for rank/finish/drop decisions and passes it as `raceRate` to `usp_gameresultPlayer`.

**Security consequence:** the MissionKind15 Type154 guard prevents direct forgery of `achievedPoint` through `Mission.UpdateMission`, but it does not prevent a client from inflating the underlying RaceDistance before the Server persists `fdDistance`. “Server-owned” here means persisted/read by Server, not independently measured or physically authoritative. Reward Step must re-read fdDistance, but must not treat it as cheat-proof until the game-end distance input is validated or replaced with a Server-derived distance. No safe clamp can be derived from current MapInfo because MapMaxDistance is absent there and the DB procedure bodies are unavailable.


## 2026-12-15 Type154 mission text and ten-step threshold resource cross-check

The Client research resource rows identify the sole Type154 Helper mission:

- MissionNum `23693`, Kind `15`, name `วิ่งสบายๆ Lv.%d`, description `ระยะวิ่งบรรลุ %dkm`.
- ConditionGroup `13284`, ConditionNum `62129`, Type154, operator 2, GoalPoint 2,100,000,000, accumulative true.
- `essenmissionstepinfo.txt` defines ten step thresholds: `100, 200, 500, 1,000, 2,000, 3,500, 5,000, 7,000, 10,000, 15,000`.
- Client Type154 evaluator uses Individual Game Record distance /100. The step thresholds are therefore compared to the post-scale Client metric; exact raw DB unit/aggregation remains subject to the unavailable `usp_IndividualRecordUpdateGame` body.

The Server currently has no StepInfo loader in `MissionHolder`; a Reward Step claim validator must load/provision these thresholds from verified resource data or an established Server DB source. Do not use the 2.1-billion GoalPoint sentinel as the step threshold.

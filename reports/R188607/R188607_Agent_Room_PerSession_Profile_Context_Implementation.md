# R188607 / Agent-to-Room Per-Session Profile Context — Implementation Record

Date: 2026-12-17

## Delivery

The RoomServer no longer needs to select an inner opcode table from the process-global `Conf.ClientProfileId` during a user's packet path. The profile is now carried from the owning Agent client connection in the private Agent-to-Room enter/create/farm envelopes and stored on the RoomServer session Account.

## Source changes

1. `AgentServer/AgentServer.Packet.RoomServer/RM_PlayerEnterRoom.cs`
   - Writes private marker `0x31465250` (`PRF1`) after the avatar-lock payload.
   - Writes `User.Connection.Profile.ProfileId` immediately after the marker.

2. `AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs`
   - Carries the same marker and profile on room creation, which uses `RM_CreateRoom_REQ`.

3. `AgentServer/AgentServer.Packet.RoomServer/RM_CreateFarmRoom_PlayerInfo.cs`
   - Carries the same marker and profile on farm entry/public-farm creation paths.

4. `RoomServer/RoomServer.Packet/GameRoomHandle.cs`
   - The shared `EnterRoomGetUserInfo` parser reads and validates the marker, validates the length, accepts only the supported profile IDs, and stores the value on the session Account.
   - The shared parser is used by normal room enter/create and FarmHandle enter/create-public-farm paths, so the same context contract covers those entry paths.

5. `RoomServer/RoomServer.Structuring/Account.cs`
   - Adds `ProtocolProfileId` to the Room session Account.
   - Room inner TX translation uses that session property.
   - Inner packets are dropped if the session has no supported profile; they are not emitted using a global/default profile.
   - GuildMatch room TX logging now reports the owning session profile rather than the process-global setting.

6. `RoomServer/RoomServer/AgentServer.cs`
   - Looks up the Room Account by Session before translating the incoming room-inner opcode.
   - RX translation uses that Account's `ProtocolProfileId`.
   - Missing/unsupported session profile fails closed.

7. `RoomServer/RoomServer.Structuring.Opcode/RoomOpcodeTranslator.cs`
   - Translation methods now require an explicit `profileId`.
   - The facade no longer reads `RoomServer.Conf.ClientProfileId`.

## Private envelope compatibility

The marker is inserted into Agent-to-Room internal messages, not client-facing wire packets. AgentServer and RoomServer must be deployed from compatible builds together. A RoomServer receiving an old/malformed internal envelope rejects it rather than attempting to interpret a room ID as a profile string or silently falling back to its process-global setting.

The marker is currently duplicated in three Agent packet serializers. A later cleanup may centralize the internal envelope writer once the NetMsg assembly/source ownership is resolved; no client protocol field was changed.

## Static verification performed

A source-level acceptance check was executed against the committed GitHub contents and passed all nine assertions:

- Room Account stores the profile.
- TX translation uses the session profile.
- Invalid/missing profile causes TX drop.
- Enter parser validates the marker and binds the profile.
- RX looks up the session before translation.
- Translator requires explicit profile and has no global profile read.
- All three Agent-to-Room entry serializers carry the same marker/profile.

The Node acceptance test is committed as:
`tools/tests/room_profile_session_context_acceptance.js`

The workflow `.github/workflows/r187237-room-compat-build.yml` now includes this test in its static-validation job.

## Remaining multi-profile blockers

This is a concrete Agent-to-Room context propagation implementation, not proof that mixed client profiles can already connect to one AgentServer process.

Confirmed remaining boundary:
- AgentServer `ProtocolProfile.Create` still constructs each ClientConnection profile from the process-wide `Conf.ClientProfileId`.
- The current Agent startup creates one client listener using `Conf.AgentPort`; the existing `AgentPort2` is not a second client-profile listener in the inspected startup path.
- LoadBalanceServer's client-facing connection handles the hash-check channel; it does not identify a client profile or route a client to a profile-specific Agent listener.
- RoomServer's inner translator is now session-scoped, but outer Agent RX/TX, handler dispatch, parser/serializer selection, and pre-login profile admission are not yet mixed-profile per connection.

Therefore, the next implementation batch must establish a trustworthy profile-selection mechanism before outer packet parsing. Candidate designs must be evaluated against the actual client connection handshake and deployment topology; do not infer a profile from an arbitrary opcode or payload shape. If the protocol provides no safe discriminator, use explicit profile-specific listener routing rather than ambiguous packet sniffing, then refactor Agent startup/connection construction and service registration around that routing.

## Verification boundary

No full Release solution build, process startup, database test, or live R187237/R188607 mixed-client test was run in this batch. The passing result above is a static source acceptance check only.


## Agent listener profile binding follow-up

The next boundary was advanced without enabling a second listener yet:

- `AgentServer.AgentServer` now has an overload that accepts an explicit `profileId`, validates it before binding, and passes it into each accepted `ClientConnection`.
- `ClientConnection` now has an explicit-profile constructor. Its legacy constructor delegates to the existing `Conf.ClientProfileId` setting, preserving current single-profile startup. The connection snapshot is built from the passed profile ID.
- Profile-dependent special outer dispatch in `ClientConnection` and packed-room special dispatch in `GameRoomHandle` now consult the connection's immutable `Profile.ProfileId`, not `Conf.ClientProfileId`.

This creates the source seam required for separate profile-bound listeners. The existing Form1 startup still creates only its configured listener; a second profile listener has not yet been enabled.

## Admission discriminator finding

The two checked-in outer opcode manifests currently assign identical initial login opcodes:
- `eServer_LOGIN_AUTH_REQ`: raw/logical `15/15` in both R187237 and R188607.
- `eServer_LOGIN_REQ`: raw/logical `1/1` in both R187237 and R188607.

The LoadBalance hash-check handler reads two 32-bit values and a length-prefixed hash string, then returns the hash-check result. It does not read or retain a ClientProfileId. Therefore, the first login/auth opcode alone is not a safe profile discriminator. The parsed LOGIN_REQ protocol-version field has not been proven unique between these two client builds and must not be treated as a discriminator without comparative packet evidence.

The static acceptance script now checks these shared login opcodes and the absence of a profile field in the current LoadBalance hash handler, in addition to the Agent/Room profile-context path.


## Follow-up static verification

After the explicit Agent listener constructor was added, the complete cross-service source assertions were re-run against the latest GitHub file contents: **18/18 passed**. These checks cover the three entry-envelope writers, Room parser/session storage, Room RX/TX profile selection, explicit Agent listener profile propagation, per-connection snapshot use, and the shared initial login opcodes / missing LoadBalance profile discriminator.

This is a manual source-level verification. The committed Node test has not yet been executed by GitHub Actions, and no C# build or live client test has been run.

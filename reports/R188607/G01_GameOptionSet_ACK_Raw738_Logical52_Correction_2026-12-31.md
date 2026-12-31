# G01 R188607 GameOptionSet ACK Wire Correction — 2026-12-31

## Verdict

A live R188607 capture showed a concrete opcode mismatch in the large GameOptionSet request path. The server accepted the Client request using the correct R188607 logical handler, but replied with the legacy R187237 wire number 803. Under the R188607 TX table, logical 803 resolves to raw 1549, whose native Client name is eServer_WEDDING_DIVORCE_REQ, not the GameOptionSet ACK.

The R188607 native GameOptionSet ACK is raw 738 / logical 52 (eServer_GAME_OPTION_SET_ACK). The server has been corrected to select logical 52 only for the R188607 profile and preserve the legacy 803 behavior for other profiles.

## Runtime evidence — uploaded diagnostics-20261231(2).log

Relevant connection: 51bd688b-000001, userNum 1, session 437191136, Profile R188607.

- 22:17:00.796 — TYPE47_SETTING_LOGIN: useCompetitionEvent=34, ClientVisible, DatabaseRow.
- 22:17:00.807 — ServerSetting logical 1200 → raw 193 submitted.
- 22:17:11.700 — RX raw 1423 → logical 429, payloadBytes 678, frameBytes 687.
- 22:17:11.710 — TX submitted raw 1549 / logical 803, payloadBytes 2, frameBytes 12.
- 22:17:11.712 — RX raw 2301 → logical 2306, payloadBytes 51.
- 22:17:11.715 — TCP_CONNECTION_CLOSED with Akka.IO.Tcp+PeerClosed, userNum=1, login=True, inGame=False, room=0. User clarification (2026-12-31): this Connect was manually closed by the user; this line is not a server/client failure symptom.

The uploaded capture's last connection-close line includes the timestamped 24-packet history. It shows the GameOptionSet request immediately followed by the two-byte/12-byte-frame TX submission using 1549/803, and then the Client's UDP statistics notification. The subsequent PeerClosed is explained by the user's clarification that they manually closed Connect; do not treat it as a failure or as evidence that the ACK caused a disconnect.

## Source crosswalk

1. tools/trgame_client_opcodes_R188607.tsv identifies:
   - raw 1423: eServer_GAME_OPTION_SET_REQ
   - raw 738: eServer_GAME_OPTION_SET_ACK
   - raw 1549: eServer_WEDDING_DIVORCE_REQ
   - raw 2301: eServer_UDP_STATISTICS_NOTIFY

2. AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs has:
   - new Entry("eServer_GAME_OPTION_SET_REQ", 1423, 429)
   - new Entry("eServer_GAME_OPTION_SET_ACK", 738, 52)
   - new Entry("eServer_WEDDING_DIVORCE_REQ", 1549, 803)
   - new Entry("eServer_UDP_STATISTICS_NOTIFY", 2301, 2306)

3. AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs has:
   - eServer_GAME_OPTION_SET_REQ = 429
   - eServer_GAME_OPTION_SET_ACK = 52
   - eServer_WEDDING_DIVORCE_REQ = 803
   - eServer_WEDDING_DIVORCE_ACK = 1652

4. AgentServer/AgentServer.Packet/LobbyHandle.cs, Handle_SetGameOption():
   - The 678-byte request enters the reader.Remaining >= 32 branch.
   - The handler reads the three length-prefixed fields (Macros, Options, Extra), then the two Int32 flags, persists the GameOptionPayload, and sends PackedEmptyAck.
   - Before the fix, the ACK was hardcoded as new PackedEmptyAck(803, last, 0, writeLast: false), a comment explicitly tied to the R187237 wire value.
   - ClientConnection.SendAsync(NetPacket) resolves the packet's logical opcode through Profile.Tx.Resolve(...). Thus logical 803 was translated to R188607 raw 1549, exactly matching the runtime trace.

## Correction committed

Source commit: 93d1d12e638f2d8869faf0093041301aeef53751.

Handle_SetGameOption() now selects:

- Profile R188607: (ushort)Opcodes.eServer_GAME_OPTION_SET_ACK (logical 52), which the R188607 TX table maps to raw 738.
- All other profiles: (ushort)803, preserving the existing legacy behavior.

The existing PackedEmptyAck body shape is unchanged: leading UInt16 opcode, zero extra Int32 count for this use, and writeLast:false. The fix changes only the profile-selected opcode.

## Acceptance test

Added tools/tests/r188607_game_option_set_ack_contract.js.

Test commit: b6f45a164acc2c89d5fdf18745e1ccb4c276eec7.

It asserts:
- The native ACK override is scoped to Profile R188607.
- R188607 chooses logical 52 via Opcodes.eServer_GAME_OPTION_SET_ACK.
- Non-R188607 profiles retain opcode 803.
- The R188607 table maps raw 738 ↔ logical 52.
- The R188607 table identifies raw 1549 / logical 803 as Wedding Divorce Request.
- The existing PackedEmptyAck serializer and profile TX resolver are still used.

The test was executed in a V8 harness with mocked, read-only file reads backed by the exact GitHub branch source; all 13 checks passed. The workflow was updated in commit 614923bc0ff2f675ba2737145d1f12eb0cd61d59 to run the test in the manual static-validation job.

## Proof boundary

- The raw/logical mismatch and faulty source callsite are directly established by the uploaded runtime trace, the R188607 native opcode manifest, the server enum, and the handler source.
- The incorrect ACK is proven independently by the raw/logical opcode tables and the handler callsite. The user manually closed Connect, so the PeerClosed event is not evidence of a failure and no causal link between the ACK and connection closure can be inferred. The capture does not establish whether this mismatch caused the blank Event UI.
- The corrected branch source and 13-check source acceptance are in GitHub.
- No Windows Release build, deployment, or post-fix Client runtime test has yet been performed.
- No database or Client binary changes were made.

## Next runtime discriminator

Build/deploy AgentServer from the latest branch HEAD and reproduce the same large GameOptionSet path. The new diagnostics should show:

TX_SUBMITTED ... logical=52 raw=738 map=True payloadBytes=2 frameBytes=12

While the session is active, verify whether the GameOptionSet response is processed and whether subsequent Event Channel / 2025 Atelier UI behavior changes. A later PeerClosed is neutral when it follows the user's intentional manual close. If the expected ACK is not submitted or the UI remains blank, use the timestamped recentPackets=[...] history to identify the next relevant RX/TX pair. No DB change or Client rebuild is required for this test.

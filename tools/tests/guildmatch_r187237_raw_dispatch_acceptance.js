'use strict';

// Static regression checks for the isolated R187237 GuildMatch raw-wire dispatch.
// These checks do not claim to validate unknown ACK payload layouts.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const handler = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const project = read('AgentServer/AgentServer.csproj');
const packedRoomHandler = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const roomServerHandler = read('RoomServer/RoomServer.Packet/RoomServerHandle.cs');
assert(packedRoomHandler.includes('if (innerWire == 1348)') &&
  packedRoomHandler.includes('ROOM_INNER_REGIST_MATCH_REQ_REACHED') &&
  packedRoomHandler.includes('Math.Max(0, num - 3)') &&
  packedRoomHandler.includes('dispatch=RoomServer'),
  'packed-room wire 1885 records inner GuildMatch request 1348 as metadata only before forwarding');
assert(!packedRoomHandler.includes('GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_INNER_REGIST_MATCH_REQ_REACHED", innerWire, Math.Max(0, num - 3), BitConverter.ToString'),
  'inner registration request body is not copied into diagnostic event data');
assert(roomServerHandler.includes('GuildMatch REGIST_MATCH_REQ handled') &&
  roomServerHandler.includes('readyNonMasterCount') &&
  roomServerHandler.includes('requiredPartyMembers') &&
  roomServerHandler.includes('canStart={5}'),
  'RoomServer records the readiness decision that controls the RegistMatch ACK boolean');

const trace = read('AgentServer/AgentServer.Network/GuildMatchProtocolTrace.cs');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const dispatch1642 = connection.indexOf('if (wire == 1642 && CurrentAccount.isLogin)');
const dispatch1306 = connection.indexOf('if (wire == 1306 && CurrentAccount.isLogin)');
const legacySwitch = connection.indexOf('switch ((Opcodes)num)', dispatch1642);
const dispatchMatchAction = connection.indexOf('if (wire == 1469 && CurrentAccount.isLogin)');
const dispatchStage = connection.indexOf('if (wire == 920 && CurrentAccount.isLogin)');

assert(dispatch1642 >= 0, 'raw 1642 GET_GUILD_INFO_REQ is intercepted');
assert(dispatch1306 >= 0, 'raw 1306 GUILDMATCH_PROTOCOL is intercepted');
assert(dispatchMatchAction >= 0 && dispatchMatchAction < legacySwitch &&
  connection.includes('Handle_MatchActionRequest(this, packetReader.Buffer, b)'),
  'raw 1469 reaches the dedicated validated Int16+Int64 PartyID handler before legacy dispatch');
assert(dispatchStage >= 0 && dispatchStage < legacySwitch &&
  connection.includes('GuildMatchR187237Handle.Handle_MyPartyInfoRequest(this, packetReader.Buffer, b);'),
  'bodyless raw 920 MY_PARTYINFO_REQ is intercepted and forwarded before legacy dispatch');
assert(!connection.includes('wire == 1459 || wire == 1469') && !connection.includes('wire == 920 || wire == 1459'),
  'approved raw 1459 is no longer consumed by the unmapped-stage gate');
assert(connection.includes('raw 1459 is now an approved R187237 RX mapping') &&
  connection.includes('eServer_GUILDMATCH_SEARCHING_PARTY_START_REQ'),
  'raw 1459 reaches the existing logical dispatch after the resolver');
assert(legacySwitch > dispatch1642 && legacySwitch > dispatch1306,
  'both raw GuildMatch routes run before the legacy logical opcode switch');
assert(connection.indexOf('eServer_TALESKNIGHT_ENTER_ADVENTURE_REQ') >= 0,
  'legacy collision remains documented in the connection dispatcher');
assert(project.includes('AgentServer.Packet\\GuildMatchR187237Handle.cs'),
  'new handler is included in the AgentServer project');
assert(project.includes('AgentServer.Packet.RoomServer\\AG_To_RM_GuildMatchMyPartyInfoRequest.cs'),
  'private RoomServer bridge packet is included in the AgentServer project');
assert(handler.includes('Handle_GetGuildInfoRequest') && handler.includes('Handle_Protocol'),
  'both raw-wire handlers exist');
const getInfoStart = handler.indexOf('public static void Handle_GetGuildInfoRequest(');
const getInfoEnd = handler.indexOf('public static void Handle_MyPartyInfoRequest(', getInfoStart);
const getInfoHandler = handler.slice(getInfoStart, getInfoEnd);
assert(getInfoHandler.includes('invalidFrameOrBodyLength={0} body=redacted') &&
  !getInfoHandler.includes('GetBodyHex(packet)') &&
  !getInfoHandler.includes('BitConverter.ToString'),
  'malformed lobby Get Guild Info requests log metadata only and never dump body bytes');
assert(connection.includes('if (wire == 295 && CurrentAccount.isLogin)') &&
  connection.includes('GameRoomHandle.Handle_EnterRoomForGuild(this, packetReader, b);') &&
  packedRoomHandler.includes('partyIdHigh == 1') &&
  packedRoomHandler.includes('currentAccount.LastGuildMatchRoomId == sourceGuildMatchRoomId'),
  'raw 295 is routed to the guarded paired-room resolver; the old generic withheld branch is no longer used');
const partyInfoHandlerStart = handler.indexOf('public static void Handle_MyPartyInfoRequest(');
const partyInfoHandlerEnd = handler.indexOf('public static void Handle_Protocol(', partyInfoHandlerStart);
const partyInfoHandler = handler.slice(partyInfoHandlerStart, partyInfoHandlerEnd);
assert(partyInfoHandler.includes('bodyBytes != 0') &&
  partyInfoHandler.includes('account.RoomServerID') &&
  partyInfoHandler.includes('new AG_To_RM_GuildMatchMyPartyInfoRequest(account.Session, account.CurrentRoomId, last)') &&
  !partyInfoHandler.includes('GetBodyHex(packet)') &&
  !partyInfoHandler.includes('BitConverter.ToString'),
  'outer MY_PARTYINFO_REQ validates an empty body and forwards only session/room metadata to RoomServer');
assert(trace.includes('rawOpcode != 1642 && rawOpcode != 1306 && rawOpcode != 1266 && rawOpcode != 1348 && rawOpcode != 1459 && rawOpcode != 1469 && rawOpcode != 295'),
  'validated Match Action milestones remain accepted by the metadata-only event trace allowlist');
assert(handler.includes('GetProtocolModeValue') && handler.includes('ulong value = 0;') &&
  handler.includes('value |= (ulong)packet[2 + i] << (8 * i)') &&
  handler.includes('case 4:') && handler.includes('return "Warzone"') &&
  handler.includes('case 9:') && handler.includes('return "FriendlyWar"'),
  'CSV b8 GuildMatch protocol value is decoded as LE64 with user-confirmed mode labels');
assert(handler.includes('packet.Length - 3'),
  'body sizing excludes the 2-byte opcode and trailing sequence byte');
assert(handler.includes('packet == null || packet.Length < 3 ? -1 : packet.Length - 3') &&
  handler.includes('length <= 0 ? (length == 0 ? "<empty>" : "<invalid-frame>")'),
  'truncated outer frames are distinguished from valid empty GuildMatch request bodies');
assert(handler.includes('BitConverter.ToString(packet, 2, length)'),
  'body capture excludes the opcode and trailing sequence byte');
assert(handler.includes('no ACK sent because the 646/1518 payload contract is not yet verified'),
  'unknown ACK layouts are not guessed or emitted');
assert(connection.includes('GuildMatchProtocolTrace.Rx(wire, num, packetReader.Buffer, ConnectionId)'),
  'decrypted RX frame is traced before dispatch');
assert(connection.includes('GuildMatchProtocolTrace.Tx(logicalOp, wireOp, packet, ConnectionId)'),
  'plaintext TX frame is traced before encryption');
assert(project.includes('AgentServer.Network\\GuildMatchProtocolTrace.cs'),
  'GuildMatch trace source is compiled');
assert(trace.includes('rawOpcode != 1642 && rawOpcode != 1306 && rawOpcode != 1348 && rawOpcode != 1459 && rawOpcode != 1469 && rawOpcode != 295'),
  'metadata event trace allowlist includes packed-room registration and Match Action milestones with sensitive-opcode filtering');
assert(trace.includes('rawOpcode != 295') && trace.includes('REDACTED_GUILDMATCH_ENTER_ROOM_BODY'),
  'GuildMatch room-entry trace records metadata but never captures the body that contains a password');
assert(trace.includes('captureBody ?') && trace.includes('bool captureBody = true'),
  'body capture can be explicitly disabled for password-bearing GuildMatch entry frames');
assert(trace.includes('rawOpcode == 646 || rawOpcode == 1518'),
  'trace captures GuildMatch ACK wires when emitted');
assert(trace.includes('sequence_byte') && trace.includes('body_len') && trace.includes('body_hex'),
  'trace records sequence byte and separates body from frame');
assert(!trace.includes('UserNum') && !trace.includes('GuildNum') && !trace.includes('EncryptKey'),
  'trace does not record account identifiers or cryptographic keys');
assert(connection.indexOf('packetReader.Decrypt(CurrentAccount.EncryptKey, CurrentAccount.XorKey);') <
  connection.indexOf('GuildMatchProtocolTrace.Rx(wire, num, packetReader.Buffer, ConnectionId)'),
  'RX trace runs after client-frame decryption');
assert(connection.indexOf('GuildMatchProtocolTrace.Tx(logicalOp, wireOp, packet, ConnectionId)') <
  connection.indexOf('Encrypt.EncryptServerPayload(CurrentAccount.EncryptKey, CurrentAccount.XorKey, packet)'),
  'TX trace runs before server-frame encryption');
assert(trace.includes('if (!Conf.ProtocolDebug || frame == null || frame.Length < 3 || CaptureRedactionPolicy.IsSensitive(rawOpcode, logicalOpcode))'),
  'trace is gated by ProtocolDebug, rejects incomplete frames, and applies sensitive-opcode redaction');
assert(trace.includes('CaptureRedactionPolicy.IsSensitive(rawOpcode, logicalOpcode)'),
  'trace retains the shared fail-closed sensitive-opcode guard');
assert(trace.includes('MaxFrameBytes = 4096') && trace.includes('truncated ? "yes" : "no"'),
  'trace has a bounded frame capture and explicit truncation marker');
assert(trace.includes('guildmatch_r187237_events.tsv') && trace.includes('EventHeader'),
  'handler milestones are written to a separate event trace with a stable schema');
assert(trace.includes('public static void Event(') && trace.includes('CaptureRedactionPolicy.IsSensitive(rawOpcode, rawOpcode)'),
  'handler event trace is ProtocolDebug-gated and applies sensitive-opcode redaction');
assert(handler.includes('1642_HANDLER_REACHED') && handler.includes('ack_suppressed_unverified_646_1518_contract'),
  '1642 handler records that it was reached and why no ACK was emitted');
assert(handler.includes('1306_HANDLER_REACHED') && handler.includes('dispatch=diagnostic_only'),
  '1306 handler records the decoded mode without claiming a gameplay action was performed');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 GuildMatch raw-dispatch regression checks');

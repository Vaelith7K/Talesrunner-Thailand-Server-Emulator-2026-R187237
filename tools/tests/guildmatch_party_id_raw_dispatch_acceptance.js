'use strict';

// Acceptance checks for the JoinBtn1 Raw80 -> legacy-compatible ACK1991 path and PartyID-based Raw295 paired-room entry.
// Task79/85 bind Raw80 Int32=79 to JoinBtn1 and MAKE_ROOM RoomKindID=79; unrelated Raw80 contexts remain fail-closed.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const agentAccount = read('AgentServer/AgentServer.Structuring/Account.cs');
const handler = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const project = read('AgentServer/AgentServer.csproj');
const csv = read('csv/trgame_unpacked_opcode.csv');
const parserReport = read('reports/Task58/Task58_R187237_GuildMatch_GetPartyID_ACK_Int64_Client_Parser.md');
const lifecycleReport = read('reports/Task59/Task59_R187237_GuildMatch_PartyID_Lifecycle_and_Status_Inventory.md');
const callbackReport = read('reports/Task61/Task61_R187237_GetPartyID_ACK_Success_Callback.md');
const raw80Report = read('reports/Task62/Task62_R187237_Raw80_GetPartyID_Request_Sender_Variants.md');
const myPartyIdReport = read('reports/Task63/Task63_R187237_MyPartyInfo_Int64_ID_MapKey.md');
const partyIdSourceReport = read('reports/Task71/Task71_R187237_PartyID_Source_and_Legacy_Party_Field_Separation.md');
const raw80BindingReport = read('reports/Task73/Task73_R187237_Raw80_GuildMatch_Caller_Binding_and_Int32_Request_Body.md');
const raw80ConditionReport = read('reports/Task74/Task74_R187237_Raw80_Request_Value_Condition_Gate_and_Compound_Namespace.md');
const partyIdScopeReport = read('reports/Task75/Task75_R187237_GuildMatchRoomID_Scope_and_AgentServer_Mirror.md');
const raw80FalsePositiveReport = read('reports/Task76/Task76_R187237_Raw80_Immediate_Store_False_Positive_Audit.md');
const raw80LobbyLifecycleReport = read('reports/Task77/Task77_R187237_Raw80_Lobby_GuildJoinGuide_PreRoom_Lifecycle.md');
const partyIdSlotAuditReport = read('reports/Task78/Task78_R187237_NetworkManager_9450_FullUse_and_BillingError_Overlap.md');
const lobbyRaw80LifecycleReport = read('reports/Task79/Task79_R187237_GuildMatch_Lobby_1642_ACK646_JoinBtn1_Raw80_Lifecycle.md');
const roomCreateRaceReport = read('reports/Task80/Task80_R187237_Raw80_RoomCreation_Async_Race_and_Pending_State_Repair.md');
const roomIdentityMirrorReport = read('reports/Task81/Task81_R187237_AgentServer_CurrentGuildMatchRoomId_Mirror_Synchronization.md');
const ack1991MakeRoomReport = read('reports/Task82/Task82_R187237_ACK1991_Success_MAKE_ROOM_REQ_and_Remove_1642_AutoCreate.md');
const preRoomPartyIdBoundaryReport = read('reports/Task83/Task83_R187237_ACK1991_PreRoom_PartyID_vs_MyPartyInfo_RoomID.md');
const raw80ToMakeRoomKindReport = read('reports/Task85/Task85_R187237_Raw80_RequestValue_to_MAKE_ROOM_RoomKindID_Dataflow.md');
const partyIdLowDwordConsumerReport = read('reports/Task86/Task86_R187237_PartyID_Wrapper_Opcode_and_Server_LowDWORD_Consumption.md');
const raw295PartyIdReport = read('reports/Task87/Task87_R187237_Raw295_EnterRoom_PartyID_Trailing_Field_and_Server_Consumption.md');
const raw295LifecycleReport = read('reports/Task88/Task88_R187237_Raw295_Room_Entry_State_and_Response_Chain_Audit.md');
const raw295BoundsReport = read('reports/Task89/Task89_R187237_Raw295_Minimum_Frame_and_Password_Bounds.md');
const raw295Field2AuditReport = read('reports/Task92/Task92_R187237_Raw295_Second_Int32_Provenance_Reaudit.md');
const raw295SentinelReport = read('reports/Task93/Task93_R187237_Raw295_Field2_Sentinel_and_Stack_Lifetime.md');
const raw295CorrelationReport = read('reports/Task94/Task94_R187237_Raw295_PartyID_Session_Correlation_and_Password_Policy.md');
const raw295ThirdInt32Report = read('reports/Task95/Task95_R187237_Raw295_Third_Int32_Client_Discriminator.md');
const raw295IdentityCorrelationReport = read('reports/Task96/Task96_R187237_Raw295_PartyID_MyPartyInfo_Room_Identity_Correlation.md');
const raw295TxReport = read('reports/Task90/Task90_R187237_Raw295_Room_Entry_Response_TX_Mapping_Audit.md');
const partyIdReservationReport = read('reports/Task99/Task99_R187237_GuildMatch_ACK1991_Reserved_ID_Lifecycle.md');
const roomEnterOkPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_EnterRoomOK.cs');
const partyIdAckSerializer = read('AgentServer/AgentServer.Packet.Send/GameRoom_JoinGuildMatch.cs');
const roomEnterErrorPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_EnterRoomError.cs');
const roomSendInfoPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_SendRoomInfo.cs');
const raw295SemanticReport = read('reports/Task91/Task91_R187237_Raw295_Opcode1409_Shared_Success_Error_ACK.md');
const roomServerOpcodes = read('RoomServer/RoomServer.Structuring.Opcode/Opcodes.cs');
const txOpcodeTable = read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs');
const txResolver = read('AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs');
const txConnection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const agentConf = read('AgentServer/AgentServer/Conf.cs');
const agentGameRoomHandle = read('AgentServer/AgentServer.Packet/GameRoomHandle.cs');
const agentSendPlayerInfo = read('AgentServer/AgentServer.Packet.RoomServer/RM_SendPlayerInfo.cs');
const roomServerCreateHandle = read('RoomServer/RoomServer.Packet/GameRoomHandle.cs');
const roomServerHandle = read('RoomServer/RoomServer.Packet/RoomServerHandle.cs');
const roomServerSettings = read('RoomServer/RoomServer.Structuring.Room/RoomSettings.cs');
const crossUseReport = read('reports/Task64/Task64_R187237_PartyID_CrossUse_and_Raw80_Caller_Classification.md');
const dualSourceReport = read('reports/Task65/Task65_R187237_PartyID_DualSource_Helper_and_Status_Dataflow.md');
const statusBranchReport = read('reports/Task66/Task66_R187237_GuildMatch_Accept_Dialog_YesNo_Status_Branches.md');
const applyStatusReport = read('reports/Task67/Task67_R187237_Status0_ApplyBtn_TeamList_Caller.md');
const settingGateReport = read('reports/Task68/Task68_R187237_Raw1469_enableMakeGuildParty_Setting_Gate.md');
const roomServerRoom = read('RoomServer/RoomServer.Structuring/NormalRoom.cs');
const roomServerRooms = read('RoomServer/RoomServer.Structuring/Rooms.cs');
const agentRoomServerHandle = read('AgentServer/AgentServer.Packet.RoomServer/RoomServerHandle.cs');
const agentRooms = read('AgentServer/AgentServer.Structuring/Rooms.cs');
const agentRoomMirror = read('AgentServer/AgentServer.Structuring/NormalRoom.cs');
const roomGuildMatchHandle = read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs');
const roomListAck = read('RoomServer/RoomServer.Packet.RoomServer/RM_To_AG_CreateRoom_AddList_AC.cs');
const roomPacketWriter = read('RoomServer/LocalCommons.Network/PacketWriter.cs');
const roomNetPacket = read('RoomServer/LocalCommons.Network/NetPacket.cs');
const agentRoomListParser = read('AgentServer/AgentServer.Packet.RoomServer/RoomServerHandle.cs');
const roomOpcodeTranslator = read('RoomServer/RoomServer.Structuring.Opcode/R187237RoomOpcodeTranslator.cs');
const goodsInfoPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_GoodsInfo.cs');
const roomMasterPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_GetRoomMaster.cs');
const setMedalPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_ChangeMap_FF0906.cs');
const guildPartyInfoPacket = read('RoomServer/RoomServer.Packet.Send/GameRoom_GuildMatchRoomInfo.cs');
const guildPartyInfoBody = read('RoomServer/RoomServer.Packet.Send/GameRoom_UpdateGuildMatchRoomI.cs');
const roomOpcodes = read('RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs');

const leavePreserveIndex = connection.indexOf('LastGuildMatchRoomId = clientConnection.CurrentAccount.CurrentGuildMatchRoomId;');
const leaveClearIndex = connection.indexOf('clientConnection.CurrentAccount.CurrentGuildMatchRoomId = 0;');
function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

assert(connection.includes('if (wire == 80 && CurrentAccount.isLogin)') &&
  connection.includes('Handle_GetPartyIdRequest(this, packetReader.Buffer, b);'),
  'raw 80 is intercepted before the legacy logical opcode switch');
assert(partyIdSourceReport.includes('(1UL << 32) | (uint)room.GuildMatchRoomID') &&
  handler.includes('GameRoomHandle.Handle_JoinGuildMatch(client, reservedGuildMatchRoomId, last);') &&
  handler.includes('requestValue != 79') &&
  partyIdAckSerializer.includes('ns.WriteOP(Opcodes.eServer_GUILDMATCH_GET_PARTY_ID_ACK);') &&
  partyIdAckSerializer.includes('ns.Write(guildMatchRoomID);') &&
  partyIdAckSerializer.includes('ns.Write(1);'),
  'JoinBtn1 Raw80=79 returns a centrally reserved ID through the existing logical-706 ACK serializer');
assert(lifecycleReport.includes('Status 3 is the cancel operation') &&
  lifecycleReport.includes('0x1410990DD') &&
  lifecycleReport.includes('CurrentPartyID') &&
  lifecycleReport.includes('Int32'),
  'Task59 records observed status call sites and the existing Int32-only server ID model');
assert(lifecycleReport.includes('GUILD_MATCH_UI::CGuildMatchAcceptDlg::onButtonEventNotify') &&
  lifecycleReport.includes('0x141020286') &&
  lifecycleReport.includes('0x141021451') &&
  lifecycleReport.includes('Status 2 invocation in the GuildMatch Accept dialog'),
  'Task59 records the newly recovered Status 0/1/2 UI contexts without inventing action semantics');
assert(dualSourceReport.includes('Network Manager `+0x9450`') &&
  dualSourceReport.includes('caller-supplied `r8`') &&
  dualSourceReport.includes('Total body length: **10 bytes**') &&
  dualSourceReport.includes('0x14102183F') &&
  dualSourceReport.includes('Status 0 is the ApplyBtn/TeamList path') &&
  dualSourceReport.includes('Status 1 is the Accept dialog Yes-path action'),
  'Task65 records raw-1469 Int16+Int64 body and separate manager/caller PartyID sources');
assert(statusBranchReport.includes('literal `"Yes"`') &&
  statusBranchReport.includes('literal `"No"`') &&
  statusBranchReport.includes('Status 1 at `0x141021451`') &&
  statusBranchReport.includes('Status 2') &&
  statusBranchReport.includes('Status 0'),
  'Task66 records the Accept dialog Yes/No branch evidence while preserving unresolved Status 0');
assert(applyStatusReport.includes('ApplyBtn') &&
  applyStatusReport.includes('TeamList') &&
  applyStatusReport.includes('0x141020286') &&
  applyStatusReport.includes('CancelBtn branch') &&
  applyStatusReport.includes('backend meaning'),
  'Task67 identifies Status 0 as ApplyBtn over a selected TeamList record without overclaiming backend semantics');
assert(settingGateReport.includes('enableMakeGuildParty') &&
  settingGateReport.includes('default `"true"`') &&
  settingGateReport.includes('literal `"false"`') &&
  settingGateReport.includes('Int16 Status + Int64 caller-supplied PartyID'),
  'Task68 identifies the exact enableMakeGuildParty setting gate around raw 1469');
assert(handler.includes('int bodyBytes = GetBodyLength(packet);') &&
  handler.includes('if (bodyBytes < 0)') &&
  handler.includes('if (bodyBytes != 4)') &&
  handler.includes('int requestValue = ReadInt32LE(packet, 2);') &&
  handler.includes('private static int ReadInt32LE(byte[] packet, int offset)') &&
  handler.includes('requestValue != 79') &&
  handler.includes('GameRoomHandle.Handle_JoinGuildMatch(client, reservedGuildMatchRoomId, last);') &&
  handler.includes('80_PARTY_ID_ACK_SEND_INVOKED'),
  'Raw80 validates the exact JoinBtn1 Int32 frame and routes value 79 to ACK1991 with its reserved ID');
assert(raw80Report.includes('0x1406B4890') &&
  raw80Report.includes('0x1406C1600') &&
  raw80Report.includes('0x14141B4D0') &&
  raw80Report.includes('Int32 value') &&
  raw80Report.includes('string bytes'),
  'Task62 records the distinct raw-80 sender body variants and unresolved contexts');
assert(raw80Report.includes('CTRMyroomDlg::close') &&
  raw80Report.includes('FAILED_BUY_FARM_POINT') &&
  raw80Report.includes('none of these three paths is positively identified') &&
  raw80BindingReport.includes('all four known direct callers') &&
  raw80BindingReport.includes('Int32 request_value = incoming EDX'),
  'Task73 refines Task62: all four direct helper callers share the GuildMatch subobject and the request carries Int32 EDX');
assert(crossUseReport.includes('0x14141BD20') &&
  crossUseReport.includes('UI model `+0x88`') &&
  crossUseReport.includes('ordered Party map') &&
  crossUseReport.includes('No direct assignment, equality comparison') &&
  crossUseReport.includes('0x14068F2D0') &&
  crossUseReport.includes('exactly `"false"`'),
  'Task64 records the MyPartyInfo map-key lookup, unresolved ACK1991 identity link, and setting-gated raw-1469 path');

assert(handler.includes('NormalRoom room = roomId != 0 ? Rooms.GetRoom(roomId) : null;') &&
  handler.includes('int guildMatchRoomId = room != null ? room.GuildMatchRoomID : (account != null ? account.CurrentGuildMatchRoomId : 0);') &&
  handler.includes('int roomKind = room != null ? room.RoomKindID : 0;') &&
  handler.includes('roomStateIsDiagnosticOnly=true') &&
  !handler.includes('inGame || roomId != 0 || waitingRoomPending'),
  'Raw80 retains room diagnostics but does not reject the Lobby callback based on asynchronous room state');

assert(partyIdScopeReport.includes('RoomServer-local counter') &&
  partyIdScopeReport.includes('ConnectedRoomID') &&
  partyIdScopeReport.includes('AgentServer room mirror receives GuildMatchRoomID') &&
  partyIdScopeReport.includes('GetRoomForGuild(int guildmatchroomid)') &&
  agentRooms.includes('FirstOrDefault((NormalRoom f) => f.GuildMatchRoomID == guildmatchroomid)') &&
  handler.includes('";roomServer=" + roomServerId'),
  'Task75 proves the candidate ID scope, unscoped GuildMatch lookup, and RoomServerID diagnostics');

assert(raw80FalsePositiveReport.includes('0x141560EC2') &&
  raw80FalsePositiveReport.includes('not a packet send') &&
  raw80FalsePositiveReport.includes('No fourth standalone top-level Raw80 packet builder') &&
  raw80FalsePositiveReport.includes('0x0658') &&
  raw80FalsePositiveReport.includes('0x0156'),
  'Task76 excludes the GuildMatch-adjacent state-map record and two send-helper false positives from Raw80 sender classification');
assert(raw80LobbyLifecycleReport.includes('lobby\\\\Lobby_GuildJoinGuide.gui') &&
  raw80LobbyLifecycleReport.includes('0x14102BD4E') &&
  raw80LobbyLifecycleReport.includes('does not by itself prove whether the account has already entered a RoomServer room') &&
  handler.includes('bool inGame = account != null && account.InGame;') &&
  handler.includes('requestValue != 79') &&
  handler.includes('roomStateIsDiagnosticOnly=true') &&
  handler.includes('guildIdentityValid') &&
  handler.includes('protocolModeValid') &&
  handler.includes('lobbyHandshakeReady') &&
  handler.includes('account.GuildMatchLobbyHandshakeReady = true;') &&
  handler.includes('account.GuildMatchLobbyHandshakeReady = false;'),
  'Task77/79/85 context is combined with lobby identity checks while asynchronous room state remains diagnostic-only');
assert(lobbyRaw80LifecycleReport.includes('CTRGuildMatchLobbyUI::showDialog requestGuildMatchGetGuildInfo') &&
  lobbyRaw80LifecycleReport.includes('JoinBtn1') &&
  lobbyRaw80LifecycleReport.includes('0x14102BB10') &&
  lobbyRaw80LifecycleReport.includes('0x14068E200') &&
  lobbyRaw80LifecycleReport.includes('recordCount=0') &&
  lobbyRaw80LifecycleReport.includes('72-byte record stride') &&
  lobbyRaw80LifecycleReport.includes("does not establish whether the server's ACK646 has arrived by then"),
  'Task79 links raw1642 Lobby setup to JoinBtn1 Raw80 callback and documents the variable ACK646 list without inventing timing');
assert((connection.match(/GuildMatchWaitingRoomCreatePending = false/g) || []).length >= 4 &&
  connection.includes('lock (clientConnection.CurrentAccount.GuildMatchWaitingRoomLock)') &&
  handler.includes('bool waitingRoomPending = account != null && account.GuildMatchWaitingRoomCreatePending;') &&
  handler.includes('waitingRoomPending=') &&
  agentGameRoomHandle.includes('create_already_pending'),
  'waiting-room pending guard is cleared on entry, leave, and failure; duplicate MAKE_ROOM requests are suppressed at the room-create boundary');
assert(roomCreateRaceReport.includes('separate actor path') &&
  roomCreateRaceReport.includes('UserEnterRoomOK') &&
  roomCreateRaceReport.includes('ACK646 write submission occurs before the RoomServer create request is forwarded') &&
  roomCreateRaceReport.includes('same Client TCP connection') &&
  roomCreateRaceReport.includes('waitingRoomPending=true and InGame=false') &&
  roomCreateRaceReport.includes('pending flag now clears on successful entry and leave') &&
  (connection.match(/GuildMatchWaitingRoomCreatePending = false/g) || []).length === 2 &&
  handler.includes('bool waitingRoomPending = account != null && account.GuildMatchWaitingRoomCreatePending;') &&
  handler.includes('lock (account != null ? account.GuildMatchWaitingRoomLock : new object())') &&
  handler.includes('account.PendingGuildMatchRoomID = reservedGuildMatchRoomId;') &&
  handler.includes('Rooms.AllocateGuildMatchRoomID()') &&
  handler.includes('reservationAlreadyExists') &&
  agentGameRoomHandle.includes('create_already_pending'),
  'Task80 race is handled by an account-locked PartyID reservation before MAKE_ROOM and retained room-pending diagnostics');
assert(connection.includes('var roomMirror = Rooms.GetRoom(rsp.RoomID);') &&
  connection.includes('roomMirrorIsGuildMatch') &&
  connection.includes('enteredGuildMatchRoomID = roomMirrorIsGuildMatch') &&
  connection.includes('CurrentGuildMatchRoomId = enteredGuildMatchRoomID;') &&
  agentRoomServerHandle.includes('foreach (Account account in ClientConnection.CurrentAccounts.Values)') &&
  agentRoomServerHandle.includes('account.CurrentRoomId == iD && account.RoomServerID == roomServerID') &&
  agentRoomServerHandle.includes('account.CurrentGuildMatchRoomId = roomKindId == 79 ? guildMatchRoomID : 0;'),
  'AgentServer mirrors RoomKind79 GuildMatchRoomID onto the account regardless of whether UserEnterRoomOK or the room-list update arrives first');
assert(roomIdentityMirrorReport.includes('two separate actor destinations') &&
  roomIdentityMirrorReport.includes('CurrentGuildMatchRoomId') &&
  roomIdentityMirrorReport.includes('RoomServerID matches') &&
  roomIdentityMirrorReport.includes('UserLeaveRoomOK clears CurrentGuildMatchRoomId') &&
  connection.includes('roomMirrorIsGuildMatch') &&
  connection.includes('enteredGuildMatchRoomID = roomMirrorIsGuildMatch') &&
  connection.includes('guildMatchCreatePending && pendingGuildMatchRoomID > 0') &&
  connection.includes('CurrentGuildMatchRoomId = enteredGuildMatchRoomID;') &&
  connection.includes('clientConnection.CurrentAccount.CurrentGuildMatchRoomId = 0;') &&
  agentRoomServerHandle.includes('account.CurrentGuildMatchRoomId = roomKindId == 79 ? guildMatchRoomID : 0;'),
  'Task81 keeps the AgentServer account GuildMatchRoomID mirror synchronized across either room-entry/room-list actor ordering and clears it on leave');
assert(preRoomPartyIdBoundaryReport.includes('before the Client sends MAKE_ROOM_REQ') &&
  preRoomPartyIdBoundaryReport.includes('same Network Manager +0x9450 slot') &&
  preRoomPartyIdBoundaryReport.includes('shared current-identity storage, not identical identity values') &&
  preRoomPartyIdBoundaryReport.includes('Do not widen CurrentPartyID'),
  'Task83 keeps the pre-room ACK1991 identity separate from the later MyPartyInfo room identity and legacy Party field');
assert(raw80ToMakeRoomKindReport.includes('saved Raw80 request value') &&
  raw80ToMakeRoomKindReport.includes('descriptor DWORD[0]') &&
  raw80ToMakeRoomKindReport.includes('body-object DWORD[+0x58]') &&
  raw80ToMakeRoomKindReport.includes('RoomKindID = 79') &&
  raw80ToMakeRoomKindReport.includes('0x141867BF1'),
  'Task85 proves the JoinBtn1 Raw80 request value 79 flows through the MakeRoom descriptor into the serialized RoomKindID field');
assert(partyIdLowDwordConsumerReport.includes('eRoom_GUILDMATCH_REGIST_MATCH_REQ = 996') &&
  partyIdLowDwordConsumerReport.includes('eRoom_GUILDMATCH_UNREGIST_MATCH_REQ = 1673') &&
  partyIdLowDwordConsumerReport.includes('eRoom_GUILDMATCH_MATCH_ACTION_REQ = 109') &&
  partyIdLowDwordConsumerReport.includes('Rooms.GetRoomForGuild(reader.ReadLEInt32())') &&
  partyIdLowDwordConsumerReport.includes('only four bytes of the Client\'s eight-byte PartyID field'),
  'Task86 maps all three PartyID wrappers to GuildMatch Room handlers and proves the Match Action handler uses the low DWORD as GuildMatchRoomID lookup');
assert(raw295PartyIdReport.includes('0x1406C31F0') &&
  raw295PartyIdReport.includes('trailing Int64 PartyID') &&
  raw295PartyIdReport.includes('manager +0x9450') &&
  raw295PartyIdReport.includes('Handle_EnterRoomForGuild') &&
  raw295PartyIdReport.includes('does not read the eight-byte PartyID after the password') &&
  raw295PartyIdReport.includes('downstream of MyPartyInfo state population'),
  'Task87 records the standalone Raw295 trailing PartyID field and the current Server parser omission without guessing its authorization semantics');
assert(raw295LifecycleReport.includes('CurrentGuildMatchRoomId') &&
  raw295LifecycleReport.includes('GameRoom_EnterRoomOK') &&
  raw295LifecycleReport.includes('does not enforce a PartyID check') &&
  raw295LifecycleReport.includes('second Raw295 Int32'),
  'Task88 records the generic room-entry response chain and keeps PartyID identity semantics unproven');
assert(agentGameRoomHandle.includes('const int fixedHeaderAndTrailerBytes = 12 + 2 + 8 + 1;') &&
  agentGameRoomHandle.includes('if (reader.Remaining < fixedHeaderAndTrailerBytes)') &&
  agentGameRoomHandle.includes('fixedLength > reader.Remaining - fixedHeaderAndTrailerBytes') &&
  agentGameRoomHandle.includes('reader.ReadLEInt64()') &&
  agentGameRoomHandle.includes('int partyInfoState = reader.ReadLEInt32();') &&
  agentGameRoomHandle.includes('legacyRoomSessionCandidate = reader.ReadLEInt32();') &&
  agentGameRoomHandle.includes('candidate.GuildMatchRoomID == sourceGuildMatchRoomId') &&
  agentGameRoomHandle.includes('candidate.RivalGuildMatchRoomID == sourceGuildMatchRoomId') &&
  agentGameRoomHandle.includes('candidate.RivalGuildNum == currentAccount.GuildNum') &&
  agentGameRoomHandle.includes('currentAccount.LastGuildMatchRoomId == sourceGuildMatchRoomId') &&
  agentGameRoomHandle.includes('candidate.RoomServerID == currentAccount.LastGuildMatchRoomServerID') &&
  agentGameRoomHandle.includes('accountSourceIdentityMatches') &&
  agentGameRoomHandle.includes('sourceCandidates.Count <= 1') &&
  agentGameRoomHandle.includes('candidate.GuildNum == currentAccount.GuildNum') &&
  agentGameRoomHandle.includes('targetRoom.RoomKindID == 81') &&
  agentGameRoomHandle.includes('targetCandidates.Count == 1') &&
  agentGameRoomHandle.includes('new RM_PlayerEnterRoom(currentAccount, forwardedPassword,') &&
  agentGameRoomHandle.includes('targetRoom.ID, targetRoom.RoomKindID, 0, sourceGuildMatchRoomId, last)') &&
  agentGameRoomHandle.includes('ServerStatus.ToRoomServer(new RM_PlayerEnterRoom(currentAccount, forwardedPassword,'),
  'Raw295 resolves the unique RoomKind81 rival through the PartyID source room; undefined field 2 is diagnostic-only');


assert(raw295Field2AuditReport.includes('field 2 is copied from caller stack slot') &&
  raw295Field2AuditReport.includes('no reaching definition for this local slot within the current invocation') &&
  raw295Field2AuditReport.includes('r15d = 14') &&
  raw295Field2AuditReport.includes('r15d == 0x1E') &&
  agentGameRoomHandle.includes('legacyRoomSessionCandidate = reader.ReadLEInt32();') &&
  agentGameRoomHandle.includes('never use it as a room key'),
  'Task92 prevents Raw295 field 2 from being mistaken for a proven room-session ID');
assert(raw295BoundsReport.includes('23 bytes remaining after the opcode') &&
  raw295BoundsReport.includes('password lengths 0, 1, 4, and 12') &&
  raw295BoundsReport.includes('one-byte-short frame rejects'),
  'Task89 records the corrected minimum Raw295 frame size and boundary arithmetic');
assert(raw295TxReport.includes('logical 1968 -> raw 1567') &&
  raw295TxReport.includes('logical 91 -> raw 1409') &&
  roomEnterOkPacket.includes('eServer_ENTER_ROOM_DATA_RECV_BEGIN_ACK') &&
  roomEnterErrorPacket.includes('eServer_ENTER_ROOM_ACK') &&
  roomSendInfoPacket.includes('ns.WriteOP(Opcodes.eServer_ENTER_ROOM_ACK)') &&
  roomSendInfoPacket.includes('ns.Write(roomKindID);') &&
  roomEnterErrorPacket.includes('ns.Write(67);') &&
  roomPacketWriter.includes('public void Write(int value)') &&
  roomPacketWriter.includes('m_Stream.Write(array, 0, 4);') &&
  roomNetPacket.includes('ns = PacketWriter.CreateInstance(16, LittleEndian: true);') &&
  raw295SemanticReport.includes('four-byte Int32') &&
  raw295SemanticReport.includes('overload resolution selects `Write(int)`') &&
  raw295SemanticReport.includes('43 00 00 00') &&
  !raw295SemanticReport.includes('one-byte `GameRoom_EnterRoomError` body') &&
  raw295SemanticReport.includes('shared by two distinct serializers') &&
  raw295SemanticReport.includes('65-byte frame and 62-byte body') &&
  roomServerOpcodes.includes('eServer_ENTER_ROOM_DATA_RECV_BEGIN_ACK = 1968') &&
  roomServerOpcodes.includes('eServer_ENTER_ROOM_ACK = 91') &&
  txOpcodeTable.includes('new Entry("eServer_ENTER_ROOM_DATA_RECV_BEGIN_ACK", 1567, 1968)') &&
  txOpcodeTable.includes('new Entry("eServer_ENTER_ROOM_ACK", 1409, 91)') &&
  txOpcodeTable.includes('new KeyValuePair<ushort, ushort>(91, 1409)') &&
  txOpcodeTable.includes('new KeyValuePair<ushort, ushort>(1968, 1567)') &&
  txResolver.includes('ushort logical = pair.Key;') &&
  txResolver.includes('ushort raw = pair.Value;') &&
  txConnection.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)') &&
  agentConf.includes('public static bool EnableTxTranslation = true;'),
  'Raw295 room-entry TX mappings are correct; logical 91/raw 1409 is a shared success room-info/error ACK with distinct bodies');
assert(ack1991MakeRoomReport.includes('0x141866F10') &&
  ack1991MakeRoomReport.includes('0x141867AD0') &&
  ack1991MakeRoomReport.includes('eServer_MAKE_ROOM_REQ') &&
  ack1991MakeRoomReport.includes('Removed the TryCreateWaitingRoom side effect') &&
  handler.includes('Rooms.AllocateGuildMatchRoomID()') &&
  agentSendPlayerInfo.includes('int reservedGuildMatchRoomID, byte last)') &&
  agentSendPlayerInfo.includes('ns.Write(reservedGuildMatchRoomID);') &&
  roomServerCreateHandle.includes('if (reader.Remaining != 5)') &&
  roomServerCreateHandle.includes('reservedGuildMatchRoomID = reader.ReadLEInt32();') &&
  roomServerCreateHandle.includes('GuildMatchRoomID = reservedGuildMatchRoomID,'),
  'ACK1991 reservation is propagated through the internal create message and materialized as the actual RoomKind79 identity');
assert(ack1991MakeRoomReport.includes('0x141866F10') &&
  ack1991MakeRoomReport.includes('0x141867AD0') &&
  ack1991MakeRoomReport.includes('eServer_MAKE_ROOM_REQ') &&
  ack1991MakeRoomReport.includes('Removed the TryCreateWaitingRoom side effect') &&
  !handler.includes('TryCreateWaitingRoom') &&
  handler.includes('1642_INFO_ACK_ONLY') &&
  handler.includes('roomCreation=deferred_to_client_make_room_req_after_ack1991'),
  'Task82 confirms ACK1991 success leads to raw448 MAKE_ROOM_REQ and GET_GUILD_INFO no longer pre-creates the room');
assert(connection.includes('case Opcodes.eServer_MAKE_ROOM_REQ:') &&
  connection.includes('GameRoomHandle.Handle_CreateGameRoom(this, packetReader, b);') &&
  agentGameRoomHandle.includes('currentAccount.GuildMatchWaitingRoomCreatePending = true;') &&
  agentGameRoomHandle.includes('reservedGuildMatchRoomID = currentAccount.PendingGuildMatchRoomID;') &&
  agentGameRoomHandle.includes('currentAccount.PendingGuildMatchRoomID == reservedGuildMatchRoomID') &&
  agentGameRoomHandle.includes('new RM_SendPlayerInfo(currentAccount, roomsetting, 0, reservedGuildMatchRoomID, last)') &&
  agentGameRoomHandle.includes('new RM_SendPlayerInfo(currentAccount, roomsetting, 0, 0, last)') &&
  agentGameRoomHandle.includes('GuildMatch MAKE_ROOM duplicate ignored while create is pending'),
  'the actual RoomKind79 MAKE_ROOM_REQ path owns pending state and forwards to RoomServer with duplicate protection');
assert(partyIdSlotAuditReport.includes('14 instruction references containing displacement') &&
  partyIdSlotAuditReport.includes('raw opcode is `700 + 2 = 702`') &&
  partyIdSlotAuditReport.includes('eServer_BILLING_ERROR_NOTIFY') &&
  partyIdSlotAuditReport.includes('CTRNetEventHandler::onRecvBillingError') &&
  partyIdSlotAuditReport.includes('0x14065EAB4') &&
  partyIdSlotAuditReport.includes('0x14065EABB') &&
  partyIdSlotAuditReport.includes('low 16 bits are') &&
  partyIdSlotAuditReport.includes('No ACK1991 value is approved') &&
  partyIdSlotAuditReport.includes('send/reentrancy guard') &&
  partyIdSlotAuditReport.includes('0x140699C40') &&
  partyIdSlotAuditReport.includes('0x1411571B7') &&
  handler.includes('80_PARTY_ID_REQ_OBSERVED_ACK_WITHHELD') &&
  !handler.includes('SendAsyncRaw(new GuildMatchGetPartyIdAck'),
  'Task78 identifies raw 702 BillingError overwriting the low bytes of the PartyID slot; the JoinBtn1 ACK path reuses the existing serializer');
assert(handler.includes('80_PARTY_ID_REQ_OBSERVED_ACK_WITHHELD') &&
  handler.includes('80_PARTY_ID_ACK_SEND_INVOKED') &&
  handler.includes('requestValue != 79') &&
  handler.includes('ackWireOpcode=1991') &&
  raw80BindingReport.includes('Raw80 frame body:') &&
  raw80ConditionReport.includes('81 is a condition-table lookup key') &&
  raw80ConditionReport.includes('79 is the four-byte Raw80 body value'),
  'only the proven JoinBtn1 request value 79 reaches ACK1991; other Raw80 variants remain withheld');
assert(!handler.includes('new GuildMatchGetPartyIdAck') &&
  !handler.includes('SendAsyncRaw(new GuildMatchGetPartyIdAck') &&
  partyIdAckSerializer.includes('ns.Write(guildMatchRoomID);') &&
  partyIdAckSerializer.includes('ns.Write(1);') &&
  txOpcodeTable.includes('new Entry("eServer_GUILDMATCH_GET_PARTY_ID_ACK", 1991, 706)') &&
  project.includes('GameRoom_JoinGuildMatch.cs'),
  'ACK1991 uses the legacy logical-706 serializer with the same centrally reserved ID later written by MyPartyInfo');
assert(partyIdReservationReport.includes('GuildMatchRoomID = (AgentID << 20) | sequence') &&
  agentRooms.includes('GuildMatchSequenceBits = 20') &&
  agentRooms.includes('ServerStatus.MyAgentID') &&
  agentRooms.includes('AllocateGuildMatchRoomID()') &&
  agentRooms.includes('ObserveGuildMatchRoomID(int id)') &&
  agentAccount.includes('PendingGuildMatchRoomID') &&
  agentSendPlayerInfo.includes('ns.Write(reservedGuildMatchRoomID);') &&
  roomServerSettings.includes('public int GuildMatchRoomID;') &&
  roomServerCreateHandle.includes('if (reader.Remaining != 5)') &&
  roomServerCreateHandle.includes('reservedGuildMatchRoomID = reader.ReadLEInt32();') &&
  roomServerRoom.includes('GuildMatchRoomID = settings.GuildMatchRoomID;') &&
  roomServerRoom.includes('Rooms.ObserveGuildMatchRoomID(GuildMatchRoomID);') &&
  connection.includes('PendingGuildMatchRoomID = 0;'),
  'Task99 reservation is carried end-to-end and becomes the exact MyPartyInfo room identity');
assert(connection.includes('if (wire == 295 && CurrentAccount.isLogin)') &&
  connection.includes('GameRoomHandle.Handle_EnterRoomForGuild(this, packetReader, b);') &&
  agentGameRoomHandle.includes('partyIdHigh == 1') &&
  agentGameRoomHandle.includes('currentAccount.LastGuildMatchRoomId == sourceGuildMatchRoomId') &&
  agentGameRoomHandle.includes('targetRoom.RoomKindID == 81') &&
  agentGameRoomHandle.includes('targetPasswordPlaceholderNormalized'),
  'Raw295 reaches the guarded GuildMatch target resolver and uses the account-bound source PartyID, not the undefined field-2 room key');

assert(csv.split(/\r?\n/).some(line => line.startsWith('80,eServer_GUILDMATCH_GET_PARTY_ID_REQ,')),
  'R187237 manifest confirms raw 80 request name');
assert(csv.split(/\r?\n/).some(line => line.startsWith('1991,eServer_GUILDMATCH_GET_PARTY_ID_ACK,b8')),
  'R187237 manifest confirms ACK 1991 width only');
assert(parserReport.includes('0x1407240B0') &&
  parserReport.includes('Int64 PartyID') &&
  parserReport.includes('manager + `0x9450`'),
  'Task58 records the client ACK parser and the shared 64-bit PartyID state field');
assert(callbackReport.includes('0x141523A70') &&
  callbackReport.includes('0x141523BC0') &&
  callbackReport.includes('onRecvGuildMatchGetPartyIDFailed') &&
  callbackReport.includes('positive'),
  'Task61 records the ACK success callback, adjacent failure callback, and positive Int64 validation');
assert(myPartyIdReport.includes('0x141562410') &&
  myPartyIdReport.includes('0x14141BB20') &&
  myPartyIdReport.includes('0x00000001_GuildMatchRoomID') &&
  myPartyIdReport.includes('does not yet prove'),
  'Task63 records the Client MyPartyInfo 64-bit map key and keeps its equality to ACK 1991 unproven');
assert(!project.includes('GuildMatchGetPartyIdAck.cs'),
  'unverified ACK serializer is not compiled into AgentServer');


assert(roomServerRoom.includes('public int ID;') &&
  roomServerRoom.includes('User.CurrentRoomId = num;') &&
  roomServerRoom.includes('Rooms.AddRoom(ID, this);'),
  'RoomServer creates and indexes room sessions as signed Int32 values without a positive-only restriction');
assert(agentRoomServerHandle.includes('int iD = reader.ReadLEInt32();') &&
  agentRoomServerHandle.includes('Rooms.AddOrUpdateRoom(normalRoom.ID, normalRoom);'),
  'AgentServer receives the room session as Int32 and indexes the exact signed ID');
assert(agentRooms.includes('public static NormalRoom GetRoom(int roomsession)') &&
  agentRooms.includes('RoomList.TryGetValue(roomsession, out var value)'),
  'AgentServer room lookup uses the complete signed Int32 dictionary key');
assert(connection.includes('clientConnection.CurrentAccount.CurrentRoomId = rsp.RoomID;'),
  'ClientConnection stores the exact room ID returned by RoomServer without sign normalization');


assert(roomPacketWriter.includes('public void WriteAnsiFixed_intSize(string value)') &&
  roomPacketWriter.includes('short num = (short)TRAnsi.Encoding.GetBytes(value).Length;') &&
  roomPacketWriter.includes('Write(num);'),
  'room-list guild-name length prefix is a 2-byte short, matching the AgentServer parser');
assert(leavePreserveIndex >= 0 && leaveClearIndex > leavePreserveIndex &&
  connection.includes('clientConnection.CurrentAccount.RoomServerID = 0;') &&
  agentAccount.includes('public int LastGuildMatchRoomServerID { get; set; }'),
  'UserLeaveRoomOK preserves source GuildMatch identity before clearing current room state');

assert(roomListAck.includes('if (room.RoomKindID == 79 || room.RoomKindID == 81)') &&
  roomListAck.includes('ns.WriteAnsiFixed_intSize(room.GuildInfo.guildName);') &&
  roomListAck.includes('ns.Write(room.GuildMatchRoomID);') &&
  roomListAck.includes('ns.Write(room.GuildInfo.guildNum);') &&
  roomListAck.includes('ns.Write(room.RivalGuildMatchRoomID);') &&
  roomListAck.includes('ns.Write(room.RivalGuildNum);') &&
  roomServerRoom.includes('public int RivalGuildNum;') &&
  roomGuildMatchHandle.includes('roomForGuild.RivalGuildNum = room.GuildInfo.guildNum;') &&
  agentRoomListParser.includes('roomKindId == 79 || roomKindId == 81') &&
  agentRoomListParser.includes('guildNum = reader.ReadLEInt32();') &&
  agentRoomListParser.includes('rivalGuildMatchRoomID = reader.ReadLEInt32();') &&
  agentRoomListParser.includes('reader.Remaining >= 12') &&
  agentRoomListParser.includes('rivalGuildNum = reader.ReadLEInt32();') &&
  agentRoomMirror.includes('public int GuildNum;') &&
  agentRoomMirror.includes('public int RivalGuildMatchRoomID;') &&
  agentRoomMirror.includes('public int RivalGuildNum;') &&
  agentAccount.includes('public int LastGuildMatchRoomId { get; set; }') &&
  agentAccount.includes('public int LastGuildMatchRoomServerID { get; set; }') &&
  connection.includes('LastGuildMatchRoomId = clientConnection.CurrentAccount.CurrentGuildMatchRoomId;') &&
  connection.includes('LastGuildMatchRoomServerID = clientConnection.CurrentAccount.RoomServerID;') &&
  connection.includes('guildMatchCreatePending = clientConnection.CurrentAccount.GuildMatchWaitingRoomCreatePending;') &&
  connection.includes('pendingGuildMatchRoomID = clientConnection.CurrentAccount.PendingGuildMatchRoomID;') &&
  connection.includes('LastGuildMatchRoomId = enteredGuildMatchRoomID;') &&
  connection.includes('LastGuildMatchRoomServerID =\n\t\t\t\t\tenteredGuildMatchRoomID > 0 ? rsp.RoomServerID : 0;') &&
  agentRoomListParser.includes('account.LastGuildMatchRoomId = roomKindId == 79 ? guildMatchRoomID : 0;') &&
  agentRoomListParser.includes('account.LastGuildMatchRoomServerID = roomKindId == 79 ? roomServerID : 0;') &&
  roomGuildMatchHandle.includes('roomForGuild.BroadcastToAgent(new RM_To_AG_CreateRoom_AddList_ACK(roomForGuild));'),
  'RoomServer mirrors the paired RoomKind81 target identity to AgentServer, including guild and rival IDs');


assert(goodsInfoPacket.includes('RoomOpcodes.eRoom_REGISTER_REWARD_NOTIFY') &&
  roomOpcodeTranslator.includes('{ 785, 66 }, // eRoom_REGISTER_REWARD_NOTIFY'),
  'GuildMatch room-entry reward notification is translated to observed R187237 inner wire opcode 785');
assert(roomMasterPacket.includes('RoomOpcodes.eRoom_MASTER_PLAYER_INDEX_ACK') &&
  roomOpcodeTranslator.includes('{ 823, 277 }, // eRoom_MASTER_PLAYER_INDEX_ACK'),
  'room-master response is translated to observed R187237 inner wire opcode 823');
assert(setMedalPacket.includes('RoomOpcodes.eRoom_SET_MEDAL') &&
  roomOpcodeTranslator.includes('{ 395, 104 }, // eRoom_SET_MEDAL'),
  'map/medal response is translated to observed R187237 inner wire opcode 395');
assert(guildPartyInfoPacket.includes('RoomOpcodes.eRoom_GUILDMATCH_MY_PARTYINFO_ACK') &&
  roomOpcodes.includes('eRoom_GUILDMATCH_MY_PARTYINFO_ACK = 323') &&
  roomOpcodeTranslator.includes('{ 669, 323 }, // eRoom_GUILDMATCH_MY_PARTYINFO_ACK') &&
  guildPartyInfoPacket.includes('ns.Write(success);') &&
  guildPartyInfoPacket.includes('R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);') &&
  guildPartyInfoBody.includes('internal static class R187237GuildMatchPartyInfoBodySerializer'),
  'GuildMatch inner opcode 669 keeps its namespace and emits the complete conditional party-info body');

assert(raw295SentinelReport.includes('r14d = -1') &&
  raw295SentinelReport.includes('cmp dword ptr [rbp - 0x50], r14d') &&
  raw295SentinelReport.includes('same non--1 sentinel requirement') &&
  agentGameRoomHandle.includes('Task92/93: field 2 is read from an uninitialized Client stack slot') &&
  agentGameRoomHandle.includes('never use it as a room key'),
  'Task93 field-2 stack/sentinel evidence is enforced: the value cannot select a room');


assert(raw295CorrelationReport.includes('Raw295 sender') &&
  raw295CorrelationReport.includes('literal `"4321"`') &&
  raw295CorrelationReport.includes('ErrorCode=7') &&
  agentGameRoomHandle.includes('password = string.Empty;') &&
  agentGameRoomHandle.includes('string.Equals(pw, "4321", StringComparison.Ordinal)') &&
  agentGameRoomHandle.includes('targetRoom.Password != forwardedPassword') &&
  roomServerRoom.includes('Password = settings.Password;') &&
  roomServerRoom.includes('HasPassword = !string.IsNullOrEmpty(Password);') &&
  roomServerRoom.includes('Password != pw && User.Attribute == 0 && RoomKindID != 75'),
  'Raw295 normalizes only the observed 4321 placeholder for a passwordless paired RoomKind81 target');


assert(raw295ThirdInt32Report.includes('Client network-manager object at offset `+0x9860`') &&
  raw295ThirdInt32Report.includes('default: `79`') &&
  raw295ThirdInt32Report.includes('equals `83`') &&
  raw295ThirdInt32Report.includes('helper `0x141844D00(r13d)`') &&
  raw295ThirdInt32Report.includes('helper `0x141844D40(r13d)`') &&
  raw295ThirdInt32Report.includes('not proof that the target Server room has the same') &&
  agentGameRoomHandle.includes('int clientRoomKindHint = reader.ReadLEInt32();'),
  'Task95 proves Raw295 field 3 is a transformed Client state discriminator, not an authoritative destination RoomKindID');

assert(raw295IdentityCorrelationReport.includes('Client callback `0x141562410`') &&
  raw295IdentityCorrelationReport.includes('UI model at `+0x20`') &&
  raw295IdentityCorrelationReport.includes('Raw295 field 2 is not loaded from UI model `+0x20`') &&
  raw295IdentityCorrelationReport.includes('source/current room') &&
  agentGameRoomHandle.includes('sourceCandidates.Count == 1') &&
  agentGameRoomHandle.includes('currentAccount.LastGuildMatchRoomServerID > 0') &&
  agentGameRoomHandle.includes('targetCandidates.Count == 1') &&
  agentGameRoomHandle.includes('candidate.GuildMatchRoomID == sourceGuildMatchRoomId') &&
  agentGameRoomHandle.includes('sourceCandidates.Count <= 1') &&
  agentGameRoomHandle.includes('accountSourceIdentityMatches') &&
  agentGameRoomHandle.includes('targetRoom.RoomServerID == currentAccount.LastGuildMatchRoomServerID') &&
  agentGameRoomHandle.includes('targetRoom.RivalGuildMatchRoomID') &&
  agentGameRoomHandle.includes('targetPasswordPlaceholderNormalized') &&
  agentGameRoomHandle.includes('legacySessionMatchesTarget'),
  'Task96 paired identity evidence now drives a unique, fail-closed source-to-rival target resolution');


assert(roomServerRoom.includes('(RoomKindID == 79 || RoomKindID == 81) && User.Attribute != 3') &&
  roomServerRoom.includes('User.GuildNum == RivalGuildNum') &&
  roomServerRoom.includes('GuildMatch room entry rejected') &&
  roomServerRoom.includes('User.GuildNum == GuildInfo.guildNum') &&
  roomServerRoom.includes('Client.GuildNum == GuildInfo.guildNum') &&
  roomServerRoom.includes('Client.Team = (byte)((Client.GuildNum == GuildInfo.guildNum) ? 1u : 2u)') &&
  roomServerCreateHandle.includes('if (num == 81)') &&
  roomServerCreateHandle.includes('Rejected direct RoomKind81 creation'),
  'paired RoomKind81 admits only its two authenticated guilds, assigns deterministic guild teams, and cannot be client-created directly');

assert(read('RoomServer/RoomServer.Packet/GameRoomEvent.cs').includes('player.Attribute != 3 && player.GuildNum > 0 && player.GuildInfo != null') &&
  read('RoomServer/RoomServer.Packet/GameRoomEvent.cs').includes('guildMatchPlayers.FirstOrDefault') &&
  read('RoomServer/RoomServer.Packet/GameRoomEvent.cs').includes('winplayer.GuildInfo != null && account.GuildInfo != null'),
  'GuildMatch result recording excludes spectators and requires two valid opposing guild identities');

assert(read('RoomServer/RoomServer.Structuring/Account.cs').includes('CurrentGuildMatchRoomId = 0;') &&
  !read('RoomServer/RoomServer.Structuring/Account.cs').includes('IsGuildMatching = false;'),
  'RoomServer clears the waiting-room identity on leave but preserves the paired-match participation marker during Raw295 room transfer');

assert(read('RoomServer/RoomServer.Packet/RoomServerHandle.cs').includes('room.RoomKindID != 79') &&
  read('RoomServer/RoomServer.Packet/RoomServerHandle.cs').includes('GuildMatch register rejected outside caller waiting room') &&
  read('RoomServer/RoomServer.Packet/RoomServerHandle.cs').includes('GuildMatch cancel rejected outside caller waiting room'),
  'GuildMatch register/cancel handlers fail closed for missing rooms, non-waiting room kinds, and non-members');

assert(read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('private static bool IsWaitingRoomMember(Account user, NormalRoom room)') &&
  read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('user.GuildInfo.guildNum == user.GuildNum') &&
  read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('user.GuildNum == room.GuildInfo.guildNum') &&
  read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('room.PlayerList().Any((Account player) => player.UserNum == user.UserNum)') &&
  read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('if (!IsWaitingRoomMember(value, room))'),
  'search, cancel, and pairing requests are bound to an authenticated member of the caller guild waiting room');

assert(roomGuildMatchHandle.indexOf('roomForGuild.RivalGuildMatchRoomID = room.GuildMatchRoomID;') <
  roomGuildMatchHandle.indexOf('roomForGuild.RoomKindID = 81;') &&
  roomGuildMatchHandle.indexOf('roomForGuild.RivalGuildNum = room.GuildInfo.guildNum;') <
  roomGuildMatchHandle.indexOf('roomForGuild.RoomKindID = 81;'),
  'paired RoomKind81 state is published only after reciprocal source PartyID and guild identity are populated');

assert(read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('!IsWaitingRoomMember(value, room) || !room.IsSearchGuildMatch') &&
  read('RoomServer/RoomServer.Packet/GuildMatchHandle.cs').includes('search-pick ignored outside an active caller search'),
  'raw 1459 retry-pick route cannot mutate retry/cancel state unless the caller is in an active GuildMatch search');

assert(agentGameRoomHandle.includes('User.GuildNum > 0 && User.GuildInfo != null') &&
  agentGameRoomHandle.includes('User.GuildInfo.guildNum == User.GuildNum') &&
  agentGameRoomHandle.includes('room.GuildNum > 0 && room.GuildNum != User.GuildNum') &&
  agentGameRoomHandle.includes(': new List<NormalRoom>()'),
  'RoomKind79 rival room-list responses fail closed without a matching account guild identity and exclude the caller guild by GuildNum');

assert(read('RoomServer/RoomServer.Packet/RoomServerHandle.cs').includes('room.GuildInfo.guildNum != User.GuildNum') &&
  read('RoomServer/RoomServer.Packet/RoomServerHandle.cs').includes('User.GuildInfo.guildNum != User.GuildNum'),
  'room-inner register/cancel requests also require the sender account guild to match the waiting-room guild');

const registerStartIndex = roomServerHandle.indexOf('public static void Handle_StartGuildMatching');
const registerStateIndex = roomServerHandle.indexOf('room.IsSearchGuildMatch = true;', registerStartIndex);
const registerAckIndex = roomServerHandle.indexOf('room.BroadcastToAll(new GameRoom_StartGuildMatching', registerStartIndex);
assert(registerStartIndex >= 0 && registerStateIndex > registerStartIndex && registerAckIndex > registerStateIndex,
  'GuildMatch active search state and retry counter are initialized before the REGIST_MATCH ACK is broadcast');

assert(roomServerRoom.includes('bool roomGuildIdentityValid = GuildMatchRoomID > 0 && GuildInfo != null') &&
  roomServerRoom.includes('RivalGuildMatchRoomID > 0 && RivalGuildNum > 0'),
  'GuildMatch waiting/paired room admission requires the canonical reserved room identity and reciprocal source identity');

const checkCanStartIndex = roomServerRoom.indexOf('public bool CheckCanStart(Account User, out int ErrorCode)');
const pairedStartGateIndex = roomServerRoom.indexOf('if (RoomKindID == 81)', checkCanStartIndex);
assert(checkCanStartIndex >= 0 && pairedStartGateIndex > checkCanStartIndex &&
  roomServerRoom.includes('GuildMatchPartyMemberCount') &&
  roomServerRoom.includes('ownerGuildPlayers != requiredGuildPartyMembers || rivalGuildPlayers != requiredGuildPartyMembers') &&
  roomServerRoom.includes('GuildMatch start waiting for both full parties'),
  'RoomKind81 cannot start until both distinct guild identities and both full configured GuildMatch parties are present');

assert((roomServerRoom.match(/if \(RoomKindID == 81\)\s*\{\s*User\.IsGuildMatching = false;/g) || []).length >= 1 &&
  roomServerRoom.includes('KickedPlayer.IsGuildMatching = false;'),
  'IsGuildMatching remains true while the source guild leaves RoomKind79 for Raw295, but is cleared when a member leaves or is kicked from paired RoomKind81');

assert(roomServerRoom.includes('if (RoomKindID == 81 && Client.Attribute != 3)') &&
  roomServerRoom.includes('Client.IsGuildMatching = true;'),
  'non-GM members entering or re-entering a valid paired RoomKind81 room regain the GuildMatch participation marker');

assert(roomGuildMatchHandle.includes('private static bool CanHostPairedGuildMatch(NormalRoom room)') &&
  roomGuildMatchHandle.includes('RoomHolder.RoomKindInfos.TryGetValue(81, out var pairedRoomKindInfo)') &&
  roomGuildMatchHandle.includes('pairedRoomKindInfo.GameMode != room.GameMode') &&
  roomGuildMatchHandle.includes('room.MaxPlayersCount >= partySize * 2') &&
  roomGuildMatchHandle.includes('room.SlotCount - room.Players.Count >= partySize') &&
  roomGuildMatchHandle.includes('if (!CanHostPairedGuildMatch(roomForGuild))'),
  'status-1 pairing is rejected unless the target RoomKind79 instance has capacity for the full rival party and total paired-room population');

assert(roomServerRoom.includes('bool hasAvailableSlot = (RoomKindID == 79 || RoomKindID == 81)') &&
  roomServerRoom.includes('? Players.Count < SlotCount') &&
  roomServerRoom.includes(': PlayerCount() < SlotCount'),
  'GuildMatch waiting/paired rooms use actual occupied positions for capacity while other room kinds retain legacy PlayerCount capacity semantics');

assert(roomServerRoom.includes('int partyLimit = ServerSettingHolder.ServerSettings.GuildMatchPartyMemberCount;') &&
  roomServerRoom.includes('player.GuildNum == User.GuildNum') &&
  roomServerRoom.includes('existingGuildMembers >= partyLimit'),
  'RoomKind81 caps each authenticated guild side independently at GuildMatchPartyMemberCount');

assert(roomGuildMatchHandle.includes('room.PlayerList().Where((Account player) => player.Attribute != 3)') &&
  roomGuildMatchHandle.includes('roomForGuild.PlayerList().Where((Account player) => player.Attribute != 3)'),
  'pair transition marks only real guild members as GuildMatch participants, not GM/spectators');

assert(roomGuildMatchHandle.includes('roomForGuild.IsSearchGuildMatch = false;') &&
  roomGuildMatchHandle.includes('room.IsSearchGuildMatch = false;') &&
  roomGuildMatchHandle.includes('roomForGuild.RandomSearchTime = 0;') &&
  roomGuildMatchHandle.includes('room.RandomSearchTime = 0;'),
  'successful pairing stops both source and target waiting-room search states and clears retry counters');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R187237 GuildMatch Raw80 and Raw295 compatibility checks');

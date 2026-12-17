using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Network;
using AgentServer.Network.Connections;
using AgentServer.Holders;
using AgentServer.Packet.RoomServer;
using AgentServer.Packet.Send;
using AgentServer.Structuring;
using AgentServer.Structuring.Guild;
using AgentServer.Structuring.Room;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// Raw-wire entry points for versioned R187237/R188607 GuildMatch packets that do not share
	/// the legacy outer-opcode namespace. The 646 success ACK is provisional:
	/// its exact client-side field reads and accepted semantics remain unverified.
	/// </summary>
	public static class GuildMatchR187237Handle
	{

		private static string GetProfileId(ClientConnection client)
		{
			return client != null && client.Profile != null ? client.Profile.ProfileId : string.Empty;
		}
		public static void Handle_GetGuildInfoRequest(ClientConnection client, byte[] packet, byte last)
		{
			ushort requestWire = string.Equals(GetProfileId(client), "R188607", StringComparison.OrdinalIgnoreCase) ? (ushort)1378 : (ushort)1642;
			ushort ackWire = string.Equals(GetProfileId(client), "R188607", StringComparison.OrdinalIgnoreCase) ? (ushort)1447 : (ushort)646;
			int bodyBytes = GetBodyLength(packet);
			if (bodyBytes != 0)
			{
				Log.Warning("GuildMatch GET_GUILD_INFO_REQ profile={0} raw={1} invalidFrameOrBodyLength={2} user={3} guild={4}", GetProfileId(client), requestWire, bodyBytes, GetUserNum(client), GetGuildNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "GET_GUILD_INFO_ACK_REJECTED", requestWire, bodyBytes, "reason=malformed_request_body");
				return;
			}

			Account account = client != null ? client.CurrentAccount : null;
			if (account == null || account.GuildNum <= 0)
			{
				Log.Warning("GuildMatch GET_GUILD_INFO_REQ rejected: no guild user={0}", GetUserNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "GET_GUILD_INFO_ACK_REJECTED", requestWire, bodyBytes, "reason=account_has_no_guild");
				return;
			}

			int matchType = account.GuildMatchType;
			int protocolRevisionAtAck = account.GuildMatchProtocolRevision;
			if (matchType != 4 && matchType != 9)
			{
				Log.Warning("R187237 GuildMatch GET_GUILD_INFO_REQ has no cached protocol mode user={0} guild={1} mode={2} protocolRevision={3}", account.UserNum, account.GuildNum, matchType, protocolRevisionAtAck);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "GET_GUILD_INFO_ACK_REJECTED", requestWire, bodyBytes, "reason=mode_missing;mode=" + matchType + ";protocolRevision=" + protocolRevisionAtAck);
				return;
			}

			GuildInfo guildInfo = account.GuildInfo;
			if (guildInfo == null || guildInfo.guildNum != account.GuildNum || string.IsNullOrWhiteSpace(guildInfo.guildName))
			{
				if (!GuildHandle.GetGuildInfo(account.NickName, out guildInfo) || guildInfo.guildNum != account.GuildNum || string.IsNullOrWhiteSpace(guildInfo.guildName))
				{
					Log.Warning("R187237 GuildMatch GET_GUILD_INFO_REQ could not load guild name user={0} guild={1}", account.UserNum, account.GuildNum);
					GuildMatchProtocolTrace.Event(client.ConnectionId, "GET_GUILD_INFO_ACK_REJECTED", requestWire, bodyBytes, "reason=guild_data_missing_or_mismatched");
					return;
				}
				account.GuildInfo = guildInfo;
			}

			// R187237 raw 646 / R188607 raw 1447 share this provisional two-Int32 ACK body.
			// The raw opcode is selected by GuildMatchGetGuildInfoAck and bypasses the legacy TX map.
			bool submitted = client.SendAsyncRaw(new GuildMatchGetGuildInfoAck(matchType, 0, last));
			if (submitted)
			{
				lock (account.GuildMatchWaitingRoomLock)
				{
					account.GuildMatchLobbyHandshakeReady = true;
				}
				Log.Information("GuildMatch GET_GUILD_INFO_ACK write submitted to connection actor user={0} guild={1} ackMode={2} protocolRevisionAtAck={3} guildNameLength={4}", account.UserNum, account.GuildNum, matchType, protocolRevisionAtAck, guildInfo.guildName.Length);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "GET_GUILD_INFO_ACK_WRITE_SUBMITTED", requestWire, bodyBytes, "ackOpcode=" + ackWire + ";ackBodyBytes=8;ackMode=" + matchType + ";failedReason=0;protocolRevision=" + protocolRevisionAtAck);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "GET_GUILD_INFO_ACK_ONLY", requestWire, bodyBytes,
					"roomCreation=deferred_to_client_make_room_req_after_ack1991");
			}
			else
			{
				Log.Warning("GuildMatch GET_GUILD_INFO_ACK was not queued user={0} guild={1} ackMode={2}", account.UserNum, account.GuildNum, matchType);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "GET_GUILD_INFO_ACK_WRITE_NOT_SUBMITTED", requestWire, bodyBytes, "ackOpcode=" + ackWire + ";reason=send_rejected_or_exception");
				return;
			}
		}


		// R187237 outer Match Action uses Int16 status + Int64 PartyID. Resolve the
		// complete canonical PartyID against an AgentServer room mirror before forwarding
		// the legacy RoomServer status + Int32 room-key message. Never truncate an
		// arbitrary qword or route a PartyID from another RoomServer.
		public static void Handle_MatchActionRequest(ClientConnection client, byte[] packet, byte last)
		{
			int bodyBytes = GetBodyLength(packet);
			if (bodyBytes != 10)
			{
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
					"1469_MATCH_ACTION_REJECTED", 1469, bodyBytes, "reason=expected_int16_status_plus_int64_partyid");
				return;
			}

			short status = unchecked((short)(packet[2] | (packet[3] << 8)));
			ulong partyId = ReadUInt64LE(packet, 4);
			uint partyIdLow = (uint)partyId;
			uint partyIdHigh = (uint)(partyId >> 32);
			Account account = client != null ? client.CurrentAccount : null;
			NormalRoom callerRoom = account != null ? Rooms.GetRoom(account.CurrentRoomId) : null;

			if (status < 0 || status > 3 || partyIdHigh != 1 || partyIdLow == 0 || partyIdLow > int.MaxValue ||
				account == null || account.GuildNum <= 0 || account.RoomServerID <= 0 ||
				(account != null && !global::AgentServer.RoomServer.RoomServerList.ContainsKey(account.RoomServerID)) ||
				callerRoom == null || callerRoom.RoomKindID != 79 ||
				callerRoom.RoomServerID != account.RoomServerID ||
				callerRoom.GuildNum != account.GuildNum)
			{
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
					"1469_MATCH_ACTION_REJECTED", 1469, bodyBytes,
					"status=" + status + ";partyIdHigh=" + partyIdHigh + ";partyIdLow=" + partyIdLow +
					";reason=invalid_status_partyid_or_caller_room");
				return;
			}

			int guildMatchRoomId = (int)partyIdLow;
			List<NormalRoom> candidates = Rooms.RoomList.Values.Where(candidate =>
				candidate.RoomKindID == 79 &&
				candidate.GuildMatchRoomID == guildMatchRoomId &&
				candidate.RoomServerID == account.RoomServerID).ToList();
			NormalRoom targetRoom = candidates.Count == 1 ? candidates[0] : null;
			if (targetRoom == null || ReferenceEquals(targetRoom, callerRoom) ||
				targetRoom.GuildNum <= 0 || targetRoom.GuildNum == account.GuildNum)
			{
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1469_MATCH_ACTION_REJECTED", 1469, bodyBytes,
					"status=" + status + ";partyId=" + partyId + ";candidateCount=" + candidates.Count +
					";callerRoom=" + callerRoom.ID + ";reason=partyid_not_a_unique_rival_waiting_room");
				return;
			}

			if (!global::AgentServer.RoomServer.RoomServerList.ContainsKey(account.RoomServerID))
			{
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1469_MATCH_ACTION_REJECTED", 1469, bodyBytes,
					"status=" + status + ";targetGuildMatchRoomId=" + guildMatchRoomId + ";reason=roomserver_not_connected");
				return;
			}
			ServerStatus.ToRoomServer(
				new RM_ChooseGuildForMatch(account, status, guildMatchRoomId, last),
				account.RoomServerID);
			Log.Information("R187237 GuildMatch Match Action forwarded status={0} partyId={1} callerRoom={2} targetRoom={3} roomServer={4}",
				status, partyId, callerRoom.ID, targetRoom.ID, account.RoomServerID);
			GuildMatchProtocolTrace.Event(client.ConnectionId, "1469_MATCH_ACTION_FORWARD_INVOKED", 1469, bodyBytes,
				"status=" + status + ";partyId=" + partyId + ";targetGuildMatchRoomId=" + guildMatchRoomId +
				";callerRoom=" + callerRoom.ID + ";targetRoom=" + targetRoom.ID +
				";roomServer=" + account.RoomServerID + ";mapping=canonical_high1_lowDWORD_to_unique_room_mirror");
		}

		// R187237 outer eServer_GUILDMATCH_MY_PARTYINFO_REQ wire 920 has no
		// request body. Forward only the authenticated user's current room identity
		// to RoomServer; it owns the live room master/name/guild snapshot.
		public static void Handle_MyPartyInfoRequest(ClientConnection client, byte[] packet, byte last)
		{
			ushort requestWire = string.Equals(GetProfileId(client), "R188607", StringComparison.OrdinalIgnoreCase) ? (ushort)191 : (ushort)920;
			int bodyBytes = GetBodyLength(packet);
			Account account = client != null ? client.CurrentAccount : null;
			if (bodyBytes != 0 || account == null || account.RoomServerID <= 0 ||
				account.CurrentRoomId <= 0 || account.Session <= 0)
			{
				Log.Warning("GuildMatch MY_PARTYINFO_REQ rejected user={0} room={1} bodyBytes={2} roomServer={3}",
					account != null ? account.UserNum : 0, account != null ? account.CurrentRoomId : 0,
					bodyBytes, account != null ? account.RoomServerID : 0);
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
					"MY_PARTYINFO_REQ_REJECTED", requestWire, bodyBytes, "reason=invalid_empty_request_or_no_room");
				return;
			}
			ServerStatus.ToRoomServer(
				new AG_To_RM_GuildMatchMyPartyInfoRequest(account.Session, account.CurrentRoomId, last),
				account.RoomServerID);
			GuildMatchProtocolTrace.Event(client.ConnectionId, "MY_PARTYINFO_REQ_FORWARDED", requestWire, bodyBytes, "roomServer=" + account.RoomServerID + ";room=" + account.CurrentRoomId);
		}
		// R187237 Raw80 is the GuildMatch Lobby JoinBtn1 request (Int32 value 79).
		// ACK1991 must carry the same 64-bit identity later published by MyPartyInfo.
		// Reserve its low DWORD centrally now, then pass that reservation through the
		// internal AgentServer->RoomServer create message so RoomKind79 materializes it.
		// Room state is diagnostic only: this callback can race asynchronous room state.
		public static void Handle_GetPartyIdRequest(ClientConnection client, byte[] packet, byte last)
		{
			int bodyBytes = GetBodyLength(packet);
			if (bodyBytes < 0)
			{
				Log.Warning("R187237 raw 80 request rejected invalid frame user={0}", GetUserNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "80_PARTY_ID_REQ_REJECTED", 80, bodyBytes, "reason=invalid_outer_frame");
				return;
			}
			if (bodyBytes != 4)
			{
				Log.Warning("R187237 raw 80 request withheld bodyBytes={0}; JoinBtn1 GuildMatch requires 4 bytes user={1}", bodyBytes, GetUserNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "80_PARTY_ID_REQ_OBSERVED_ACK_WITHHELD", 80, bodyBytes,
					"reason=body_variant_not_joinbtn1_int32;ackOpcode=1991;body=Int64_PartyID");
				return;
			}

			int requestValue = ReadInt32LE(packet, 2);
			Account account = client != null ? client.CurrentAccount : null;
			int roomId = account != null ? account.CurrentRoomId : 0;
			NormalRoom room = roomId != 0 ? Rooms.GetRoom(roomId) : null;
			int roomKind = room != null ? room.RoomKindID : 0;
			int roomServerId = room != null ? room.RoomServerID : (account != null ? account.RoomServerID : 0);
			int guildMatchRoomId = room != null ? room.GuildMatchRoomID : (account != null ? account.CurrentGuildMatchRoomId : 0);
			bool inGame = account != null && account.InGame;
			bool waitingRoomPending = account != null && account.GuildMatchWaitingRoomCreatePending;
			bool guildIdentityValid = account != null && account.GuildNum > 0 &&
				account.GuildInfo != null && account.GuildInfo.guildNum == account.GuildNum &&
				!string.IsNullOrWhiteSpace(account.GuildInfo.guildName);
			bool protocolModeValid = account != null && (account.GuildMatchType == 4 || account.GuildMatchType == 9);
			bool roomServerAvailable = Rooms.CheckRoomServer();
			int reservedGuildMatchRoomId = 0;
			bool reservationAlreadyExists = false;
			string rejectionReason = null;

			// Serialize JoinBtn1 retries against one another and against MAKE_ROOM's
			// create-pending transition. Without this lock two simultaneous Raw80
			// callbacks could reserve different IDs for the same account.
			lock (account != null ? account.GuildMatchWaitingRoomLock : new object())
			{
				reservedGuildMatchRoomId = account != null ? account.PendingGuildMatchRoomID : 0;
				reservationAlreadyExists = reservedGuildMatchRoomId > 0;
				bool lobbyHandshakeReady = account != null && account.GuildMatchLobbyHandshakeReady;

				if (requestValue != 79 || !guildIdentityValid || !protocolModeValid || !roomServerAvailable ||
					(account != null && reservedGuildMatchRoomId <= 0 && !lobbyHandshakeReady))
				{
					rejectionReason = requestValue != 79 ? "request_value_not_joinbtn1_79" :
						!guildIdentityValid ? "guild_identity_missing_or_mismatched" :
						!protocolModeValid ? "guildmatch_protocol_mode_missing" :
						!roomServerAvailable ? "roomserver_not_connected" :
						"guildmatch_lobby_handshake_missing";
				}
				else if (account != null && reservedGuildMatchRoomId <= 0)
				{
					try
					{
						reservedGuildMatchRoomId = Rooms.AllocateGuildMatchRoomID();
						account.PendingGuildMatchRoomID = reservedGuildMatchRoomId;
					}
					catch (Exception ex)
					{
						Log.Error(ex, "R187237 GuildMatch PartyID reservation failed user={0} guild={1}", account.UserNum, account.GuildNum);
						rejectionReason = "allocator_failure";
					}
				}
				if (account != null && rejectionReason == null)
				{
					// Retain one reservation until RoomKind79 MAKE_ROOM consumes it.
					account.GuildMatchLobbyHandshakeReady = false;
				}
			}

			if (rejectionReason != null || account == null)
			{
				string reason = rejectionReason ?? "account_missing";
				Log.Warning("R187237 raw 80 withheld requestValue={0} user={1} guild={2} inGame={3} pending={4} room={5} roomServer={6} roomKind={7} reason={8}",
					requestValue, account != null ? account.UserNum : 0, account != null ? account.GuildNum : 0,
					inGame, waitingRoomPending, roomId, roomServerId, roomKind, reason);
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
					"80_PARTY_ID_REQ_OBSERVED_ACK_WITHHELD", 80, bodyBytes,
					"requestValue=" + requestValue + ";inGame=" + inGame + ";waitingRoomPending=" + waitingRoomPending +
					";roomServer=" + roomServerId + ";roomKind=" + roomKind + ";guildMatchRoom=" + guildMatchRoomId +
					";reason=" + reason + ";ackOpcode=1991;body=Int64_PartyID");
				return;
			}
			ulong partyId = (1UL << 32) | (uint)reservedGuildMatchRoomId;
			Log.Information("R187237 raw 80 JoinBtn1 accepted requestValue={0} user={1} guild={2} partyId={3} reservation={4} duplicateReuse={5}",
				requestValue, account.UserNum, account.GuildNum, partyId, reservedGuildMatchRoomId,
				reservationAlreadyExists);
			GameRoomHandle.Handle_JoinGuildMatch(client, reservedGuildMatchRoomId, last);
			GuildMatchProtocolTrace.Event(client.ConnectionId, "80_PARTY_ID_ACK_SEND_INVOKED", 80, bodyBytes,
				"requestValue=79;ackLogicalOpcode=706;ackWireOpcode=1991;ackBodyBytes=8;partyId=" + partyId +
				";reservedGuildMatchRoomId=" + reservedGuildMatchRoomId +
				";reservationOwner=AgentServer;roomStateIsDiagnosticOnly=true;serializer=GameRoom_JoinGuildMatch");
		}

		public static void Handle_Protocol(ClientConnection client, byte[] packet, byte last)
		{
			ushort protocolWire = string.Equals(GetProfileId(client), "R188607", StringComparison.OrdinalIgnoreCase) ? (ushort)561 : (ushort)1306;
			int bodyBytes = GetBodyLength(packet);
			if (TryHandleR188607Protocol(client, packet, last, bodyBytes))
			{
				return;
			}
			if (bodyBytes == 12 || bodyBytes == 20)
			{
				ulong requestValue = ReadUInt64LE(packet, 2);
				int subCommand = ReadInt32LE(packet, 10);
				Account rankAccount = client != null ? client.CurrentAccount : null;
				if (requestValue == 6 && rankAccount != null && rankAccount.GuildNum > 0)
				{
					if (bodyBytes == 12 && subCommand == 0)
					{
						Log.Information("R187237 GuildMatch Occupation Rank my-guild request user={0} guild={1} rankKind=10",
							rankAccount.UserNum, rankAccount.GuildNum);
						GuildMatchHandle.Handle_OccupationRankMyGuild(client, last);
						GuildMatchProtocolTrace.Event(client.ConnectionId, "1306_OCCUPATION_RANK_MY_GUILD", protocolWire,
							bodyBytes, "protocolValue=6;subCommand=0;rankKind=10;ack=632");
						return;
					}
					if (bodyBytes == 20 && subCommand == 1)
					{
						int startRank = ReadInt32LE(packet, 14);
						int count = ReadInt32LE(packet, 18);
						if (startRank >= 1 && count >= 1 && count <= 10 && startRank <= int.MaxValue - count + 1)
						{
							Log.Information("R187237 GuildMatch Occupation Rank range request user={0} guild={1} rankKind=10 start={2} count={3}",
								rankAccount.UserNum, rankAccount.GuildNum, startRank, count);
							GuildMatchHandle.Handle_OccupationRankRange(client, startRank, count, last);
							GuildMatchProtocolTrace.Event(client.ConnectionId, "1306_OCCUPATION_RANK_RANGE", protocolWire,
								bodyBytes, "protocolValue=6;subCommand=1;rankKind=10;start=" + startRank + ";count=" + count + ";ack=1597");
							return;
						}
					}
					Log.Warning("R187237 GuildMatch Occupation Rank request rejected user={0} guild={1} bodyBytes={2} subCommand={3}",
						rankAccount.UserNum, rankAccount.GuildNum, bodyBytes, subCommand);
					GuildMatchProtocolTrace.Event(client.ConnectionId, "1306_OCCUPATION_RANK_REJECTED", protocolWire,
						bodyBytes, "protocolValue=" + requestValue + ";subCommand=" + subCommand + ";reason=invalid_shape_or_range");
					return;
				}
			}
			if (bodyBytes >= 18 && ReadUInt64LE(packet, 2) == 6 &&
				ReadInt32LE(packet, 10) == 2)
			{
				int searchNameBytes = packet[14] | (packet[15] << 8);
				if (searchNameBytes <= 256 && bodyBytes == 18 + searchNameBytes)
				{
					int searchCount = ReadInt32LE(packet, 16 + searchNameBytes);
					if (searchCount == 10)
					{
						// Client's occupation-rank search sends a legacy ANSI length-prefixed
						// guild-name string and count 10. No GuildMatch search DB contract
						// exists in this server, so record metadata and deliberately withhold
						// a success-shaped rank response.
						Log.Warning("R187237 GuildMatch Occupation Rank search withheld user={0} guild={1} searchNameBytes={2} count={3} reason=no_guildmatch_search_db",
							GetUserNum(client), GetGuildNum(client), searchNameBytes, searchCount);
						GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
							"1306_OCCUPATION_RANK_SEARCH_WITHHELD", protocolWire, bodyBytes,
							"protocolValue=6;subCommand=2;searchNameBytes=" + searchNameBytes +
							";count=10;dispatch=withheld_no_guildmatch_search_db");
						return;
					}
				}

				Log.Warning("R187237 GuildMatch Occupation Rank search rejected user={0} guild={1} bodyBytes={2} reason=invalid_string_or_count",
					GetUserNum(client), GetGuildNum(client), bodyBytes);
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null,
					"1306_OCCUPATION_RANK_SEARCH_REJECTED", protocolWire, bodyBytes,
					"protocolValue=6;subCommand=2;reason=invalid_shape_or_count");
				return;
			}

			if (bodyBytes == 12 || bodyBytes == 20)
			{
				Log.Warning("GuildMatch PROTOCOL non-mode request withheld profile={0} raw={1} bodyBytes={2} protocolValue={3}",
					GetProfileId(client), protocolWire, bodyBytes, ReadUInt64LE(packet, 2));
				return;
			}

			string bodyWords = bodyBytes == 8 ? GetBodyWordsLE16(packet) : "unavailable";
			string protocolValueLabel = bodyBytes == 8 ? GetProtocolValueLabel(packet) : "unavailable";
			Log.Warning(
				"GuildMatch PROTOCOL profile={0} raw={1} user={2} guild={3} bodyBytes={4} expectedBodyBytes=8 protocolValue={5} bodyWordsLE16={6} body={7}; legacy TalesKnight dispatch bypassed",
				GetProfileId(client), protocolWire, GetUserNum(client), GetGuildNum(client), bodyBytes,
				protocolValueLabel, bodyWords, GetBodyHex(packet));
			string protocolValue = bodyBytes == 8 ? GetProtocolModeValue(packet).ToString(System.Globalization.CultureInfo.InvariantCulture) : "invalid";
			Account account = client != null ? client.CurrentAccount : null;
			int protocolRevision = 0;
			int previousProtocolValue = 0;
			bool modeCached = false;
			if (account != null)
			{
				previousProtocolValue = account.GuildMatchType;
				if (bodyBytes == 8)
				{
					ulong value = GetProtocolModeValue(packet);
					// MatchType 0 is the normal-room type. Never use it as a fallback
					// for an unknown/malformed GuildMatch protocol value: doing so would
					// silently turn the account back into the normal-room path.
					if ((value == 4 || value == 9) && value <= int.MaxValue)
					{
						account.GuildMatchType = (int)value;
						protocolRevision = ++account.GuildMatchProtocolRevision;
						modeCached = true;
					}
				}
			}
			string dispatch = modeCached ? "mode_cached" : "mode_ignored_previous_preserved";
			Log.Information("GuildMatch PROTOCOL profile={0} user={1} previousProtocolValue={2} receivedProtocolValue={3} resultingProtocolValue={4} protocolRevision={5} dispatch={6}", GetProfileId(client), GetUserNum(client), previousProtocolValue, protocolValue, account != null ? account.GuildMatchType : 0, protocolRevision, dispatch);
			GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1306_HANDLER_REACHED", protocolWire, bodyBytes, "protocolValue=" + protocolValue + ";previousProtocolValue=" + previousProtocolValue + ";resultingProtocolValue=" + (account != null ? account.GuildMatchType : 0) + ";protocolRevision=" + protocolRevision + ";dispatch=" + dispatch);
		}

		// R188607 serializes the occupation-rank sub-protocol with a 6-byte header
		// (u16 tag=6, u32 auxiliary=0), followed by a 32-bit sub-command. R187237
		// used an 8-byte header for the same command family; that path remains below.
		private static bool TryHandleR188607Protocol(ClientConnection client, byte[] packet, byte last, int bodyBytes)
		{
			if (!string.Equals(GetProfileId(client), "R188607", StringComparison.OrdinalIgnoreCase)
				|| bodyBytes < 10 || packet == null || packet[2] != 6 || packet[3] != 0
				|| ReadInt32LE(packet, 4) != 0)
			{
				return false;
			}

			int subCommand = ReadInt32LE(packet, 8);
			if (subCommand == 0 && bodyBytes == 10)
			{
				Log.Information("R188607 GuildMatch occupation rank my-guild request user={0} guild={1} headerTag=6 subCommand=0 rankKind=10", GetUserNum(client), GetGuildNum(client));
				GuildMatchHandle.Handle_OccupationRankMyGuild(client, last);
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_MY_GUILD", 561, bodyBytes, "headerTag=6;headerAux=0;subCommand=0;rankKind=10;ackLogical=1668;ackRaw=280");
				return true;
			}

			if (subCommand == 1 && bodyBytes == 18)
			{
				int startRank = ReadInt32LE(packet, 12);
				int count = ReadInt32LE(packet, 16);
				if (startRank >= 1 && count >= 1 && count <= 10 && startRank <= int.MaxValue - count + 1)
				{
					Log.Information("R188607 GuildMatch occupation rank range request user={0} guild={1} start={2} count={3}", GetUserNum(client), GetGuildNum(client), startRank, count);
					GuildMatchHandle.Handle_OccupationRankRange(client, startRank, count, last);
					GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_RANGE", 561, bodyBytes, "headerTag=6;headerAux=0;subCommand=1;rankKind=10;start=" + startRank + ";count=" + count + ";ackLogical=1002;ackRaw=1781");
				}
				else
				{
					Log.Warning("R188607 GuildMatch occupation rank range rejected user={0} guild={1} start={2} count={3}", GetUserNum(client), GetGuildNum(client), startRank, count);
					GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_RANGE_REJECTED", 561, bodyBytes, "reason=invalid_range;start=" + startRank + ";count=" + count);
				}
				return true;
			}

			if (subCommand == 2 && bodyBytes >= 16)
			{
				int searchNameBytes = packet[12] | (packet[13] << 8);
				if (searchNameBytes <= 256 && bodyBytes == 16 + searchNameBytes)
				{
					int searchCount = ReadInt32LE(packet, 14 + searchNameBytes);
					if (searchCount == 10)
					{
						// No GuildMatch search DB contract exists; do not fabricate a rank ACK.
						Log.Warning("R188607 GuildMatch occupation-rank search withheld user={0} guild={1} searchNameBytes={2} count={3} reason=no_guildmatch_search_db", GetUserNum(client), GetGuildNum(client), searchNameBytes, searchCount);
						GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "R188607_OCCUPATION_RANK_SEARCH_WITHHELD", 561, bodyBytes, "headerTag=6;headerAux=0;subCommand=2;searchNameBytes=" + searchNameBytes + ";count=10;dispatch=withheld_no_guildmatch_search_db");
					}
					else
					{
						Log.Warning("R188607 GuildMatch occupation-rank search rejected user={0} count={1}", GetUserNum(client), searchCount);
					}
				}
				else
				{
					Log.Warning("R188607 GuildMatch occupation-rank search rejected user={0} bodyBytes={1} searchNameBytes={2}", GetUserNum(client), bodyBytes, searchNameBytes);
				}
				return true;
			}

			return false;
		}

		private static int GetUserNum(ClientConnection client)
		{
			return client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0;
		}

		private static int GetGuildNum(ClientConnection client)
		{
			return client != null && client.CurrentAccount != null ? client.CurrentAccount.GuildNum : 0;
		}

		private static int ReadInt32LE(byte[] packet, int offset)
		{
			uint value = (uint)packet[offset]
				| ((uint)packet[offset + 1] << 8)
				| ((uint)packet[offset + 2] << 16)
				| ((uint)packet[offset + 3] << 24);
			return unchecked((int)value);
		}

		private static ulong ReadUInt64LE(byte[] packet, int offset)
		{
			ulong value = 0;
			for (int i = 0; i < 8; i++)
			{
				value |= (ulong)packet[offset + i] << (8 * i);
			}
			return value;
		}

		private static int GetBodyLength(byte[] packet)
		{
			// A valid decrypted outer frame has a 2-byte opcode and a trailing sequence byte.
			// Return -1 for a truncated frame so it cannot be mistaken for a valid empty body.
			return packet == null || packet.Length < 3 ? -1 : packet.Length - 3;
		}

		private static string GetBodyHex(byte[] packet)
		{
			int length = GetBodyLength(packet);
			return length <= 0 ? (length == 0 ? "<empty>" : "<invalid-frame>") : BitConverter.ToString(packet, 2, length);
		}

		// CSV descriptor b8 defines one 8-byte value. Decode the complete LE64 scalar;
		// observed values 4 and 9 are retained without assigning UI-mode semantics.
		private static ulong GetProtocolModeValue(byte[] packet)
		{
			ulong value = 0;
			for (int i = 0; i < 8; i++)
			{
				value |= (ulong)packet[2 + i] << (8 * i);
			}
			return value;
		}

		private static string GetProtocolValueLabel(byte[] packet)
		{
			ulong mode = GetProtocolModeValue(packet);
			switch (mode)
			{
				case 4:
					return "ProtocolValue(4)";
				case 9:
					return "ProtocolValue(9)";
				default:
					return string.Format("Unknown({0})", mode);
			}
		}

		// Diagnostic-only grouping of the single b8 body into four LE16 chunks;
		// these chunks are not separate CSV fields.
		private static string GetBodyWordsLE16(byte[] packet)
		{
			return string.Format(
				"{0},{1},{2},{3}",
				packet[2] | (packet[3] << 8),
				packet[4] | (packet[5] << 8),
				packet[6] | (packet[7] << 8),
				packet[8] | (packet[9] << 8));
		}
	}
}

using System;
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
	/// Raw-wire entry points for R187237 GuildMatch packets that do not share
	/// the legacy outer-opcode namespace. The 646 success ACK is provisional:
	/// its exact client-side field reads and accepted semantics remain unverified.
	/// </summary>
	public static class GuildMatchR187237Handle
	{
		public static void Handle_GetGuildInfoRequest(ClientConnection client, byte[] packet, byte last)
		{
			int bodyBytes = GetBodyLength(packet);
			if (bodyBytes != 0)
			{
				Log.Warning("R187237 GuildMatch GET_GUILD_INFO_REQ raw=1642 invalidFrameOrBodyLength={0} user={1} guild={2}", bodyBytes, GetUserNum(client), GetGuildNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1642_ACK_REJECTED", 1642, bodyBytes, "reason=malformed_request_body");
				return;
			}

			Account account = client != null ? client.CurrentAccount : null;
			if (account == null || account.GuildNum <= 0)
			{
				Log.Warning("R187237 GuildMatch GET_GUILD_INFO_REQ rejected: no guild user={0}", GetUserNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1642_ACK_REJECTED", 1642, bodyBytes, "reason=account_has_no_guild");
				return;
			}

			int matchType = account.GuildMatchType;
			int protocolRevisionAtAck = account.GuildMatchProtocolRevision;
			if (matchType != 4 && matchType != 9)
			{
				Log.Warning("R187237 GuildMatch GET_GUILD_INFO_REQ has no cached protocol mode user={0} guild={1} mode={2} protocolRevision={3}", account.UserNum, account.GuildNum, matchType, protocolRevisionAtAck);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ACK_REJECTED", 1642, bodyBytes, "reason=mode_missing;mode=" + matchType + ";protocolRevision=" + protocolRevisionAtAck);
				return;
			}

			GuildInfo guildInfo = account.GuildInfo;
			if (guildInfo == null || guildInfo.guildNum != account.GuildNum || string.IsNullOrWhiteSpace(guildInfo.guildName))
			{
				if (!GuildHandle.GetGuildInfo(account.NickName, out guildInfo) || guildInfo.guildNum != account.GuildNum || string.IsNullOrWhiteSpace(guildInfo.guildName))
				{
					Log.Warning("R187237 GuildMatch GET_GUILD_INFO_REQ could not load guild name user={0} guild={1}", account.UserNum, account.GuildNum);
					GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ACK_REJECTED", 1642, bodyBytes, "reason=guild_data_missing_or_mismatched");
					return;
				}
				account.GuildInfo = guildInfo;
			}

			// R187237 CSV: success ACK 646 has two 4-byte fields. The exact callback reads and
			// accepted field semantics have not been recovered; this remains a provisional response.
			// 646 is a raw R187237 wire opcode and must bypass the legacy TX map.
			bool submitted = client.SendAsyncRaw(new GuildMatchGetGuildInfoAck(matchType, 0, last));
			if (submitted)
			{
				Log.Information("R187237 GuildMatch GET_GUILD_INFO_ACK write submitted to connection actor user={0} guild={1} ackMode={2} protocolRevisionAtAck={3} guildNameLength={4}", account.UserNum, account.GuildNum, matchType, protocolRevisionAtAck, guildInfo.guildName.Length);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ACK_WRITE_SUBMITTED", 1642, bodyBytes, "ackOpcode=646;ackBodyBytes=8;ackMode=" + matchType + ";failedReason=0;protocolRevision=" + protocolRevisionAtAck);
				TryCreateWaitingRoom(client, account, matchType, last);
			}
			else
			{
				Log.Warning("R187237 GuildMatch GET_GUILD_INFO_ACK was not queued user={0} guild={1} ackMode={2}", account.UserNum, account.GuildNum, matchType);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ACK_WRITE_NOT_SUBMITTED", 1642, bodyBytes, "ackOpcode=646;reason=send_rejected_or_exception");
				return;
			}
		}


		private static void TryCreateWaitingRoom(ClientConnection client, Account account, int matchType, byte last)
		{
			if (client == null || account == null || (matchType != 4 && matchType != 9))
				return;
			if (account.GuildNum <= 0 || account.GuildInfo == null ||
				account.GuildInfo.guildNum != account.GuildNum ||
				string.IsNullOrWhiteSpace(account.GuildInfo.guildName))
			{
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_REJECTED", 1642, 0, "reason=guild_identity_missing_or_mismatched");
				return;
			}
			if (account.InGame || account.CurrentRoomId != 0)
			{
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_SKIPPED", 1642, 0, "reason=account_already_in_room;room=" + account.CurrentRoomId);
				return;
			}
			if (!RoomHolder.RoomKindInfos.TryGetValue(79, out RoomKindInfo roomKindInfo))
			{
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_REJECTED", 1642, 0, "reason=room_kind_79_not_registered");
				return;
			}
			if (!Rooms.CheckRoomServer())
			{
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_REJECTED", 1642, 0, "reason=no_room_server");
				return;
			}

			lock (account.GuildMatchWaitingRoomLock)
			{
				if (account.GuildMatchWaitingRoomCreatePending || account.InGame || account.CurrentRoomId != 0)
				{
					GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_SKIPPED", 1642, 0, "reason=already_pending_or_in_room");
					return;
				}
				account.GuildMatchWaitingRoomCreatePending = true;
			}

			RoomSettings settings = new RoomSettings
			{
				Name = account.GuildInfo.guildName,
				Password = string.Empty,
				IsTeamPlay = 0,
				ItemType = 0,
				IsStepOn = false,
				MapNum = 1,
				RoomKindID = 79,
				roomkindinfo = roomKindInfo
			};
			try
			{
				ServerStatus.ToRoomServer(new RM_SendPlayerInfo(account, settings, 0, last), 0);
				Log.Information("R187237 GuildMatch waiting-room create request submitted user={0} guild={1} mode={2} roomKind=79 nameLength={3} passwordLength=0",
					account.UserNum, account.GuildNum, matchType, settings.Name.Length);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_REQUEST_SUBMITTED", 1642, 0,
					"roomKind=79;mode=" + matchType + ";nameSource=guildName;password=empty;pipeline=RM_CreateRoom_REQ");
			}
			catch (Exception ex)
			{
				lock (account.GuildMatchWaitingRoomLock)
					account.GuildMatchWaitingRoomCreatePending = false;
				Log.Error(ex, "R187237 GuildMatch waiting-room create request failed user={0} guild={1}", account.UserNum, account.GuildNum);
				GuildMatchProtocolTrace.Event(client.ConnectionId, "1642_ROOM_CREATE_NOT_SUBMITTED", 1642, 0, "reason=roomserver_forward_exception");
			}
		}


		// These R187237 requests have confirmed client-side names but no approved
		// body-to-legacy mapping yet. Consume them at the raw boundary so they cannot
		// fall through into an unrelated R186632 logical opcode with the same number.
		// Raw 1469 is now known to be Int16 status + Int64 PartyID; its relationship
		// to the legacy Int32 GuildMatchRoomID is not established, so it stays withheld.
		// 295 is password-bearing: record metadata only and never inspect/log its body.
		public static void Handle_UnmappedStageRequest(ClientConnection client, byte[] packet, ushort rawOpcode)
		{
			int bodyBytes = GetBodyLength(packet);
			string eventName;
			switch (rawOpcode)
			{
				case 920: eventName = "920_MY_PARTYINFO_REQ_REACHED"; break;
				case 1459: eventName = "1459_SEARCHING_PARTY_START_REQ_REACHED"; break;
				case 1469: eventName = "1469_MATCH_ACTION_REQ_REACHED"; break;
				case 295: eventName = "295_ENTER_ROOM_GUILDMATCH_REQ_REACHED"; break;
				default: return;
			}

			string withholdingReason = rawOpcode == 1469
				? "body=Int16_status+Int64_PartyID;reason=PartyID_to_server_entity_mapping_unverified"
				: rawOpcode == 295 ? "body=redacted" : "reason=body_contract_unverified";
			Log.Warning(
				"R187237 GuildMatch request raw={0} bodyBytes={1}; dispatch withheld: {2}",
				rawOpcode,
				bodyBytes,
				withholdingReason);
			GuildMatchProtocolTrace.Event(
				client != null ? client.ConnectionId : null,
				eventName,
				rawOpcode,
				bodyBytes,
				rawOpcode == 1469
					? "dispatch=withheld;body=Int16_status+Int64_PartyID;reason=PartyID_mapping_unverified"
					: rawOpcode == 295 ? "dispatch=withheld;body=redacted" : "dispatch=withheld;body=not_captured");
		}

		// R187237 raw 80 is named GET_PARTY_ID_REQ in the Client CSV. Task73/74
		// disassembly binds the standalone GuildMatch helper to an exact Int32 body.
		// Other Raw80 byte sequences found in Farm Point/MyRoom are nested after their
		// parent opcode in compound buffers; they are not standalone top-level requests.
		// The request Int32's semantic meaning and the ACK1991 response binding remain
		// unverified. MyPartyInfo exposes a candidate Int64 key composed from
		// GuildMatchRoomID + high DWORD 1, but do not emit it until lifecycle binding
		// is proven. Keep legacy Account.CurrentPartyID (Int32) separate.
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
				Log.Warning("R187237 raw 80 request rejected bodyBytes={0} expectedBodyBytes=4 user={1}", bodyBytes, GetUserNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "80_PARTY_ID_REQ_REJECTED", 80, bodyBytes, "reason=invalid_request_body_length;expected=4");
				return;
			}

			int requestValue = ReadInt32LE(packet, 2);
			Account account = client != null ? client.CurrentAccount : null;
			int roomId = account != null ? account.CurrentRoomId : 0;
			// RoomServer room IDs are signed Int32 values and may be negative; only 0 means no room.
			NormalRoom room = roomId != 0 ? Rooms.GetRoom(roomId) : null;
			// Task77: at least one direct sender is the Lobby_GuildJoinGuide UI path.
			// Room creation and the UserEnterRoomOK mirror update are asynchronous; Raw80 may
			// arrive while GuildMatchWaitingRoomCreatePending is true and InGame is still false.
			// Room state is context-only diagnostics, not a Raw80 validity/ACK precondition.
			int roomKind = room != null ? room.RoomKindID : 0;
			int roomServerId = room != null ? room.RoomServerID : 0;
			int guildMatchRoomId = room != null ? room.GuildMatchRoomID : 0;
			int accountGuildMatchRoomId = account != null ? account.CurrentGuildMatchRoomId : 0;
			ulong candidatePartyId = accountGuildMatchRoomId > 0 ? (1UL << 32) | (uint)accountGuildMatchRoomId : 0UL;
			bool inGame = account != null && account.InGame;
			bool waitingRoomPending = account != null && account.GuildMatchWaitingRoomCreatePending;
			Log.Warning("R187237 raw 80 request parsed requestValue={0} bodyBytes={1}; ACK withheld user={2} inGame={3} waitingRoomPending={4} room={5} roomServer={6} roomKind={7} guildMatchRoom={8} accountGuildMatchRoom={9} candidatePartyId={10} reason=request_binding_unverified",
				requestValue, bodyBytes, account != null ? account.UserNum : 0, inGame, waitingRoomPending, roomId, roomServerId, roomKind, guildMatchRoomId, accountGuildMatchRoomId, candidatePartyId);
			GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "80_PARTY_ID_REQ_OBSERVED_ACK_WITHHELD", 80, bodyBytes,
				"requestValue=" + requestValue + ";inGame=" + inGame + ";waitingRoomPending=" + waitingRoomPending + ";roomServer=" + roomServerId + ";roomKind=" + roomKind + ";guildMatchRoom=" + guildMatchRoomId + ";accountGuildMatchRoom=" + accountGuildMatchRoomId + ";candidatePartyId=" + candidatePartyId +
				";reason=request_binding_unverified;ackOpcode=1991;body=Int64_PartyID;server_value_source=my_partyinfo_candidate;request_binding=unverified");
		}

		public static void Handle_Protocol(ClientConnection client, byte[] packet)
		{
			int bodyBytes = GetBodyLength(packet);
			string bodyWords = bodyBytes == 8 ? GetBodyWordsLE16(packet) : "unavailable";
			string protocolValueLabel = bodyBytes == 8 ? GetProtocolValueLabel(packet) : "unavailable";
			Log.Warning(
				"R187237 GuildMatch PROTOCOL raw=1306 user={0} guild={1} bodyBytes={2} expectedBodyBytes=8 protocolValue={3} bodyWordsLE16={4} body={5}; legacy TalesKnight dispatch bypassed",
				GetUserNum(client),
				GetGuildNum(client),
				bodyBytes,
				protocolValueLabel,
				bodyWords,
				GetBodyHex(packet));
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
			Log.Information("R187237 GuildMatch PROTOCOL user={0} previousProtocolValue={1} receivedProtocolValue={2} resultingProtocolValue={3} protocolRevision={4} dispatch={5}", GetUserNum(client), previousProtocolValue, protocolValue, account != null ? account.GuildMatchType : 0, protocolRevision, dispatch);
			GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1306_HANDLER_REACHED", 1306, bodyBytes, "protocolValue=" + protocolValue + ";previousProtocolValue=" + previousProtocolValue + ";resultingProtocolValue=" + (account != null ? account.GuildMatchType : 0) + ";protocolRevision=" + protocolRevision + ";dispatch=" + dispatch);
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

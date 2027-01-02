using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer;
using AgentServer.Holders;
using AgentServer.Network;
using AgentServer.Network.Connections;
using AgentServer.Packet.RoomServer;
using AgentServer.Packet.Send;
using AgentServer.Structuring;
using AgentServer.Structuring.Opcode;
using AgentServer.Structuring.Room;
using LocalCommons.Network;
using LocalCommons.Utilities;
using NetMsg.Room;
using Serilog;

namespace AgentServer.Packet
{
	public class GameRoomHandle
	{
		public static void Handle_CreateGameRoom(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			if (currentAccount.InGame)
			{
				bool hasPendingGuildMatchReservation;
				lock (currentAccount.GuildMatchWaitingRoomLock)
				{
					hasPendingGuildMatchReservation = currentAccount.PendingGuildMatchRoomID > 0;
				}
				if (hasPendingGuildMatchReservation)
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
				}
				return;
			}
			RoomSettings requested;
			try
			{
				requested = ReadCreateRoomRequest(reader);
			}
			catch (FormatException)
			{
				Client.SendAsync(new GameRoom_CreateRoomError(9, last));
				Log.Warning("Malformed MAKE_ROOM userNum: {0}", currentAccount.UserNum);
				return;
			}
			string name = requested.Name;
			string password = requested.Password;
			int num = requested.MapNum;
			int num3 = requested.RoomKindID;
			int reservedGuildMatchRoomID = 0;
			int isTeamPlay = requested.IsTeamPlay;
			int itemType = requested.ItemType;
			bool isStepOn = requested.IsStepOn;
			Log.Information("MAKE_ROOM parsed userNum={0} roomKind={1} map={2} team={3} itemType={4} stepOn={5} passwordSet={6}",
				currentAccount.UserNum, num3, num, isTeamPlay, itemType, isStepOn, !string.IsNullOrEmpty(password));
			if (num3 == 79)
			{
				GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_MAKE_ROOM_REACHED", 448, reader.Size - 3,
					"roomKind=79;map=" + num + ";team=" + isTeamPlay + ";itemType=" + itemType + ";reservedGuildMatchRoomId=" + currentAccount.PendingGuildMatchRoomID + ";passwordWillBeCleared=true");
			}
			if (num3 == 79)
			{
				lock (currentAccount.GuildMatchWaitingRoomLock)
				{
					reservedGuildMatchRoomID = currentAccount.PendingGuildMatchRoomID;
				}
				if (reservedGuildMatchRoomID <= 0)
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
					Log.Warning("GuildMatch MAKE_ROOM rejected without ACK1991 reservation userNum={0}", currentAccount.UserNum);
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_REJECTED", 448, reader.Size - 3, "reason=partyid_reservation_missing");
					return;
				}
				if (currentAccount.GuildNum <= 0 || currentAccount.GuildInfo == null ||
					currentAccount.GuildInfo.guildNum != currentAccount.GuildNum ||
					string.IsNullOrWhiteSpace(currentAccount.GuildInfo.guildName))
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
					Log.Warning("GuildMatch waiting-room create rejected: missing guild identity userNum={0} guild={1}", currentAccount.UserNum, currentAccount.GuildNum);
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_REJECTED", 448, reader.Size - 3, "reason=guild_identity_missing_or_mismatched");
					return;
				}

				// Guild Match waiting rooms are named after the creator's guild and never use a room password.
				name = currentAccount.GuildInfo.guildName;
				password = string.Empty;
			}
			if (!RoomHolder.RoomKindInfos.TryGetValue(num3, out var value))
			{
				Client.SendAsync(new GameRoom_CreateRoomError(9, last));
				Log.Warning("Invalid RoomKind ID:{0} userNum: {1}", num3, currentAccount.UserNum);
				if (num3 == 79)
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_REJECTED", 448, reader.Size - 3, "reason=room_kind_79_not_registered");
				}
				return;
			}

			if (value.GameMode == 39)
			{
				if (!ServerSettingHolder.ServerSettings.useThankOfferingSystem)
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
					return;
				}
				if (!ThankOfferingSystem.ThankOfferingSchedule.TryGetValue(ServerSettingHolder.ServerSettings.ThankOfferingSchedule_CurNum, out var value2))
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
					return;
				}
				if (!(value2.StartTime <= DateTime.Now) || !(DateTime.Now <= value2.EndTime))
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
					return;
				}
			}
			if (!Rooms.CheckRoomServer())
			{
				Client.SendAsync(new GameRoom_CreateRoomError(9, last));
				Log.Error("No room server connected!");
				if (num3 == 79)
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_REJECTED", 448, reader.Size - 3, "reason=no_room_server");
				}
				return;
			}
			RoomSettings roomsetting = new RoomSettings
			{
				Name = name,
				Password = password,
				IsTeamPlay = isTeamPlay,
				ItemType = itemType,
				IsStepOn = isStepOn,
				// Official park ENTER numMap=1 (shu maps). MapNum=0 broke Shu park.
				MapNum = ((num3 == ParkRoomKindId) ? 1 : ((value.GameMode == 55) ? ((num <= 0) ? 0 : num) : ((num <= 0) ? 1 : num))),
				RoomKindID = num3,
				roomkindinfo = value
			};
			bool guildMatchCreatePending = false;
			if (num3 == 79)
			{
				bool duplicateCreatePending = false;
				lock (currentAccount.GuildMatchWaitingRoomLock)
				{
					if (currentAccount.GuildMatchWaitingRoomCreatePending)
					{
						duplicateCreatePending = true;
					}
					else if (currentAccount.PendingGuildMatchRoomID == reservedGuildMatchRoomID &&
						reservedGuildMatchRoomID > 0)
					{
						currentAccount.GuildMatchWaitingRoomCreatePending = true;
						guildMatchCreatePending = true;
					}
				}
				if (duplicateCreatePending)
				{
					Log.Warning("GuildMatch MAKE_ROOM duplicate ignored while create is pending userNum={0}", currentAccount.UserNum);
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_SKIPPED", 448, reader.Size - 3, "reason=create_already_pending");
					return;
				}
				if (!guildMatchCreatePending)
				{
					Client.SendAsync(new GameRoom_CreateRoomError(9, last));
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_REJECTED", 448, reader.Size - 3, "reason=reservation_changed_before_forward");
					return;
				}
			}

			try
			{
				ServerStatus.ToRoomServer(new RM_SendPlayerInfo(currentAccount, roomsetting, 0, reservedGuildMatchRoomID, last), 0);
				if (num3 == 79)
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_ROOMSERVER_FORWARD_CALL_RETURNED", 448, reader.Size - 3, "roomKind=79;guildNameApplied=true;passwordCleared=true;createPending=true");
				}
			}
			catch (Exception ex)
			{
				if (guildMatchCreatePending)
				{
					lock (currentAccount.GuildMatchWaitingRoomLock)
					{
						currentAccount.GuildMatchWaitingRoomCreatePending = false;
						currentAccount.PendingGuildMatchRoomID = 0;
						currentAccount.GuildMatchLobbyHandshakeReady = false;
					}
				}
				Client.SendAsync(new GameRoom_CreateRoomError(9, last));
				Log.Error(ex, "MAKE_ROOM RoomServer forward failed userNum={0} roomKind={1}", currentAccount.UserNum, num3);
				if (num3 == 79)
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "448_GUILDMATCH_CREATE_REJECTED", 448, reader.Size - 3, "reason=roomserver_forward_exception");
				}
			}
		}

		// Current Client MAKE_ROOM_REQ writer 0x141866f10 (body helper 0x141867ad0):
		// four int32s, THREE ushort-length strings (name, auxiliary, password),
		// then kind/options. The auxiliary string is separate even when empty.
		internal static RoomSettings ReadCreateRoomRequest(PacketReader reader)
		{
			if (reader.Remaining < 16) throw new FormatException("MAKE_ROOM header");
			reader.Offset += 12;
			int map = reader.ReadLEInt32();
			string name = ReadCreateRoomString(reader);
			ReadCreateRoomString(reader); // auxiliary string, normally empty
			string password = ReadCreateRoomString(reader);
			if (reader.Remaining < 16) throw new FormatException("MAKE_ROOM options");
			int kind = reader.ReadLEInt32();
			reader.ReadLEInt32();
			int team = reader.ReadLEInt32();
			int optionsStart = reader.Offset;
			int itemOffset = reader.Offset;
			int item = reader.ReadByte();
			byte option1 = reader.ReadByte();
			byte option2 = reader.ReadByte();
			int stepOffset = reader.Offset;
			bool step = reader.ReadBoolean();
			string optionTail = BitConverter.ToString(reader.Buffer, optionsStart,
				Math.Max(0, reader.Size - optionsStart));
			Log.Information("MAKE_ROOM option bytes offset={0} tail={1} item@{2}={3} reserved={4},{5} step@{6}={7}",
				optionsStart, optionTail, itemOffset, item, option1, option2, stepOffset, step);
			return new RoomSettings { Name = name, Password = password, MapNum = map,
				RoomKindID = kind, IsTeamPlay = team, ItemType = item, IsStepOn = step };
		}

		private static string ReadCreateRoomString(PacketReader reader)
		{
			if (reader.Remaining < 2) throw new FormatException("MAKE_ROOM string length");
			int length = reader.ReadLEUInt16();
			if (length > reader.Remaining) throw new FormatException("MAKE_ROOM string data");
			return reader.ReadBig5StringSafe(length);
		}

		public static void Handle_LeaveRoom(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			NormalRoom room = Rooms.GetRoom(currentAccount.CurrentRoomId);
			try
			{
				if (currentAccount.InGame && room != null)
				{
					ServerStatus.ToRoomServer(new RM_PlayerLeaveRoom(currentAccount, isDisconnect: false, last), room.RoomServerID);
				}
			}
			catch (Exception ex)
			{
				Log.Error("Player [{0}] error on leave room:\r\n{1}", currentAccount.NickName, ex.ToString());
			}
		}

		public static void Handle_RoomControl(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			int num = reader.Size - reader.Offset;
			byte[] array = new byte[num];
			Buffer.BlockCopy(reader.Buffer, reader.Offset, array, 0, num);
			ServerStatus.ToRoomServer(new RM_Packet
			{
				Session = currentAccount.Session,
				data = array
			}, currentAccount.RoomServerID);
		}

		public static void Handle_PackedRoomWrap(ClientConnection Client, PacketReader reader, byte last)
		{
			bool isR188607Profile = string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
			ushort outerWire = isR188607Profile ? (ushort)824 : (ushort)1885;
			ushort registrationWire = isR188607Profile ? (ushort)1326 : (ushort)1348;
			ushort matchActionWire = isR188607Profile ? (ushort)1909 : (ushort)1266;
			_ = last;
			Account currentAccount = Client.CurrentAccount;
			int num = reader.Size - reader.Offset;
			if (num < 2 || currentAccount == null)
			{
				return;
			}
			byte[] array = new byte[num];
			Buffer.BlockCopy(reader.Buffer, reader.Offset, array, 0, num);
			ushort innerWire = (ushort)(array[0] | (array[1] << 8));
			// Metadata-only receipt marker for the selected profile's packed room envelope.
			// This distinguishes "client sent no room packet" from "client sent a different
			// inner opcode"; no packet body or account data is recorded.
			GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_PACKED_ENVELOPE_REACHED",
				outerWire, Math.Max(0, num - 3), "innerWire=" + innerWire + ";dispatch=RoomServer");
			if (innerWire == registrationWire)
			{
				GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_INNER_REGIST_MATCH_REQ_REACHED",
					innerWire, Math.Max(0, num - 3), "outerWire=" + outerWire + ";dispatch=RoomServer");
			}
			if (innerWire == matchActionWire)
			{
				if (currentAccount.RoomServerID <= 0 ||
					!global::AgentServer.RoomServer.RoomServerList.ContainsKey(currentAccount.RoomServerID))
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_INNER_MATCH_ACTION_REJECTED",
						innerWire, Math.Max(0, num - 3), "reason=roomserver_not_connected");
					return;
				}
				int bodyBytes = Math.Max(0, num - 3);
				if (bodyBytes != 10)
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_INNER_MATCH_ACTION_REJECTED",
						innerWire, bodyBytes, "reason=expected_int16_status_plus_int64_partyid");
					return;
				}
				short status = unchecked((short)(array[2] | (array[3] << 8)));
				ulong partyId = 0;
				for (int i = 0; i < 8; i++)
				{
					partyId |= (ulong)array[4 + i] << (8 * i);
				}
				uint partyIdLow = (uint)partyId;
				uint partyIdHigh = (uint)(partyId >> 32);
				NormalRoom currentGuildRoom = Rooms.GetRoom(currentAccount.CurrentRoomId);
				if (status < 1 || status > 3 || partyIdHigh != 1 || partyIdLow == 0 ||
					partyIdLow > int.MaxValue || currentGuildRoom == null ||
					currentGuildRoom.RoomKindID != 79 ||
					currentGuildRoom.RoomServerID != currentAccount.RoomServerID ||
					currentGuildRoom.GuildNum != currentAccount.GuildNum ||
					currentGuildRoom.GuildMatchRoomID != (int)partyIdLow)
				{
					GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_INNER_MATCH_ACTION_REJECTED",
						innerWire, bodyBytes, "status=" + status + ";partyIdHigh=" + partyIdHigh +
						";partyIdLow=" + partyIdLow + ";currentRoom=" + currentAccount.CurrentRoomId +
						";currentGuildMatchRoom=" + (currentGuildRoom != null ? currentGuildRoom.GuildMatchRoomID : 0) +
						";reason=partyid_not_current_canonical_room_identity");
					return;
				}
				GuildMatchProtocolTrace.Event(Client.ConnectionId, "ROOM_INNER_MATCH_ACTION_VALIDATED",
					innerWire, bodyBytes, "status=" + status + ";partyIdHigh=1;partyIdLow=" + partyIdLow +
					";currentRoom=" + currentAccount.CurrentRoomId + ";dispatch=RoomServer");
			}
			if (Conf.ProtocolDebug)
			{
				Log.Information("Packed room wrap outerWire={0} innerWire={1} bytes={2}", outerWire, innerWire, num);
			}
			ServerStatus.ToRoomServer(new RM_Packet
			{
				Session = currentAccount.Session,
				data = array
			}, currentAccount.RoomServerID);
		}

		public static void Handle_GameEndInfo(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			float racedistance = reader.ReadLESingle();
			float mapMaxDistance = reader.ReadLESingle();
			short gameendtype = reader.ReadLEInt16();
			Utility.CurrentTimeMilliseconds();
			UserGameEndInfo info = new UserGameEndInfo
			{
				racedistance = racedistance,
				MapMaxDistance = mapMaxDistance,
				gameendtype = gameendtype
			};
			ServerStatus.ToRoomServer(new RM_GameEndInfo(currentAccount, info, last), currentAccount.RoomServerID);
		}

		public static void Handle_PlayerList(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			NormalRoom room = Rooms.GetRoom(currentAccount.CurrentRoomId);
			if (room != null)
			{
				ServerStatus.ToRoomServer(new RM_GetPlayerPosList(currentAccount, last), room.RoomServerID);
			}
		}

		public static void Handle_GetRoomList(ClientConnection Client, PacketReader reader, byte last)
		{
			Account User = Client.CurrentAccount;
			bool isR188607 = string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
			if (isR188607)
			{
				// Client writer 0x140720AB0: BYTE, UInt16-length string, DWORD, BYTE.
				// Capture widths/values without logging the user-entered search text.
				int requestStart = reader.Offset;
				try
				{
					if (reader.Remaining >= 8)
					{
						byte fieldByte0 = reader.ReadByte();
						ushort textLength = reader.ReadLEUInt16();
						if (textLength <= reader.Remaining - 5)
						{
							_ = reader.ReadBig5StringSafe(textLength);
							int fieldDword = reader.ReadLEInt32();
						byte fieldByte1 = reader.ReadByte();
						int exactRoomKindMatches = Rooms.RoomList.Values.Count(room => room.RoomKindID == fieldDword);
						R188607DiagnosticLog.Write("ROOM_LIST_REQUEST_WIRE",
							string.Format("connection={0} userNum={1} fieldByte0={2} searchTextBytes={3} fieldDword={4} fieldByte1={5} exactRoomKindMatchesForDword={6} remainingAfterParse={7}",
								Client.ConnectionId, User != null ? User.UserNum : 0, fieldByte0, textLength,
								fieldDword, fieldByte1, exactRoomKindMatches, reader.Remaining));
						}
						else
						{
							R188607DiagnosticLog.Write("ROOM_LIST_REQUEST_WIRE_MALFORMED",
								string.Format("connection={0} userNum={1} fieldByte0={2} textLength={3} remaining={4}",
									Client.ConnectionId, User != null ? User.UserNum : 0, fieldByte0, textLength, reader.Remaining));
						}
					}
					else
					{
						R188607DiagnosticLog.Write("ROOM_LIST_REQUEST_WIRE_MALFORMED",
							string.Format("connection={0} userNum={1} remaining={2}",
								Client.ConnectionId, User != null ? User.UserNum : 0, reader.Remaining));
					}
				}
				catch (Exception ex)
				{
					R188607DiagnosticLog.Write("ROOM_LIST_REQUEST_WIRE_ERROR",
						string.Format("connection={0} userNum={1} error={2}",
							Client.ConnectionId, User != null ? User.UserNum : 0, ex.GetType().Name));
				}
				finally
				{
					reader.Offset = requestStart;
				}
			}
			int roomkindid = reader.ReadLEInt32();
			int reserved = reader.ReadLEInt32();
			int page = reader.ReadLEInt32();
			byte getCount = reader.ReadByte();
			List<NormalRoom> list = Rooms.RoomList.Values.Where((NormalRoom room) => room.RoomKindID == roomkindid).ToList();
			if (roomkindid == 79)
			{
				// The GuildMatch browser shows rival waiting rooms as candidates, but
				// never exposes a list to accounts without a canonical guild identity.
				list = User.GuildNum > 0 && User.GuildInfo != null &&
					User.GuildInfo.guildNum == User.GuildNum
					? list.Where((NormalRoom room) => room.GuildNum > 0 && room.GuildNum != User.GuildNum).ToList()
					: new List<NormalRoom>();
			}
			if (!isR188607)
			{
				// Legacy profiles continue to use the historical fixed-width request parse.
				string roomCandidates = string.Join(",", list.OrderBy(room => room.ID).Take(16)
					.Select(room => string.Format("{0}:{1}:{2}:{3}/{4}:{5}", room.ID, room.RoomKindID,
						room.MapNum, room.PlayerCount, room.SlotCount, room.isPlaying ? 1 : 0)));
				Log.Debug("ROOM_LIST legacy parse roomKind={0} reserved={1} page={2} requestedCount={3} candidateCount={4}",
					roomkindid, reserved, page, getCount, list.Count);
			}
			Client.SendAsync(new GameRoom_GetRoomList(list, roomkindid, page, getCount, last));
		}

		public static void Handle_EnterRoom(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			int roomsession = reader.ReadLEInt32();
			int num = reader.ReadLEInt16();
			string pw = string.Empty;
			if (num > 0)
			{
				pw = reader.ReadBig5StringSafe(num);
			}
			NormalRoom room = Rooms.GetRoom(roomsession);
			if (room != null)
			{
				ServerStatus.ToRoomServer(new RM_PlayerEnterRoom(currentAccount, pw, room.ID, room.RoomKindID, 0, 0, last), room.RoomServerID);
			}
			else
			{
				Client.SendAsync(new GameRoom_EnterRoomError(1, 0, last));
			}
		}

		public static void Handle_EnterRoomForGuild(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			// R187237 raw 295 and R188607 raw 1253 carry the same verified layout:
			// three Int32s, a length-prefixed string, an eight-byte PartyID trailer, then sequence.
			const int fixedHeaderAndTrailerBytes = 12 + 2 + 8 + 1;
			if (reader.Remaining < fixedHeaderAndTrailerBytes)
			{
				Log.Warning("Malformed ENTER_ROOM_GUILDMATCH userNum={0} bytesRemaining={1}",
					currentAccount.UserNum, reader.Remaining);
				Client.SendAsync(new GameRoom_EnterRoomError(1, 155, last));
				return;
			}
			int fixedLength = BitConverter.ToInt16(reader.Buffer, reader.Offset + 12);
			if (fixedLength < 0 || fixedLength > reader.Remaining - fixedHeaderAndTrailerBytes)
			{
				Log.Warning("Malformed ENTER_ROOM_GUILDMATCH password length userNum={0} length={1} bytesRemaining={2}",
					currentAccount.UserNum, fixedLength, reader.Remaining);
				Client.SendAsync(new GameRoom_EnterRoomError(1, 155, last));
				return;
			}

			// Task87: field 1 is MyPartyInfo model +0x1C (body +0x88), which the
			// current serializer sets to 1. It is a Client party-info state value,
			// not GuildMatchRoomID. RoomServer historically discards this RM field.
			int partyInfoState = reader.ReadLEInt32();
			// Task92/93: field 2 is read from an uninitialized Client stack slot on
			// this path. Keep it for diagnostics only; never use it as a room key.
			int legacyRoomSessionCandidate = reader.ReadLEInt32();
			// Task95: field 3 is a Client state discriminator (79/80/143/144), not
			// the destination room's authoritative RoomKindID.
			int clientRoomKindHint = reader.ReadLEInt32();
			reader.ReadLEInt16();
			string pw = reader.ReadBig5StringSafe(fixedLength);
			if (reader.Remaining < 9)
			{
				Log.Warning("Malformed ENTER_ROOM_GUILDMATCH PartyID trailer userNum={0} bytesRemaining={1}",
					currentAccount.UserNum, reader.Remaining);
				Client.SendAsync(new GameRoom_EnterRoomError(1, 155, last));
				return;
			}
			ulong partyId = unchecked((ulong)reader.ReadLEInt64());
			uint partyIdLow = (uint)partyId;
			uint partyIdHigh = (uint)(partyId >> 32);
			int sourceGuildMatchRoomId = unchecked((int)partyIdLow);

			// UserLeaveRoomOK clears CurrentGuildMatchRoomId and RoomServerID. The
			// Agent therefore preserves the last RoomKind79 identity before clearing
			// current-room state. Bind PartyID to that account-scoped server identity;
			// never guess across RoomServers when the source room mirror disappears.
			bool accountSourceIdentityMatches = partyIdHigh == 1 && partyIdLow != 0 &&
				currentAccount.GuildNum > 0 &&
				currentAccount.LastGuildMatchRoomId == sourceGuildMatchRoomId &&
				currentAccount.LastGuildMatchRoomServerID > 0;
			List<NormalRoom> sourceCandidates = accountSourceIdentityMatches
				? Rooms.RoomList.Values.Where(candidate =>
					candidate.RoomKindID == 79 &&
					candidate.GuildMatchRoomID == sourceGuildMatchRoomId &&
					candidate.GuildNum == currentAccount.GuildNum &&
					candidate.RoomServerID == currentAccount.LastGuildMatchRoomServerID).ToList()
				: new List<NormalRoom>();
			NormalRoom sourceRoom = sourceCandidates.Count == 1 ? sourceCandidates[0] : null;
			List<NormalRoom> targetCandidates = accountSourceIdentityMatches
				? Rooms.RoomList.Values.Where(candidate =>
					candidate.RoomKindID == 81 &&
					candidate.RivalGuildMatchRoomID == sourceGuildMatchRoomId &&
					candidate.RivalGuildNum == currentAccount.GuildNum &&
					candidate.GuildNum > 0 &&
					candidate.GuildNum != currentAccount.GuildNum &&
					candidate.RoomServerID == currentAccount.LastGuildMatchRoomServerID).ToList()
				: new List<NormalRoom>();
			NormalRoom targetRoom = targetCandidates.Count == 1 ? targetCandidates[0] : null;

			// Retain the old field-2 lookup as a diagnostic comparison only.
			NormalRoom legacyRoom = Rooms.GetRoom(legacyRoomSessionCandidate);
			bool legacySessionMatchesTarget = targetRoom != null &&
				ReferenceEquals(legacyRoom, targetRoom);
			bool sourceRoomIsAccountCurrentRoom = sourceRoom != null &&
				sourceRoom.ID == currentAccount.CurrentRoomId;
			bool targetPasswordPlaceholderNormalized = targetRoom != null &&
				targetRoom.RoomKindID == 81 &&
				string.IsNullOrEmpty(targetRoom.Password) &&
				string.Equals(pw, "4321", StringComparison.Ordinal);
			string forwardedPassword = targetPasswordPlaceholderNormalized ? string.Empty : pw;
			bool targetPasswordWouldReject = targetRoom != null &&
				currentAccount.Attribute == 0 && targetRoom.Password != forwardedPassword;

			ushort enterGuildMatchWire = string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase) ? (ushort)1253 : (ushort)295;
			GuildMatchProtocolTrace.Event(Client.ConnectionId, "ENTER_ROOM_GUILDMATCH_RESOLUTION_DIAGNOSTIC", enterGuildMatchWire,
				reader.Size - 3,
				"partyInfoState=" + partyInfoState +
				";field2RoomSessionCandidate=" + legacyRoomSessionCandidate +
				";field3ClientKindHint=" + clientRoomKindHint +
				";partyIdHigh=" + partyIdHigh +
				";partyIdLow=" + partyIdLow +
				";accountLastGuildMatchRoomId=" + currentAccount.LastGuildMatchRoomId +
				";accountLastGuildMatchRoomServer=" + currentAccount.LastGuildMatchRoomServerID +
				";accountSourceIdentityMatches=" + accountSourceIdentityMatches +
				";sourceCandidateCount=" + sourceCandidates.Count +
				";sourceRoomId=" + (sourceRoom != null ? sourceRoom.ID : 0) +
				";sourceRoomServer=" + (sourceRoom != null ? sourceRoom.RoomServerID : 0) +
				";sourceRoomGuild=" + (sourceRoom != null ? sourceRoom.GuildNum : 0) +
				";targetCandidateCount=" + targetCandidates.Count +
				";targetRoomId=" + (targetRoom != null ? targetRoom.ID : 0) +
				";targetRoomServer=" + (targetRoom != null ? targetRoom.RoomServerID : 0) +
				";targetRoomKind=" + (targetRoom != null ? targetRoom.RoomKindID : 0) +
				";targetRoomGuild=" + (targetRoom != null ? targetRoom.GuildNum : 0) +
				";targetRivalGuildMatchRoomId=" + (targetRoom != null ? targetRoom.RivalGuildMatchRoomID : 0) +
				";targetRivalGuild=" + (targetRoom != null ? targetRoom.RivalGuildNum : 0) +
				";legacyRoomFound=" + (legacyRoom != null) +
				";legacyRoomId=" + (legacyRoom != null ? legacyRoom.ID : 0) +
				";legacyRoomKind=" + (legacyRoom != null ? legacyRoom.RoomKindID : 0) +
				";legacySessionMatchesTarget=" + legacySessionMatchesTarget +
				";accountGuild=" + currentAccount.GuildNum +
				";accountCurrentRoom=" + currentAccount.CurrentRoomId +
				";sourceRoomIsAccountCurrentRoom=" + sourceRoomIsAccountCurrentRoom +
				";passwordLength=" + pw.Length +
				";forwardedPasswordLength=" + forwardedPassword.Length +
				";passwordPlaceholderNormalized=" + targetPasswordPlaceholderNormalized +
				";targetPasswordWouldReject=" + targetPasswordWouldReject);

			if (accountSourceIdentityMatches && targetRoom != null &&
				targetRoom.RoomServerID == currentAccount.LastGuildMatchRoomServerID &&
				sourceCandidates.Count <= 1)
			{
				ServerStatus.ToRoomServer(new RM_PlayerEnterRoom(currentAccount, forwardedPassword,
					targetRoom.ID, targetRoom.RoomKindID, 0, sourceGuildMatchRoomId, last),
					targetRoom.RoomServerID);
			}
			else
			{
				Log.Warning("ENTER_ROOM_GUILDMATCH raw={0} target resolution rejected userNum={1} partyId={2} sourceCandidates={3} targetCandidates={4} legacyRoom={5}",
					enterGuildMatchWire, currentAccount.UserNum, partyId, sourceCandidates.Count, targetCandidates.Count,
					legacyRoom != null ? legacyRoom.ID : 0);
				Client.SendAsync(new GameRoom_EnterRoomError(1, 155, last));
			}
		}

		public static void Handle_KickPlayer(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			int fixedLength = reader.ReadLEInt16();
			string kickedplayername = reader.ReadBig5StringSafe(fixedLength);
			NormalRoom room = Rooms.GetRoom(currentAccount.CurrentRoomId);
			if (room != null)
			{
				ServerStatus.ToRoomServer(new RM_KickPlayer(currentAccount, kickedplayername, last), room.RoomServerID);
			}
		}

		public static void Handle_RandomEnterRoom(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			int roomkindid = reader.ReadLEInt32();
			byte requestFlag0 = reader.ReadByte();
			byte requestFlag1 = reader.ReadByte();
			byte requestFlag2 = reader.ReadByte();
			int mapnum = reader.ReadLEInt32();
			int requestTail = reader.ReadLEInt32();
			bool isR188607Atelier = IsR188607AtelierRoomKind(Client, roomkindid);
			IEnumerable<NormalRoom> source = Rooms.RoomList.Values.Where((NormalRoom rm) => rm.RoomKindID == roomkindid && rm.PlayerCount < rm.SlotCount && !rm.isPlaying && !rm.HasPassword && !rm.hasAfreecaTV);
			bool hasRoomKindInfo = RoomHolder.RoomKindInfos.TryGetValue(roomkindid, out var value);
			if (hasRoomKindInfo && (value.Channel == 46 || value.Channel == 47))
			{
				int num = currentAccount.PartyType & 1;
				if (RoomHolder.RoomKindPlayerNum.TryGetValue(roomkindid, out var value2))
				{
					int teammaxcount = value2.MaxUser / 2;
					switch (num)
					{
					case 1:
						source = Rooms.RoomList.Values.Where((NormalRoom rm) => rm.RoomKindID == roomkindid && rm.RedTeamCount < teammaxcount && !rm.isPlaying && !rm.HasPassword && !rm.hasAfreecaTV);
						break;
					case 0:
						source = Rooms.RoomList.Values.Where((NormalRoom rm) => rm.RoomKindID == roomkindid && rm.BlueTeamCount < teammaxcount && !rm.isPlaying && !rm.HasPassword && !rm.hasAfreecaTV);
						break;
					}
				}
			}
			// R188607 Atelier Join_1..Join_10 sends its MapNum in raw207. Preserve
			// that exact map constraint even when old DBs have no RoomKindInfo row yet.
			// Other profiles keep the legacy behavior; team-parity filtering still
			// requires explicit Server Channel metadata above.
			if (mapnum > 0 && (hasRoomKindInfo || isR188607Atelier))
			{
				source = source.Where((NormalRoom w) => w.MapNum == mapnum);
			}
			int eligibleRoomCount = source.Count();
			if (isR188607Atelier)
			{
				int allRoomKindCount = Rooms.RoomList.Values.Count(rm => rm.RoomKindID == roomkindid);
				int exactMapRoomCount = Rooms.RoomList.Values.Count(rm => rm.RoomKindID == roomkindid && rm.MapNum == mapnum);
				bool hasPlayerCount = RoomHolder.RoomKindPlayerNum.TryGetValue(roomkindid, out var playerCountInfo);
				string roomPreview = string.Join(",", Rooms.RoomList.Values
					.Where(rm => rm.RoomKindID == roomkindid)
					.OrderBy(rm => rm.ID).Take(8)
					.Select(rm => string.Format("{0}:map={1}:players={2}/{3}:playing={4}",
						rm.ID, rm.MapNum, rm.PlayerCount, rm.SlotCount, rm.isPlaying ? 1 : 0)));
				R188607DiagnosticLog.Write("ATELIER_QUICKJOIN_REQUEST",
					string.Format("connection={0} userNum={1} roomKind={2} requestedMapNum={3} flags={4}/{5}/{6} tail={7} last={8} roomKindInfo={9} channel={10} playerCount={11} roomKindRooms={12} exactMapRooms={13} eligibleRooms={14} readerRemaining={15} roomPreview=[{16}]",
						Client.ConnectionId, currentAccount.UserNum, roomkindid, mapnum,
						requestFlag0, requestFlag1, requestFlag2, requestTail, last,
						hasRoomKindInfo ? 1 : 0, hasRoomKindInfo ? value.Channel : -1,
						hasPlayerCount ? string.Format("{0}-{1}", playerCountInfo.MinUser, playerCountInfo.MaxUser) : "missing",
						allRoomKindCount, exactMapRoomCount, eligibleRoomCount, reader.Remaining, roomPreview));
			}
			if (eligibleRoomCount == 0)
			{
				// Park (roomkind 74) always quick-joins. With no room up, auto-create
				// instead of fail ACK bodies that left Remain 17 and froze the lobby.
				bool createSubmitted = TryCreateRoomForQuickJoin(Client, roomkindid, last);
				if (isR188607Atelier)
				{
					R188607DiagnosticLog.Write("ATELIER_QUICKJOIN_NO_MATCH",
						string.Format("connection={0} userNum={1} roomKind={2} requestedMapNum={3} createSubmitted={4}",
							Client.ConnectionId, currentAccount.UserNum, roomkindid, mapnum, createSubmitted ? 1 : 0));
				}
				if (createSubmitted)
				{
					return;
				}
				Client.SendAsync(new GameRoom_RandomEnterRoomError(roomkindid, last));
				return;
			}
			NormalRoom normalRoom = source.OrderBy((NormalRoom _) => Guid.NewGuid()).FirstOrDefault();
			if (isR188607Atelier)
			{
				R188607DiagnosticLog.Write("ATELIER_QUICKJOIN_SELECTED_ROOM",
					string.Format("connection={0} userNum={1} requestedRoomKind={2} requestedMapNum={3} selectedRoom={4} selectedRoomKind={5} selectedMapNum={6} roomServer={7}",
						Client.ConnectionId, currentAccount.UserNum, roomkindid, mapnum,
						normalRoom.ID, normalRoom.RoomKindID, normalRoom.MapNum, normalRoom.RoomServerID));
			}
			ServerStatus.ToRoomServer(new RM_PlayerEnterRoom(currentAccount, string.Empty, normalRoom.ID, normalRoom.RoomKindID, 0, 0, last), normalRoom.RoomServerID);
		}

		private const int ParkRoomKindId = 74;
		// EventChannel / summer (eRoomKind_SUMMER_CHANNEL_2025_*): channel 61.
		private const int EventChannelId = 61;

		private static bool IsR188607AtelierRoomKind(ClientConnection client, int roomkindid)
		{
			if (client == null || client.Profile == null ||
				!string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase))
			{
				return false;
			}

			return (roomkindid >= 392 && roomkindid <= 400) || roomkindid == 402;
		}

		private static bool TryGetR188607AtelierMapNum(ClientConnection client, int roomkindid, out int mapNum)
		{
			mapNum = 0;
			if (!IsR188607AtelierRoomKind(client, roomkindid))
			{
				return false;
			}

			// Directly crosswalked from the R188607 2025 Atelier
			// script/eventchannel/winter2025/atelier_roominfo.txt resource.
			switch (roomkindid)
			{
				case 392: mapNum = 5314; return true;
				case 393: mapNum = 5315; return true;
				case 394: mapNum = 80301; return true;
				case 395: mapNum = 80302; return true;
				case 396: mapNum = 5316; return true;
				case 397: mapNum = 5317; return true;
				case 398: mapNum = 5314; return true;
				case 399: mapNum = 5314; return true;
			case 400: mapNum = 5314; return true;
				case 402: mapNum = 5318; return true;
				default: return false;
			}
		}

		private static bool TryCreateRoomForQuickJoin(ClientConnection Client, int roomkindid, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			if (currentAccount.InGame)
			{
				return false;
			}
			if (!RoomHolder.RoomKindInfos.TryGetValue(roomkindid, out var value))
			{
				Log.Error("Invalid RoomKind ID:{0} userNum: {1}", roomkindid, currentAccount.UserNum);
				return false;
			}
			bool isPark = roomkindid == ParkRoomKindId;
			// EventChannel (61) + competition PlayerCount kinds (summer 381+).
			bool isEvent = value.Channel == EventChannelId
				|| (roomkindid >= 310 && RoomHolder.RoomKindPlayerNum.ContainsKey(roomkindid));
			if (!isPark && !isEvent)
			{
				return false;
			}
			if (!Rooms.CheckRoomServer())
			{
				Log.Error("No room server connected!");
				return false;
			}
			int mapNum = 1;
			string roomName = isPark ? "Park" : ("Event " + roomkindid);
			if (!isPark)
			{
				mapNum = TryGetR188607AtelierMapNum(Client, roomkindid, out int atelierMapNum)
					? atelierMapNum
					: ResolveEventMapNum(roomkindid, mapNum);
			}
			RoomSettings roomsetting = new RoomSettings
			{
				Name = roomName,
				Password = string.Empty,
				IsTeamPlay = 0,
				ItemType = 0,
				IsStepOn = false,
				MapNum = mapNum,
				RoomKindID = roomkindid,
				roomkindinfo = value
			};
			if (IsR188607AtelierRoomKind(Client, roomkindid))
			{
				R188607DiagnosticLog.Write("ATELIER_QUICKJOIN_CREATE_ROOM",
					string.Format("connection={0} userNum={1} roomKind={2} createdMapNum={3} channel={4} minUser={5} maxUser={6}",
						Client.ConnectionId, currentAccount.UserNum, roomkindid, mapNum, value.Channel,
						RoomHolder.RoomKindPlayerNum.TryGetValue(roomkindid, out var playerCount)
							? playerCount.MinUser : -1,
						RoomHolder.RoomKindPlayerNum.TryGetValue(roomkindid, out playerCount)
							? playerCount.MaxUser : -1));
			}
			Log.Information(
				"Creating quick-join room kind={0} map={1} userNum={2}",
				roomkindid, mapNum, currentAccount.UserNum);
			try
			{
				ServerStatus.ToRoomServer(new RM_SendPlayerInfo(currentAccount, roomsetting, 0, 0, last), 0);
				return true;
			}
			catch (Exception ex)
			{
				Log.Error(ex, "Creating quick-join room failed kind={0} userNum={1}", roomkindid, currentAccount.UserNum);
				return false;
			}
		}

		private static int ResolveEventMapNum(int roomkindid, int fallback)
		{
			try
			{
				using MySql.Data.MySqlClient.MySqlConnection conn = new MySql.Data.MySqlClient.MySqlConnection(Conf.Connstr);
				conn.Open();
				using MySql.Data.MySqlClient.MySqlCommand cmd = new MySql.Data.MySqlClient.MySqlCommand(
					"SELECT fdMapNum FROM EssenMapNumByRoomKind WHERE fdRoomKindID=@k ORDER BY fdMapNum LIMIT 1",
					conn);
				cmd.Parameters.AddWithValue("@k", roomkindid);
				object o = cmd.ExecuteScalar();
				if (o != null && o != DBNull.Value)
				{
					return Convert.ToInt32(o);
				}
			}
			catch (Exception ex)
			{
				Log.Warning("ResolveEventMapNum kind={0}: {1}", roomkindid, ex.Message);
			}
			// Official summer channel 1 = map 5308.
			if (roomkindid == 381)
			{
				return 5308;
			}
			return fallback;
		}

		public static void Handle_PlayTogether(ClientConnection Client, PacketReader packet, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			packet.ReadLEInt32();
			int roomsession = packet.ReadLEInt32();
			int num = packet.ReadLEInt32();
			int num2 = packet.ReadLEInt16();
			string pw = string.Empty;
			if (num2 > 0)
			{
				pw = packet.ReadBig5StringSafe(num2);
			}
			if (!Rooms.ExistRoom(roomsession))
			{
				Client.SendAsync(new GameRoom_EnterRoomError(1, num, last));
				return;
			}
			if (RoomHolder.RoomKindInfos.TryGetValue(num, out var value) && (value.Channel == 46 || value.Channel == 47))
			{
				Client.SendAsync(new GameRoom_EnterRoomError(1, num, last));
				return;
			}
			NormalRoom room = Rooms.GetRoom(roomsession);
			if (RoomHolder.RoomKindInfos.TryGetValue(room.RoomKindID, out var value2) && (value2.Channel == 46 || value2.Channel == 47))
			{
				Client.SendAsync(new GameRoom_EnterRoomError(1, num, last));
			}
			else
			{
				ServerStatus.ToRoomServer(new RM_PlayerEnterRoom(currentAccount, pw, room.ID, room.RoomKindID, 0, 0, last), room.RoomServerID);
			}
		}

		public static void Handle_FF3E02(ClientConnection Client, PacketReader reader, byte last)
		{
			_ = Client.CurrentAccount;
			int unk = reader.ReadLEInt32();
			int unk2 = reader.ReadLEInt32();
			reader.ReadLEInt32();
			int unk3 = reader.ReadLEInt32();
			int unk4 = reader.ReadLEInt32();
			Client.SendAsync(new GameRoom_FF3F02(unk, unk2, unk3, unk4, last));
		}

		public static void Handle_GetRoomKindAttr(ClientConnection Client, PacketReader reader, byte last)
		{
			int num = reader.ReadLEInt32();
			if (RoomHolder.RoomKindAttr.TryGetValue(num, out var value))
			{
				Client.SendAsync(new GetRoomKindAttr_ACK(flag: true, num, value, last));
			}
			else
			{
				Client.SendAsync(new GetRoomKindAttr_ACK(flag: false, num, null, last));
			}
		}

		public static void Handle_GetVertification(ClientConnection Client, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			currentAccount.VertificationCode = (byte)new Random(Guid.NewGuid().GetHashCode()).Next(0, 100);
			currentAccount.NeedVertificated = true;
			Client.SendAsync(new GameRoom_GetVertificationInfo(currentAccount, last));
		}

		public static void Handle_PassVertification(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			byte code = reader.ReadByte();
			ServerStatus.ToRoomServer(new RM_PassVertification(currentAccount, code, last), currentAccount.RoomServerID);
		}

		public static void Handle_JoinGuildMatch(ClientConnection Client, int guildMatchRoomID, byte last)
		{
			if (guildMatchRoomID <= 0) return;
			Client.SendAsync(new GameRoom_JoinGuildMatch(guildMatchRoomID, last));
		}
	}
}

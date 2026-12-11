using System;
using System.Collections.Generic;
using System.Linq;
using System.Data;
using System.Threading;
using LocalCommons.Network;
using LocalCommons.Utilities;
using MySql.Data.MySqlClient;
using RoomServer.Holders;
using RoomServer.Packet.Send;
using RoomServer.Packet.RoomServer;
using RoomServer.Structuring;
using RoomServer.Structuring.Guild;
using Serilog;

namespace RoomServer.Packet
{
	public static class GuildMatchHandle
	{
		// Private AgentServer-to-RoomServer control opcode 0x7FF8. This is not
		// part of the Client wire namespace; it carries only session, room ID, and
		// the Client sequence byte for the outer wire-920 request.
		public static void Handle_AgentMyPartyInfoRequest(int roomId, byte[] payload)
		{
			if (payload == null || payload.Length != 5)
			{
				Log.Warning("GuildMatch Agent MY_PARTYINFO_REQ bridge rejected malformed payload length={0}",
					payload != null ? payload.Length : -1);
				return;
			}
			PacketReader reader = new PacketReader(payload, 0);
			int session = reader.ReadLEInt32();
			byte last = reader.ReadByte();
			if (!AgentServer.CurrentAccounts.TryGetValue(session, out var user) ||
				user == null || user.CurrentRoomId != roomId)
			{
				Log.Warning("GuildMatch Agent MY_PARTYINFO_REQ bridge rejected stale session={0} room={1}", session, roomId);
				return;
			}
			NormalRoom room = Rooms.GetRoom(roomId);
			GuildMatchPartyInfoSnapshot partyInfo = ResolveMyPartyInfo(user, room);
			if (partyInfo == null)
			{
				Log.Warning("GuildMatch outer MY_PARTYINFO_REQ returned not-found user={0} guild={1} room={2}",
					user.UserNum, user.GuildNum, roomId);
			}
			user.SendAsync(new GameRoom_UpdateGuildMatchRoomInfo(partyInfo, last));
		}

		public static void Handle_MyPartyInfoRequest(Account user, PacketReader reader, byte last)
		{
			GuildMatchPartyInfoSnapshot partyInfo = null;
			if (reader == null || reader.Remaining <= 1)
			{
				NormalRoom room = user != null ? Rooms.GetRoom(user.CurrentRoomId) : null;
				partyInfo = ResolveMyPartyInfo(user, room);
			}
			else
			{
				Log.Warning("GuildMatch MY_PARTYINFO_REQ rejected unexpected body user={0} room={1} remainingWithSequence={2}",
					user != null ? user.UserNum : 0, user != null ? user.CurrentRoomId : 0, reader.Remaining);
			}
			if (partyInfo == null)
			{
				Log.Warning("GuildMatch MY_PARTYINFO_REQ returned not-found user={0} guild={1} room={2}",
					user != null ? user.UserNum : 0, user != null ? user.GuildNum : 0,
					user != null ? user.CurrentRoomId : 0);
			}
			else
			{
				Log.Information("GuildMatch MY_PARTYINFO_REQ served user={0} guild={1} room={2} partyRoom={3}",
					user.UserNum, user.GuildNum, user.CurrentRoomId, partyInfo.RoomID);
			}
			user?.SendAsync(new GameRoom_GuildMatchRoomInfo(partyInfo, last));
		}

		public static void Handle_OtherPartyInfoRequest(Account user, PacketReader reader, byte last)
		{
			GuildMatchPartyInfoSnapshot partyInfo = null;
			if (reader == null || reader.Remaining <= 1)
			{
				NormalRoom room = user != null ? Rooms.GetRoom(user.CurrentRoomId) : null;
				partyInfo = ResolveOtherPartyInfo(user, room);
			}
			else
			{
				Log.Warning("GuildMatch OTHER_PARTYINFO_REQ rejected unexpected body user={0} room={1} remainingWithSequence={2}",
					user != null ? user.UserNum : 0, user != null ? user.CurrentRoomId : 0, reader.Remaining);
			}
			if (partyInfo == null)
			{
				Log.Warning("GuildMatch OTHER_PARTYINFO_REQ returned not-found user={0} guild={1} room={2}",
					user != null ? user.UserNum : 0, user != null ? user.GuildNum : 0,
					user != null ? user.CurrentRoomId : 0);
			}
			else
			{
				Log.Information("GuildMatch OTHER_PARTYINFO_REQ served user={0} guild={1} room={2} partyRoom={3}",
					user.UserNum, user.GuildNum, user.CurrentRoomId, partyInfo.RoomID);
			}
			user?.SendAsync(new GameRoom_GuildMatchOtherPartyInfoAck(partyInfo, last));
		}

		public static void RefreshRivalPartyInfoSnapshot(NormalRoom sourceRoom)
		{
			if (sourceRoom == null || sourceRoom.RoomKindID != 79 || sourceRoom.GuildInfo == null ||
				sourceRoom.GuildMatchRoomID <= 0 || sourceRoom.GuildInfo.guildNum <= 0)
			{
				return;
			}
			GuildMatchPartyInfoSnapshot snapshot = GuildMatchPartyInfoSnapshot.FromRoom(sourceRoom);
			if (snapshot == null)
			{
				return;
			}
			foreach (NormalRoom pairedRoom in Rooms.RoomList.Values.Where((NormalRoom candidate) =>
				candidate != null && candidate.RoomKindID == 81 &&
				candidate.RivalGuildMatchRoomID == sourceRoom.GuildMatchRoomID &&
				candidate.RivalGuildNum == sourceRoom.GuildInfo.guildNum))
			{
				pairedRoom.RivalGuildPartyInfo = snapshot;
			}
		}

		private static bool IsGuildMatchPartyInfoMember(Account user, NormalRoom room)
		{
			if (user == null || room == null || (room.RoomKindID != 79 && room.RoomKindID != 81) ||
				room.GuildMatchRoomID <= 0 || room.GuildInfo == null || room.GuildInfo.guildNum <= 0 ||
				user.GuildNum <= 0 || user.GuildInfo == null || user.GuildInfo.guildNum != user.GuildNum ||
				!room.PlayerList().Any((Account player) => player.UserNum == user.UserNum))
			{
				return false;
			}
			if (room.RoomKindID == 79)
			{
				return user.GuildNum == room.GuildInfo.guildNum;
			}
			return room.RivalGuildMatchRoomID > 0 && room.RivalGuildNum > 0 &&
				room.GuildInfo.guildNum != room.RivalGuildNum &&
				(user.GuildNum == room.GuildInfo.guildNum || user.GuildNum == room.RivalGuildNum);
		}

		private static GuildMatchPartyInfoSnapshot ResolveMyPartyInfo(Account user, NormalRoom room)
		{
			if (!IsGuildMatchPartyInfoMember(user, room))
			{
				return null;
			}
			if (room.RoomKindID == 79 || user.GuildNum == room.GuildInfo.guildNum)
			{
				return GuildMatchPartyInfoSnapshot.FromRoom(room);
			}
			return ResolveRivalPartyInfo(room);
		}

		private static GuildMatchPartyInfoSnapshot ResolveOtherPartyInfo(Account user, NormalRoom room)
		{
			if (!IsGuildMatchPartyInfoMember(user, room))
			{
				return null;
			}
			if (room.RoomKindID == 79)
			{
				NormalRoom pairedRoom = FindPairedRoom(room);
				return pairedRoom != null ? GuildMatchPartyInfoSnapshot.FromRoom(pairedRoom) : null;
			}
			if (user.GuildNum == room.GuildInfo.guildNum)
			{
				return ResolveRivalPartyInfo(room);
			}
			return GuildMatchPartyInfoSnapshot.FromRoom(room);
		}

		private static GuildMatchPartyInfoSnapshot ResolveRivalPartyInfo(NormalRoom pairedRoom)
		{
			if (pairedRoom == null || pairedRoom.RoomKindID != 81 ||
				pairedRoom.RivalGuildMatchRoomID <= 0 || pairedRoom.RivalGuildNum <= 0)
			{
				return null;
			}
			NormalRoom sourceRoom = Rooms.GetRoomForGuild(pairedRoom.RivalGuildMatchRoomID);
			if (sourceRoom != null && sourceRoom.RoomKindID == 79 &&
				sourceRoom.GuildInfo != null && sourceRoom.GuildInfo.guildNum == pairedRoom.RivalGuildNum)
			{
				GuildMatchPartyInfoSnapshot live = GuildMatchPartyInfoSnapshot.FromRoom(sourceRoom);
				if (live != null)
				{
					return live;
				}
			}
			return pairedRoom.RivalGuildPartyInfo;
		}

		private static NormalRoom FindPairedRoom(NormalRoom sourceRoom)
		{
			if (sourceRoom == null || sourceRoom.RoomKindID != 79 ||
				sourceRoom.GuildInfo == null || sourceRoom.GuildMatchRoomID <= 0)
			{
				return null;
			}
			List<NormalRoom> matches = Rooms.RoomList.Values.Where((NormalRoom candidate) =>
				candidate != null && candidate.RoomKindID == 81 &&
				candidate.RivalGuildMatchRoomID == sourceRoom.GuildMatchRoomID &&
				candidate.RivalGuildNum == sourceRoom.GuildInfo.guildNum &&
				candidate.GuildInfo != null && candidate.GuildInfo.guildNum > 0 &&
				candidate.GuildInfo.guildNum != sourceRoom.GuildInfo.guildNum).ToList();
			return matches.Count == 1 ? matches[0] : null;
		}

		// Multiple AgentServer actors may submit match actions to the same RoomServer.
		// Serialize pair acceptance so one rival room cannot be accepted by two guilds.
		private static readonly object GuildMatchPairingLock = new object();

		public static void Handle_LookingForGuildMatch(PacketReader reader, byte last)
		{
			int key = reader.ReadLEInt32();
			reader.ReadLEInt32();
			if (AgentServer.CurrentAccounts.TryGetValue(key, out var value))
			{
				NormalRoom room = Rooms.GetRoom(value.CurrentRoomId);
				short mode = reader.ReadLEInt16();
				if (!IsWaitingRoomMember(value, room))
				{
					Log.Warning("GuildMatch search-start ignored outside caller's GuildMatch lobby: user={0} room={1} roomKind={2}",
						value.UserNum, value.CurrentRoomId, room == null ? -1 : room.RoomKindID);
					return;
				}
				room.BroadcastToAll(new LookingForGuildMatch(mode, last));
			}
		}

		public static void Handle_PickGuildForMatch(PacketReader reader, byte last)
		{
			int key = reader.ReadLEInt32();
			reader.ReadLEInt32();
			if (AgentServer.CurrentAccounts.TryGetValue(key, out var value))
			{
				NormalRoom room = Rooms.GetRoom(value.CurrentRoomId);
				reader.ReadLEInt16();
				if (!IsWaitingRoomMember(value, room) || !room.IsSearchGuildMatch)
				{
					Log.Warning("GuildMatch search-pick ignored outside an active caller search: user={0} room={1} roomKind={2} searching={3}",
						value.UserNum, value.CurrentRoomId, room == null ? -1 : room.RoomKindID,
						room != null && room.IsSearchGuildMatch);
					return;
				}
				Interlocked.Increment(ref room.RandomSearchTime);
				value.SendAsync(new CannotFindGuildForMatch(last));
				if (room.RandomSearchTime >= 7)
				{
					room.IsSearchGuildMatch = false;
					room.RandomSearchTime = 0;
					room.BroadcastToAll(new GameRoom_CancelGuildMatching(last));
				}
			}
		}

		public static void Handle_CancelLookingForGuildMatch(PacketReader reader, byte last)
		{
			int key = reader.ReadLEInt32();
			reader.ReadLEInt32();
			if (AgentServer.CurrentAccounts.TryGetValue(key, out var value))
			{
				NormalRoom room = Rooms.GetRoom(value.CurrentRoomId);
				if (!IsWaitingRoomMember(value, room))
				{
					Log.Warning("GuildMatch search-cancel ignored outside caller's GuildMatch lobby: user={0} room={1} roomKind={2}",
						value.UserNum, value.CurrentRoomId, room == null ? -1 : room.RoomKindID);
					return;
				}
				room.IsSearchGuildMatch = false;
				room.RandomSearchTime = 0;
				room.BroadcastToAll(new GameRoom_CancelGuildMatching(last));
				room.BroadcastToAll(new CancelLookingForGuildMatch(last));
			}
		}

		public static void Handle_ChooseGuildForMatch(PacketReader reader, byte last)
		{
			lock (GuildMatchPairingLock)
			{
				int key = reader.ReadLEInt32();
				reader.ReadLEInt32();
				if (!AgentServer.CurrentAccounts.TryGetValue(key, out var value))
				{
					return;
				}
				NormalRoom room = Rooms.GetRoom(value.CurrentRoomId);
				short num = reader.ReadLEInt16();
				NormalRoom roomForGuild = Rooms.GetRoomForGuild(reader.ReadLEInt32());
				if (!IsWaitingRoomMember(value, room) || roomForGuild == null || roomForGuild.RoomKindID != 79)
				{
					Log.Warning("GuildMatch choose rejected: caller or rival is not in a valid waiting lobby callerRoom={0} rivalRoom={1} callerKind={2} rivalKind={3}",
						room == null ? 0 : room.ID,
						roomForGuild == null ? 0 : roomForGuild.ID,
						room == null ? -1 : room.RoomKindID,
						roomForGuild == null ? -1 : roomForGuild.RoomKindID);
					return;
				}

				// All GuildMatch serializers below dereference GuildInfo and the room master.
				// Validate both sides (and the caller's GuildMatchRoomID lookup) before any
				// state mutation so stale room/member state cannot crash the RoomServer or
				// leave only one side marked as matching.
				NormalRoom callerGuildRoom = Rooms.GetRoomForGuild(value.CurrentGuildMatchRoomId);
				if (!ReferenceEquals(callerGuildRoom, room) ||
					ReferenceEquals(room, roomForGuild) ||
					!CanSerializeGuildMatchRoom(room) ||
					!CanSerializeGuildMatchRoom(roomForGuild) ||
					room.GuildInfo.guildNum == roomForGuild.GuildInfo.guildNum)
				{
					Log.Warning(
						"GuildMatch choose rejected: stale, incomplete, or self-match room state callerRoom={0} rivalRoom={1} guildMatchRoom={2}",
						room.ID,
						roomForGuild.ID,
						value.CurrentGuildMatchRoomId);
					return;
				}

				if (num == 1)
				{
					if (!CanHostPairedGuildMatch(roomForGuild))
					{
						Log.Warning("GuildMatch pair rejected: target waiting room is incompatible or lacks capacity for both full parties room={0} maxPlayers={1} freeSlots={2} partySize={3}",
							roomForGuild.ID, roomForGuild.MaxPlayersCount,
							roomForGuild.SlotCount - roomForGuild.Players.Count,
							ServerSettingHolder.ServerSettings.GuildMatchPartyMemberCount);
						return;
					}
					GuildMatchPartyInfoSnapshot callerPartyInfo = GuildMatchPartyInfoSnapshot.FromRoom(room);
					if (callerPartyInfo == null)
					{
						Log.Warning("GuildMatch pair rejected: caller party snapshot could not be created callerRoom={0} targetRoom={1}", room.ID, roomForGuild.ID);
						return;
					}
					foreach (Account item in room.PlayerList().Where((Account player) => player.Attribute != 3))
					{
						item.IsGuildMatching = true;
					}
					foreach (Account item2 in roomForGuild.PlayerList().Where((Account player) => player.Attribute != 3))
					{
						item2.IsGuildMatching = true;
					}
					// Publish the paired kind only after its reciprocal identity is ready.
					// EnterRoomCheck uses RoomKindID as the admission-state discriminator.
					roomForGuild.RivalGuildMatchRoomID = room.GuildMatchRoomID;
					roomForGuild.RivalGuildNum = room.GuildInfo.guildNum;
					roomForGuild.RivalGuildPartyInfo = callerPartyInfo;
					roomForGuild.IsSearchGuildMatch = false;
					roomForGuild.RandomSearchTime = 0;
					room.IsSearchGuildMatch = false;
					room.RandomSearchTime = 0;
					roomForGuild.RoomKindID = 81;
					// The target has changed from a waiting room (79) to a paired room (81).
					// Refresh AgentServer's mirror before the Client can issue Raw295.
					roomForGuild.BroadcastToAgent(new RM_To_AG_CreateRoom_AddList_ACK(roomForGuild));
					roomForGuild.BroadcastToAll(new GameRoom_CancelGuildMatching(last));
					room.BroadcastToAll(new GameRoom_GuildMatchRoomInfo(room, last));
					room.BroadcastToAll(new GetRivalGuildInfo(roomForGuild, num, master: true, last));
					roomForGuild.BroadcastToAll(new GetRivalGuildInfo(room, num, master: false, last));
					roomForGuild.BroadcastToAll(new GameRoom_UpdateGuildMatchRoomInfo(roomForGuild, last));
				}
				else
				{
					room.BroadcastToAll(new InvitingForGuildMatch(roomForGuild, num, master: true, last));
					roomForGuild.BroadcastToAll(new InvitingForGuildMatch(room, num, master: false, last));
				}
			}
		}

		private static bool CanHostPairedGuildMatch(NormalRoom room)
		{
			if (room == null)
			{
				return false;
			}
			if (!RoomHolder.RoomKindInfos.TryGetValue(81, out var pairedRoomKindInfo))
			{
				Log.Warning("GuildMatch pair rejected: RoomKind81 configuration is missing");
				return false;
			}
			if (pairedRoomKindInfo.GameMode != room.GameMode ||
				pairedRoomKindInfo.Channel != room.Channel ||
				pairedRoomKindInfo.PlayMode != room.PlayMode)
			{
				Log.Warning("GuildMatch pair rejected: RoomKind79/81 configuration mismatch room={0} gameMode={1}/{2} channel={3}/{4} playMode={5}/{6}",
					room.ID, room.GameMode, pairedRoomKindInfo.GameMode,
					room.Channel, pairedRoomKindInfo.Channel, room.PlayMode, pairedRoomKindInfo.PlayMode);
				return false;
			}
			int partySize = ServerSettingHolder.ServerSettings.GuildMatchPartyMemberCount;
			return partySize > 0 &&
				room.MaxPlayersCount >= partySize * 2 &&
				room.SlotCount - room.Players.Count >= partySize;
		}

		private static bool IsWaitingRoomMember(Account user, NormalRoom room)
		{
			return user != null && room != null && room.RoomKindID == 79 &&
				room.GuildInfo != null && room.GuildInfo.guildNum > 0 &&
				user.GuildNum > 0 && user.GuildInfo != null &&
				user.GuildInfo.guildNum == user.GuildNum &&
				user.GuildNum == room.GuildInfo.guildNum &&
				room.PlayerList().Any((Account player) => player.UserNum == user.UserNum);
		}

		private static bool CanSerializeGuildMatchRoom(NormalRoom room)
		{
			if (room == null || room.GuildInfo == null || string.IsNullOrEmpty(room.Name) ||
				string.IsNullOrEmpty(room.GuildInfo.guildName))
			{
				return false;
			}

			Account master = room.PlayerList().Find((Account player) => player.RoomPos == room.RoomMasterIndex);
			return master != null && !string.IsNullOrEmpty(master.NickName);
		}

		private static void guildMatchGetLatestMatch(int GuildNum, short matchType, out List<GuildLastMatchInfo> GuildLastMatchList)
		{
			GuildLastMatchList = new List<GuildLastMatchInfo>();
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_guildMatchGetLatestMatch";
				mySqlCommand.Parameters.Add("guildNum", MySqlDbType.Int32).Value = GuildNum;
				mySqlCommand.Parameters.Add("matchType", MySqlDbType.Int16).Value = matchType;
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader();
				while (mySqlDataReader.Read())
				{
					GuildLastMatchInfo item = new GuildLastMatchInfo
					{
						opponentName = mySqlDataReader.GetString("opponentName"),
						result = mySqlDataReader.GetBoolean("result"),
						datetime = Utility.ConvertToTimestamp(mySqlDataReader.GetDateTime("datetime"))
					};
					GuildLastMatchList.Add(item);
				}
			}
			catch (Exception ex)
			{
				Log.Error("usp_guildMatchGetLatestMatch Error:{0}", ex.Message);
			}
		}

		private static void guildMatchGetRankRange(int startRank, int endRank, short rankKind, out List<GuildMatchRank> GuildMatchRankList)
		{
			GuildMatchRankList = new List<GuildMatchRank>();
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_guildMatchGetRankRange";
				mySqlCommand.Parameters.Add("startRank", MySqlDbType.Int32).Value = startRank;
				mySqlCommand.Parameters.Add("endRank", MySqlDbType.Int32).Value = endRank;
				mySqlCommand.Parameters.Add("rankKind", MySqlDbType.Int16).Value = rankKind;
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader();
				while (mySqlDataReader.Read())
				{
					GuildMatchRank item = new GuildMatchRank
					{
						rank = mySqlDataReader.GetInt32("RANK"),
						guildNum = mySqlDataReader.GetInt32("guildNum"),
						guildName = mySqlDataReader.GetString("guildName"),
						win = mySqlDataReader.GetInt32("win"),
						lose = mySqlDataReader.GetInt32("lose"),
						level = mySqlDataReader.GetInt32("level")
					};
					GuildMatchRankList.Add(item);
				}
			}
			catch (Exception ex)
			{
				Log.Error("usp_guildMatchGetRankRange Error:{0}", ex.Message);
			}
		}

		private static void guildMatchGetRankMyGuild(int GuildNum, short rankKind, out GuildMatchRank GuildMatchMyRank)
		{
			GuildMatchMyRank = new GuildMatchRank();
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_guildMatchGetRankMyGuild";
				mySqlCommand.Parameters.Add("guildNum", MySqlDbType.Int32).Value = GuildNum;
				mySqlCommand.Parameters.Add("rankKind", MySqlDbType.Int16).Value = rankKind;
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader(CommandBehavior.SingleRow);
				if (mySqlDataReader.HasRows)
				{
					mySqlDataReader.Read();
					GuildMatchMyRank.rank = mySqlDataReader.GetInt32("RANK");
					GuildMatchMyRank.guildNum = mySqlDataReader.GetInt32("guildNum");
					GuildMatchMyRank.guildName = mySqlDataReader.GetString("guildName");
					GuildMatchMyRank.win = mySqlDataReader.GetInt32("win");
					GuildMatchMyRank.lose = mySqlDataReader.GetInt32("lose");
					GuildMatchMyRank.level = mySqlDataReader.GetInt32("level");
				}
			}
			catch (Exception ex)
			{
				Log.Error("usp_guildMatchGetRankMyGuild Error:{0}", ex.Message);
			}
		}
	}
}

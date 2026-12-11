using System;
using System.Collections.Generic;
using System.Data;
using AgentServer.Network.Connections;
using AgentServer.Packet.RoomServer;
using AgentServer.Packet.Send;
using AgentServer.Structuring;
using AgentServer.Structuring.Guild;
using LocalCommons.Network;
using LocalCommons.Utilities;
using MySql.Data.MySqlClient;
using Serilog;

namespace AgentServer.Packet
{
	public static class GuildMatchHandle
	{
		public static void Handle_GuildMatch_GetRankRange(ClientConnection Client, PacketReader reader, byte last)
		{
			if (reader == null || reader.Remaining != 10)
			{
				Log.Warning("GuildMatch rank-range request rejected: expected 9 body bytes plus sequence, remaining={0}",
					reader != null ? reader.Remaining : -1);
				return;
			}

			byte rankKind = reader.ReadByte();
			int startRank = reader.ReadLEInt32();
			int count = reader.ReadLEInt32();
			if (!IsSupportedGuildMatchRankKind(rankKind) || startRank < 1 || count < 1 || count > 10 ||
				startRank > int.MaxValue - count + 1)
			{
				Log.Warning("GuildMatch rank-range request rejected: kind={0} start={1} count={2}",
					rankKind, startRank, count);
				return;
			}

			int endRank = startRank + count - 1;
			if (!guildMatchGetRankRange(startRank, endRank, rankKind, out var GuildMatchRankList))
			{
				return;
			}
			Client.SendAsync(new GuildMatch_GetRankRange(rankKind, GuildMatchRankList, last));
		}

		public static void Handle_GuildMatch_GetRankMyGuild(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client != null ? Client.CurrentAccount : null;
			if (reader == null || reader.Remaining != 3 || currentAccount == null ||
				currentAccount.GuildNum <= 0)
			{
				Log.Warning("GuildMatch my-guild rank request rejected: invalid body or no guild user={0}",
					currentAccount != null ? currentAccount.UserNum : 0);
				return;
			}

			byte rankKind = reader.ReadByte();
			if (!IsSupportedGuildMatchRankKind(rankKind))
			{
				Log.Warning("GuildMatch my-guild rank request rejected: unsupported rankKind={0}", rankKind);
				return;
			}
			if (!guildMatchGetRankMyGuild(currentAccount.GuildNum, rankKind, out var GuildMatchMyRank))
			{
				return;
			}
			Client.SendAsync(new GuildMatch_GetRankMyGuild(rankKind, GuildMatchMyRank, last));
		}

		public static void Handle_GuildMatch_GetLatestMatch(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client != null ? Client.CurrentAccount : null;
			if (reader == null || reader.Remaining != 2 || currentAccount == null ||
				currentAccount.GuildNum <= 0)
			{
				Log.Warning("GuildMatch latest-match request rejected: invalid body or no guild user={0}",
					currentAccount != null ? currentAccount.UserNum : 0);
				return;
			}

			short matchType = reader.ReadLEInt16();
			if (matchType != 0 && matchType != 1 && matchType != 3)
			{
				Log.Warning("GuildMatch latest-match request rejected: unsupported matchType={0}", matchType);
				return;
			}
			if (!guildMatchGetLatestMatch(currentAccount.GuildNum, matchType, out var GuildLastMatchList))
			{
				return;
			}
			Client.SendAsyncRaw(new GuildMatch_GetLatestMatchAck(matchType, GuildLastMatchList, last));
		}

		// R187237 Occupation Rank uses the raw outer protocol value 6, not the
		// direct RANK_MY_GUILD / RANK_BY_NUM request opcodes. Client UI uses
		// rankKind 10 for the occupation ranking view.
		public static void Handle_OccupationRankMyGuild(ClientConnection client, byte last)
		{
			Account account = client != null ? client.CurrentAccount : null;
			if (account == null || account.GuildNum <= 0)
			{
				Log.Warning("R187237 Occupation Rank my-guild request rejected: no guild user={0}",
					account != null ? account.UserNum : 0);
				return;
			}

			const byte rankKind = 10;
			if (!guildMatchGetRankMyGuild(account.GuildNum, rankKind, out var rank))
			{
				return;
			}
			client.SendAsync(new GuildMatch_GetRankMyGuild(rankKind, rank, last));
		}

		public static void Handle_OccupationRankRange(ClientConnection client, int startRank, int count, byte last)
		{
			Account account = client != null ? client.CurrentAccount : null;
			if (account == null || account.GuildNum <= 0 || startRank < 1 || count < 1 || count > 10 ||
				startRank > int.MaxValue - count + 1)
			{
				Log.Warning("R187237 Occupation Rank range request rejected user={0} guild={1} start={2} count={3}",
					account != null ? account.UserNum : 0, account != null ? account.GuildNum : 0, startRank, count);
				return;
			}

			const byte rankKind = 10;
			int endRank = startRank + count - 1;
			if (!guildMatchGetRankRange(startRank, endRank, rankKind, out var rankList))
			{
				return;
			}
			client.SendAsync(new GuildMatch_GetRankRange(rankKind, rankList, last));
		}

		public static void Handle_LookingForGuildMatch(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			short mode = reader.ReadLEInt16();
			ServerStatus.ToRoomServer(new RM_LookingForGuildMatch(currentAccount, mode, last), currentAccount.RoomServerID);
		}

		public static void Handle_PickGuildForMatch(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			short mode = reader.ReadLEInt16();
			ServerStatus.ToRoomServer(new RM_PickGuildForMatch(currentAccount, mode, last), currentAccount.RoomServerID);
		}

		public static void Handle_CancelLookingForGuildMatch(ClientConnection Client, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			ServerStatus.ToRoomServer(new RM_CancelLookingForGuildMatch(currentAccount, last), currentAccount.RoomServerID);
		}

		public static void Handle_ChooseGuildForMatch(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			short status = reader.ReadLEInt16();
			int guildmatchroomid = reader.ReadLEInt32();
			ServerStatus.ToRoomServer(new RM_ChooseGuildForMatch(currentAccount, status, guildmatchroomid, last), currentAccount.RoomServerID);
		}

		private static bool IsSupportedGuildMatchRankKind(byte rankKind)
		{
			return rankKind == 2 || rankKind == 3 || rankKind == 10;
		}

		private static bool guildMatchGetLatestMatch(int GuildNum, short matchType, out List<GuildLastMatchInfo> GuildLastMatchList)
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
				return true;
			}
			catch (Exception ex)
			{
				Log.Error("usp_guildMatchGetLatestMatch Error:{0}", ex.Message);
				return false;
			}
		}

		private static bool guildMatchGetRankRange(int startRank, int endRank, short rankKind, out List<GuildMatchRank> GuildMatchRankList)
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
				return true;
			}
			catch (Exception ex)
			{
				Log.Error("usp_guildMatchGetRankRange Error:{0}", ex.Message);
				return false;
			}
		}

		private static bool guildMatchGetRankMyGuild(int GuildNum, short rankKind, out GuildMatchRank GuildMatchMyRank)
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
				return true;
			}
			catch (Exception ex)
			{
				Log.Error("usp_guildMatchGetRankMyGuild Error:{0}", ex.Message);
				return false;
			}
		}
	}
}

using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using AgentServer.Holders;
using AgentServer.Network.Connections;
using AgentServer.Packet.Send;
using AgentServer.Structuring;
using AgentServer.Structuring.Item;
using LocalCommons.Network;
using LocalCommons.Utilities;
using MySql.Data.MySqlClient;
using Serilog;

namespace AgentServer.Packet
{
	public class CompetitionEventHandle
	{
		public enum eCompetitionEventResult
		{
			eCompetitionEventResult_OK,
			eCompetitionEventResult_DBERROR,
			eCompetitionEventResult_ALREADY_RECV_REWARD,
			eCompetitionEventResult_NOT_WINNER_PARTY,
			eCompetitionEventResult_ALREADY_RECV_POINT_REWARD,
			eCompetitionEventResult_NOT_ENOUGH_POINT,
			eCompetitionEventResult_NOT_NEXT_POINT_REWARD,
			eCompetitionEventResult_REWARD_LIMIT_TIME_OVER,
			eCompetitionEventResult_JOIN_PARTY_FAILED_INVALID_GENDER,
			eCompetitionEventResult_CANT_JOIN_SELECT_PARTY,
			eCompetitionEventResult_NOT_FOUND_TERRITORY_INFO,
			eCompetitionEventResult_NO_SEASONPASS_FOR_REWARD
		}

		private static readonly object eventJoinLock = new object();

		public static void Handle_GetPartyPointInfo(ClientConnection Client, byte last)
		{
			_ = Client.CurrentAccount;
			competitionEvent_partyInfo(out var CompetitionPartyInfo);
			Client.SendAsync(new CompetitionEvent_PartyInfo(CompetitionPartyInfo, last));
		}

		public static void Handle_PartyJoin(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			if (!ServerSettingHolder.ServerSettings.competitionEventOn)
			{
				return;
			}
			lock (eventJoinLock)
			{
				List<ExchangeItemInfo> exinfo;
				int joinPartyType;
				int SubPartyType;
				eCompetitionEventResult result;
				int activeEventType = ServerSettingHolder.ServerSettings.useCompetitionEvent;
				bool isR188607 = string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
				if (isR188607 && reader != null)
				{
					// Observe the Client's PartyJoin request without advancing PacketReader.
					// The R188607 sender currently known from the Client image has a WORD body,
					// but its semantic meaning and Atelier callback owner are not proven yet.
					byte[] requestBuffer = reader.Buffer;
					int requestOffset = reader.Offset;
					int requestRemaining = reader.Remaining;
					int captureLength = requestRemaining > 0 ? Math.Min(requestRemaining, 16) : 0;
					bool validOffset = requestBuffer != null && requestOffset >= 0 && requestOffset <= requestBuffer.Length;
					if (!validOffset)
					{
						captureLength = 0;
					}
					else if (captureLength > requestBuffer.Length - requestOffset)
					{
						captureLength = requestBuffer.Length - requestOffset;
					}
					string requestHex = captureLength > 0
						? BitConverter.ToString(requestBuffer, requestOffset, captureLength)
						: string.Empty;
					string firstWordLE = validOffset && requestRemaining >= 2 && requestOffset + 2 <= requestBuffer.Length
						? "0x" + BitConverter.ToUInt16(requestBuffer, requestOffset).ToString("X4")
						: "<unavailable>";
					Log.Information(
						"R188607 PartyJoin request body (non-consuming) user={0} offset={1} remaining={2} captured={3} firstWordLE={4}",
						currentAccount.UserNum, requestOffset, requestRemaining, requestHex, firstWordLE);
				}
				bool alreadyJoined = isR188607
					? TryLoadExistingPartyForEvent(currentAccount.UserNum, activeEventType, out joinPartyType, out SubPartyType)
					: TryLoadExistingParty(currentAccount.UserNum, out joinPartyType, out SubPartyType);
				if (!alreadyJoined)
				{
					competitionEvent_partyJoin(currentAccount.UserNum, activeEventType, isR188607, out exinfo, out joinPartyType, out SubPartyType, out result, out alreadyJoined);
				}
				else
				{
					exinfo = new List<ExchangeItemInfo>();
					result = eCompetitionEventResult.eCompetitionEventResult_OK;
				}
				if (alreadyJoined)
				{
					// Already on a team: never resend JoinOK (empty rewards still open first-reward UI).
					Log.Information("PartyJoin already joined user={0} party={1} sub={2}",
						currentAccount.UserNum, joinPartyType, SubPartyType);
					currentAccount.PartyType = (short)joinPartyType;
					currentAccount.SubPartyType = SubPartyType;
					List<CompetitionPartyUserInfo> existingInfo;
					if (isR188607)
					{
						competitionEvent_partyUserInfo(currentAccount.UserNum, joinPartyType, activeEventType, out SubPartyType, out existingInfo);
					}
					else
					{
						competitionEvent_partyUserInfo(currentAccount.UserNum, out SubPartyType, out existingInfo);
					}
					if (isR188607 || SubPartyType > 0)
					{
						currentAccount.SubPartyType = SubPartyType;
					}
					currentAccount.CompetitionEventJoinAckSent = true;
					TraceR188607Type47GateWrite(Client, joinPartyType, SubPartyType, "PartyJoin_alreadyJoined_PartyUserInfo_ACK");
					Client.SendAsync(new CompetitionEvent_PartyUserInfo(joinPartyType, SubPartyType, existingInfo, last));
					Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(last));
					SendSeasonChannelSchedule(Client, last);
					return;
				}
				if (result == eCompetitionEventResult.eCompetitionEventResult_OK)
				{
					TraceR188607Type47GateWrite(Client, joinPartyType, SubPartyType, "PartyJoin_ACK");
				}
				Client.SendAsync(new CompetitionEvent_PartyJoinOK(result, joinPartyType, SubPartyType, exinfo, last));
				if (result == eCompetitionEventResult.eCompetitionEventResult_OK)
				{
					currentAccount.CompetitionEventJoinAckSent = true;
					currentAccount.PartyType = (short)joinPartyType;
					currentAccount.SubPartyType = SubPartyType;
					List<CompetitionPartyUserInfo> partyUserInfo;
					if (isR188607)
					{
						competitionEvent_partyUserInfo(currentAccount.UserNum, joinPartyType, activeEventType, out SubPartyType, out partyUserInfo);
					}
					else
					{
						competitionEvent_partyUserInfo(currentAccount.UserNum, out SubPartyType, out partyUserInfo);
					}
					if (isR188607 || SubPartyType > 0)
					{
						currentAccount.SubPartyType = SubPartyType;
					}
					TraceR188607Type47GateWrite(Client, joinPartyType, SubPartyType, "PartyJoin_PartyUserInfo_ACK");
					Client.SendAsync(new CompetitionEvent_PartyUserInfo(joinPartyType, SubPartyType, partyUserInfo, last));
					Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(last));
					SendSeasonChannelSchedule(Client, last);
				}
			}
		}

		public static void Handle_PartyUserInfo(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			bool isR188607 = string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
			int activeEventType = ServerSettingHolder.ServerSettings.useCompetitionEvent;
			int partyType = currentAccount.PartyType;

			if (isR188607)
			{
				// The login-loaded PartyType is not sufficient for this new Client event:
				// always re-resolve membership against the active EventType so an old
				// event's PartyType cannot leak into the Atelier Type47 gate.
				if (TryLoadExistingPartyForEvent(
					currentAccount.UserNum, activeEventType, out int loadedParty, out int loadedSub))
				{
					partyType = loadedParty;
					currentAccount.PartyType = (short)loadedParty;
					currentAccount.SubPartyType = loadedSub;
				}
				else
				{
					partyType = 0;
					currentAccount.PartyType = 0;
					currentAccount.SubPartyType = 0;
				}

				competitionEvent_partyUserInfo(
					currentAccount.UserNum, partyType, activeEventType, out int activeSubPartyType, out var activeRows);
				// The active-event result is authoritative, including a valid no-subparty value of zero.
				currentAccount.SubPartyType = activeSubPartyType;

				if (partyType > 0)
				{
					// Never emit JoinOK here — empty JoinOK still pops first-join reward UI.
					currentAccount.CompetitionEventJoinAckSent = true;
				}
				TraceR188607Type47GateWrite(Client, partyType, activeSubPartyType, "Handle_PartyUserInfo_REQ");
				// Match the proven PartyJoin/already-member response order: establish the
				// Client's active PartyUserInfo before sending the stage/capacity lists.
				Client.SendAsync(new CompetitionEvent_PartyUserInfo(partyType, activeSubPartyType, activeRows, last));
				if (partyType > 0)
				{
					Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(last));
					SendSeasonChannelSchedule(Client, last);
				}
				return;
			}

			// Preserve the legacy behavior for all non-R188607 profiles.
			competitionEvent_partyUserInfo(currentAccount.UserNum, out var SubPartyType, out var CompetitionPartyInfo);
			if (partyType <= 0 && TryLoadExistingParty(currentAccount.UserNum, out int legacyParty, out int legacySub))
			{
				partyType = legacyParty;
				SubPartyType = legacySub;
				currentAccount.PartyType = (short)legacyParty;
				currentAccount.SubPartyType = legacySub;
			}
			else if (SubPartyType > 0)
			{
				currentAccount.SubPartyType = SubPartyType;
			}
			else if (currentAccount.SubPartyType > 0)
			{
				SubPartyType = currentAccount.SubPartyType;
			}
			else if (partyType > 0)
			{
				SubPartyType = EnsureDefaultSubParty(partyType);
				currentAccount.SubPartyType = SubPartyType;
			}
			if (partyType > 0)
			{
				currentAccount.CompetitionEventJoinAckSent = true;
				Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(last));
				SendSeasonChannelSchedule(Client, last);
			}
			TraceR188607Type47GateWrite(Client, partyType, SubPartyType, "Handle_PartyUserInfo_REQ");
			Client.SendAsync(new CompetitionEvent_PartyUserInfo(partyType, SubPartyType, CompetitionPartyInfo, last));
		}

		private static void TraceR188607Type47GateWrite(
			ClientConnection client, int partyType, int subPartyType, string packetName)
		{
			if (client == null ||
				!string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase))
			{
				return;
			}

			Log.Information(
				"R188607 Type47 gate writer queued connectionId={ConnectionId} session={Session} user={UserNum} packet={PacketName} status=0 partyType={PartyType} subPartyType={SubPartyType}",
				client.ConnectionId, client.session,
				client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0,
				packetName, partyType, subPartyType);
		}
		/// <summary>Load joined AnimalVillage party onto the account at login so intro can skip.</summary>
		public static void LoadPartyOntoAccount(Account account, bool traceR188607Gate = false, string connectionId = null, int connectionSession = 0)
		{
			if (account == null || account.UserNum <= 0)
			{
				return;
			}

			// R188607 uses the active EventType membership as the only source
			// allowed to populate Type47 PartyType/SubPartyType. Legacy login fields
			// may refer to a different event and must not cross the profile boundary.
			short loginPartyType = account.PartyType;
			int party = 0;
			int sub = 0;
			bool persistedPartyLookupSucceeded;
			bool persistedPartyFound = traceR188607Gate
				? TryLoadExistingPartyForEvent(account.UserNum, ServerSettingHolder.ServerSettings.useCompetitionEvent,
					out party, out sub, out persistedPartyLookupSucceeded)
				: TryLoadExistingParty(account.UserNum, out party, out sub, out persistedPartyLookupSucceeded);
			bool persistedPartyApplied = persistedPartyFound && party > 0;

			if (traceR188607Gate)
			{
				// No active-event row is the expected pre-join state. Zero is also a
				// valid SubPartyType; do not synthesize a mapping from another event.
				account.PartyType = persistedPartyApplied ? (short)party : (short)0;
				account.SubPartyType = persistedPartyApplied ? sub : 0;
			}
			else if (persistedPartyApplied)
			{
				// Keep the old profile's PartyType and default-SubParty behavior.
				account.PartyType = (short)party;
				account.SubPartyType = sub > 0 ? sub : EnsureDefaultSubParty(party);
			}

			if (traceR188607Gate)
			{
				string source = persistedPartyApplied
					? "UserCompetitionEventPartyInfo"
					: (persistedPartyLookupSucceeded
						? "no-active-event-membership-cleared"
						: "active-event-lookup-failed-cleared");
				Log.Information(
					"R188607 Type47 PartyType resolution connectionId={ConnectionId} session={Session} user={UserNum} loginPartyType={LoginPartyType} persistedPartyLookupSucceeded={PersistedPartyLookupSucceeded} persistedPartyRowFound={PersistedPartyRowFound} persistedPartyType={PersistedPartyType} persistedPartyApplied={PersistedPartyApplied} effectivePartyType={EffectivePartyType} source={Source}",
					connectionId, connectionSession, account.UserNum, loginPartyType, persistedPartyLookupSucceeded, persistedPartyFound,
					persistedPartyFound ? party : 0, persistedPartyApplied, account.PartyType, source);
			}
		}

		/// <summary>
		/// Already on a team: PartyUserInfo + maps only. JoinOK with rewards is first-join
		/// only (Handle_PartyJoin). Empty JoinOK at login replayed the reward UI.
		/// </summary>
		public static void SendAlreadyJoinedAtLogin(ClientConnection Client, byte last)
		{
			Account account = Client?.CurrentAccount;
			if (account == null)
			{
				return;
			}
			bool isR188607 = string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
			int activeEventType = ServerSettingHolder.ServerSettings.useCompetitionEvent;
			if (isR188607)
			{
				// Login replay is a separate Type47 writer; validate it against the
				// active EventType even if Account.PartyType was populated earlier.
				if (TryLoadExistingPartyForEvent(account.UserNum, activeEventType, out int activeParty, out int activeSub))
				{
					account.PartyType = (short)activeParty;
					account.SubPartyType = activeSub;
				}
				else
				{
					account.PartyType = 0;
					account.SubPartyType = 0;
					Log.Information(
						"R188607 Type47 gate context queued connectionId={ConnectionId} session={Session} user={UserNum} effectivePartyType=0 partyUserInfoSent=false reason=no-active-event-membership",
						Client.ConnectionId, Client.session, account.UserNum);
					return;
				}
			}
			if (account.PartyType <= 0)
			{
				return;
			}
			int sub;
			List<CompetitionPartyUserInfo> info;
			if (isR188607)
			{
				competitionEvent_partyUserInfo(account.UserNum, account.PartyType, activeEventType, out sub, out info);
			}
			else
			{
				sub = account.SubPartyType > 0 ? account.SubPartyType : EnsureDefaultSubParty(account.PartyType);
				competitionEvent_partyUserInfo(account.UserNum, out _, out info);
			}
			account.SubPartyType = sub;
			account.CompetitionEventJoinAckSent = true;
			if (string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase))
			{
				// The resolution log above identifies whether this effective value
				// came from usp_login or an overriding persisted party row.
				Log.Information(
					"R188607 Type47 gate context queued connectionId={ConnectionId} session={Session} user={UserNum} partyType={PartyType} subPartyType={SubPartyType} partyUserInfoSent=true source=effective-account-partyType",
					Client.ConnectionId, Client.session, account.UserNum, account.PartyType, sub);
			}
			TraceR188607Type47GateWrite(Client, account.PartyType, sub, "Login_PartyUserInfo_ACK");
			Client.SendAsync(new CompetitionEvent_PartyUserInfo(account.PartyType, sub, info, last));
			Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(last));
			SendSeasonChannelSchedule(Client, last);
		}

		public static void Handle_TodayGameInfo(ClientConnection Client, byte last)
		{
			Client.SendAsync(new CompetitionEvent_TodayGameInfo(last));
		}

		public static void Handle_FronTier_SchduleInfo(ClientConnection Client, byte last)
		{
			Client.SendAsync(new FronTier_SchduleInfo(last));
		}

		private static void SendSeasonChannelSchedule(ClientConnection Client, byte last)
		{
			bool useR188607WireLayout = string.Equals(
				Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
			Client.SendAsync(new SEASON_CHANNEL_SCHEDULE_ACK(last, useR188607WireLayout));
		}

		public static void Handle_SEASON_CHANNEL_SCHEDULE_REQ(ClientConnection Client, byte last)
		{
			SendSeasonChannelSchedule(Client, last);
		}

		public static void Handle_PointReward(ClientConnection Client, PacketReader reader, byte last)
		{
			Account currentAccount = Client.CurrentAccount;
			short rewardLevel = reader.ReadLEInt16();
			bool flag = reader.ReadBoolean();
			if (flag && !currentAccount.activeItem.HasPosition(820))
			{
				Client.SendAsync(new CompetitionEvent_PointReward(eCompetitionEventResult.eCompetitionEventResult_NO_SEASONPASS_FOR_REWARD, rewardLevel, flag, null, last));
			}
			else if (ServerSettingHolder.ServerSettings.competitionEventOn)
			{
				competitionEvent_pointReward(currentAccount.UserNum, rewardLevel, flag, out var exinfo, out var result);
				Client.SendAsync(new CompetitionEvent_PointReward(result, rewardLevel, flag, exinfo, last));
			}
		}

		public static void Handle_GetRoomKindPlayerNum(ClientConnection Client, byte last)
		{
			if (string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase))
			{
				string atelierRows = string.Join(",",
					RoomHolder.RoomKindPlayerNum
						.Where(item => (item.Key >= 392 && item.Key <= 400) || item.Key == 402)
						.OrderBy(item => item.Key)
						.Select(item => string.Format("{0}:{1}-{2}", item.Key, item.Value.MinUser, item.Value.MaxUser)));
				R188607DiagnosticLog.Write("PLAYERCOUNT_REQUEST_HANDLED",
					string.Format("connection={0} userNum={1} cacheCount={2} atelierRoomKinds=[{3}] last={4}",
						Client.ConnectionId,
						Client.CurrentAccount == null ? 0 : Client.CurrentAccount.UserNum,
						RoomHolder.RoomKindPlayerNum.Count,
						atelierRows,
						last));
			}
			Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(last));
		}

		public static void Handle_NewSeasonPassUserInfo(ClientConnection Client, PacketReader reader, byte last)
		{
			_ = reader;
			Account user = Client.CurrentAccount;
			List<NewSeasonPassRow> rows = LoadNewSeasonPassRows(user != null ? user.UserNum : 0);
			if (Client != null && Client.Profile != null &&
				string.Equals(Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase))
			{
				string rowSummary = string.Join(",",
					rows.Select(row => string.Format("{0}/{1}:free={2}:plus={3}:start={4}:end={5}",
						row.Kind, row.Group, row.FreeLvl, row.PlusLvl, row.StartMs, row.EndMs)));
				Log.Information(
					"R188607 SeasonPass UserInfo rows loaded connection={ConnectionId} rowCount={RowCount} rows=[{Rows}]",
					Client.ConnectionId, rows.Count, rowSummary);
			}
			Client.SendAsync(new NewSeasonPass_UserInfoAck(rows, last));
		}

		public static void Handle_TeamPointGathering(ClientConnection Client, byte last)
		{
			Client.SendAsync(new CompetitionEvent_TeamPointAck(LoadTeamPoints(), last));
		}

		public static void Handle_PointGatheringMyInfo(ClientConnection Client, PacketReader reader, byte last)
		{
			int pgNum = reader.ReadLEInt32();
			Account user = Client.CurrentAccount;
			LoadPointGathering(user != null ? user.UserNum : 0, pgNum, out int point, out int accPoint);
			Log.Information("PointGathering myInfo user={0} pg={1} point={2} accPoint={3}",
				user != null ? user.UserNum : 0, pgNum, point, accPoint);
			Client.SendAsync(new PointGathering_MyInfoAck(pgNum, point, accPoint, last));
		}

		/// <summary>
		/// Reads the player's progress for one point gathering board. The board list
		/// itself lives in the client table essenpointgathering.txt; the server only
		/// keeps the per-player counters.
		/// </summary>
		private static void LoadPointGathering(int userNum, int pgNum, out int point, out int accPoint)
		{
			point = 0;
			accPoint = 0;
			if (userNum <= 0 || pgNum <= 0)
			{
				return;
			}
			try
			{
				using MySqlConnection conn = new MySqlConnection(Conf.Connstr);
				conn.Open();
				using MySqlCommand cmd = new MySqlCommand(
					"SELECT fdPoint, fdAccPoint FROM UserPointGathering WHERE fdUserNum=@u AND fdPGNum=@p",
					conn);
				cmd.Parameters.AddWithValue("@u", userNum);
				cmd.Parameters.AddWithValue("@p", pgNum);
				using MySqlDataReader reader = cmd.ExecuteReader();
				if (reader.Read())
				{
					point = Convert.ToInt32(reader["fdPoint"]);
					accPoint = Convert.ToInt32(reader["fdAccPoint"]);
				}
			}
			catch (Exception ex)
			{
				Log.Warning("LoadPointGathering user={0} pg={1}: {2}", userNum, pgNum, ex.Message);
			}
		}

		private static List<NewSeasonPassRow> LoadNewSeasonPassRows(int userNum)
		{
			List<NewSeasonPassRow> list = new List<NewSeasonPassRow>();
			try
			{
				using MySqlConnection conn = new MySqlConnection(Conf.Connstr);
				conn.Open();
				using MySqlCommand cmd = new MySqlCommand(@"
SELECT e.fdKind AS SeasonPassKind,
       IFNULL(r.fdGroupNum, 0) AS `Group`,
       IFNULL(r.fdFreeSPRewardLvl, 0) AS FreeSPRewardLvl,
       IFNULL(r.fdPlusSPRewardLvl, 0) AS PlusSPRewardLvl,
       IFNULL(p.fdPoint, 0) AS Point,
       IFNULL(e.fdUsePeriod, 0) AS usePeriod,
       IFNULL(UNIX_TIMESTAMP(e.fdStartTime), 0) * 1000 AS startMs,
       IFNULL(UNIX_TIMESTAMP(e.fdEndTime), 0) * 1000 AS endMs,
       IFNULL(p.fdAccEnable, 1) AS AccEnable
FROM EssenNewSeasonPass e
LEFT JOIN UserNewSeasonPassPoint p
  ON p.fdUserNum = @u AND p.fdSeasonPassKind = e.fdKind
LEFT JOIN UserNewSeasonPassReward r
  ON r.fdUserNum = @u AND r.fdSeasonPassKind = e.fdKind AND r.fdGroupNum = 1
WHERE (e.fdUsePeriod = 1 OR p.fdPoint IS NOT NULL OR e.fdKind IN (12, 13, 14))
ORDER BY e.fdKind
", conn);
				cmd.Parameters.AddWithValue("@u", userNum);
				using MySqlDataReader reader = cmd.ExecuteReader();
				while (reader.Read())
				{
					NewSeasonPassRow row = default(NewSeasonPassRow);
					row.Kind = Convert.ToInt32(reader["SeasonPassKind"]);
					row.Group = Convert.ToInt32(reader["Group"]);
					row.FreeLvl = Convert.ToByte(reader["FreeSPRewardLvl"]);
					row.PlusLvl = Convert.ToByte(reader["PlusSPRewardLvl"]);
					row.Point = Convert.ToInt32(reader["Point"]);
					row.UsePeriod = Convert.ToInt32(reader["usePeriod"]);
					row.StartMs = NormalizePassTime(Convert.ToInt64(reader["startMs"]));
					row.EndMs = NormalizePassTime(Convert.ToInt64(reader["endMs"]));
					// Expired/zero-length window (old Clamp→2000-01-01) keeps Animal Village intro looping.
					if (row.StartMs <= 0 || row.EndMs <= 0 || row.StartMs >= row.EndMs)
					{
						row.StartMs = NormalizePassTime(Utility.ConvertToTimestamp(new DateTime(2025, 1, 1)));
						row.EndMs = NormalizePassTime(Utility.ConvertToTimestamp(new DateTime(2037, 12, 31, 23, 59, 59)));
					}
					// Client summer2025_seasonpassdata NewSeasonPassGroup=1.
					if (row.Group <= 0)
					{
						row.Group = 1;
					}
					row.AccEnable = Convert.ToByte(reader["AccEnable"]);
					list.Add(row);
				}
			}
			catch (Exception ex)
			{
				Log.Error("LoadNewSeasonPassRows Error:{0}", ex.Message);
			}
			return list;
		}

		private static long NormalizePassTime(long ms)
		{
			// Seconds mistaken for ms clamp to year-2000 and break season-pass / intro.
			if (ms > 0 && ms < 10000000000L)
			{
				ms *= 1000L;
			}
			const long minOk = 946684800000L; // 2000-01-01
			const long maxOk = 4102444800000L; // 2100-01-01
			if (ms < minOk)
			{
				return 0L;
			}
			if (ms > maxOk)
			{
				return maxOk;
			}
			return ms;
		}

		private static List<KeyValuePair<int, int>> LoadTeamPoints()
		{
			List<KeyValuePair<int, int>> list = new List<KeyValuePair<int, int>>();
			try
			{
				using MySqlConnection conn = new MySqlConnection(Conf.Connstr);
				conn.Open();
				// Official dbgtrace logs TeamPointAck (1). 141 is a SubParty of 140, not a
				// second gathering row — sending both made Ack (2) vs official (1).
				using MySqlCommand cmd = new MySqlCommand(
					"SELECT fdPartyType, fdPoint FROM GameDataCompetitionEvent_PartyPointGathering "
					+ "WHERE fdPartyType = 140 LIMIT 1",
					conn);
				using MySqlDataReader reader = cmd.ExecuteReader();
				while (reader.Read())
				{
					list.Add(new KeyValuePair<int, int>(
						Convert.ToInt32(reader["fdPartyType"]),
						Convert.ToInt32(reader["fdPoint"])));
				}
			}
			catch (Exception ex)
			{
				Log.Error("LoadTeamPoints Error:{0}", ex.Message);
			}
			if (list.Count == 0)
			{
				list.Add(new KeyValuePair<int, int>(140, 0));
			}
			return list;
		}

		private static void competitionEvent_partyJoin(int UserNum, int eventType, bool eventScopedLookup, out List<ExchangeItemInfo> exinfo, out int joinPartyType, out int SubPartyType, out eCompetitionEventResult result, out bool alreadyJoined)
		{
			exinfo = new List<ExchangeItemInfo>();
			joinPartyType = 0;
			SubPartyType = 0;
			alreadyJoined = false;
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_competitionEvent_partyJoin";
				mySqlCommand.Parameters.Add("userNum", MySqlDbType.Int32).Value = UserNum;
				mySqlCommand.Parameters.Add("eventType", MySqlDbType.Int16).Value = eventType;
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader();
				while (mySqlDataReader.Read())
				{
					ExchangeItemInfo item = new ExchangeItemInfo
					{
						type = Convert.ToInt32(mySqlDataReader["rewardType"]),
						id = Convert.ToInt32(mySqlDataReader["rewardItem"]),
						count = Convert.ToInt32(mySqlDataReader["rewardCount"])
					};
					exinfo.Add(item);
				}
				mySqlDataReader.NextResult();
				mySqlDataReader.Read();
				joinPartyType = mySqlDataReader.GetInt16("joinPartyType");
				SubPartyType = mySqlDataReader.GetInt16("SubPartyType");
				result = eCompetitionEventResult.eCompetitionEventResult_OK;
			}
			catch (MySqlException ex)
			{
				if (ex.Message != null && ex.Message.IndexOf("already join party", StringComparison.OrdinalIgnoreCase) >= 0)
				{
					bool existingParty = eventScopedLookup
						? TryLoadExistingPartyForEvent(UserNum, eventType, out joinPartyType, out SubPartyType)
						: TryLoadExistingParty(UserNum, out joinPartyType, out SubPartyType);
					if (existingParty)
					{
						alreadyJoined = true;
						result = eCompetitionEventResult.eCompetitionEventResult_OK;
						Log.Information("usp_competitionEvent_partyJoin already joined user={0} party={1}", UserNum, joinPartyType);
						return;
					}
				}
				result = eCompetitionEventResult.eCompetitionEventResult_DBERROR;
				Log.Error("usp_competitionEvent_partyJoin Error:{0}", ex.Message);
			}
			catch (Exception ex2)
			{
				result = eCompetitionEventResult.eCompetitionEventResult_DBERROR;
				Log.Error("usp_competitionEvent_partyJoin Error:{0}", ex2.Message);
			}
		}

		/// <summary>
		/// Resolves membership only when the persisted PartyType belongs to the active
		/// Competition Event. UserCompetitionEventPartyInfo has no fdEventType column,
		/// so the event scope is supplied through EssenCompetitionEventInfo.
		/// </summary>
		private static bool TryLoadExistingPartyForEvent(
			int UserNum, int eventType, out int joinPartyType, out int SubPartyType)
		{
			return TryLoadExistingPartyForEvent(UserNum, eventType, out joinPartyType, out SubPartyType, out _);
		}

		private static bool TryLoadExistingPartyForEvent(
			int UserNum, int eventType, out int joinPartyType, out int SubPartyType, out bool lookupSucceeded)
		{
			joinPartyType = 0;
			SubPartyType = 0;
			lookupSucceeded = false;
			try
			{
				using MySqlConnection conn = new MySqlConnection(Conf.Connstr);
				conn.Open();
				using MySqlCommand cmd = new MySqlCommand(
					"SELECT userParty.fdPartyType, IFNULL(userParty.fdSubPartyType,0) AS fdSubPartyType "
					+ "FROM UserCompetitionEventPartyInfo AS userParty "
					+ "INNER JOIN EssenCompetitionEventInfo AS eventInfo "
					+ "ON eventInfo.fdPartyType = userParty.fdPartyType "
					+ "WHERE userParty.fdUserNum=@u AND eventInfo.fdEventType=@eventType "
					+ "ORDER BY userParty.fdJoinDateTime DESC LIMIT 1",
					conn);
				cmd.Parameters.AddWithValue("@u", UserNum);
				cmd.Parameters.Add("@eventType", MySqlDbType.Int16).Value = eventType;
				using MySqlDataReader reader = cmd.ExecuteReader();
				lookupSucceeded = true;
				if (!reader.Read())
				{
					return false;
				}
				joinPartyType = Convert.ToInt32(reader["fdPartyType"]);
				// Event-scoped membership is authoritative. Zero means no SubParty;
				// do not borrow a PartyType-only mapping from a different event.
				SubPartyType = Convert.ToInt32(reader["fdSubPartyType"]);
				return true;
			}
			catch (Exception ex)
			{
				lookupSucceeded = false;
				Log.Error("TryLoadExistingPartyForEvent Error:{0}", ex.Message);
				return false;
			}
		}

		private static bool TryLoadExistingParty(int UserNum, out int joinPartyType, out int SubPartyType)
		{
			return TryLoadExistingParty(UserNum, out joinPartyType, out SubPartyType, out _);
		}

		private static bool TryLoadExistingParty(
			int UserNum, out int joinPartyType, out int SubPartyType, out bool lookupSucceeded)
		{
			joinPartyType = 0;
			SubPartyType = 0;
			lookupSucceeded = false;
			try
			{
				using MySqlConnection conn = new MySqlConnection(Conf.Connstr);
				conn.Open();
				using MySqlCommand cmd = new MySqlCommand(
					"SELECT fdPartyType, IFNULL(fdSubPartyType,0) AS fdSubPartyType FROM UserCompetitionEventPartyInfo "
					+ "WHERE fdUserNum=@u "
					+ "ORDER BY fdJoinDateTime DESC LIMIT 1",
					conn);
				cmd.Parameters.AddWithValue("@u", UserNum);
				using MySqlDataReader reader = cmd.ExecuteReader();
				lookupSucceeded = true;
				if (!reader.Read())
				{
					return false;
				}
				joinPartyType = Convert.ToInt32(reader["fdPartyType"]);
				SubPartyType = Convert.ToInt32(reader["fdSubPartyType"]);
				if (SubPartyType <= 0)
				{
					SubPartyType = EnsureDefaultSubParty(joinPartyType);
				}
				return true;
			}
			catch (Exception ex)
			{
				lookupSucceeded = false;
				Log.Error("TryLoadExistingParty Error:{0}", ex.Message);
				return false;
			}
		}

		private static int EnsureDefaultSubParty(int mainPartyType)
		{
			try
			{
				using MySqlConnection conn = new MySqlConnection(Conf.Connstr);
				conn.Open();
				using MySqlCommand cmd = new MySqlCommand(
					"SELECT fdSubPartyType FROM EssenCompetitionEventSubParty WHERE fdMainPartyType=@p ORDER BY fdSubPartyType LIMIT 1",
					conn);
				cmd.Parameters.AddWithValue("@p", mainPartyType);
				object o = cmd.ExecuteScalar();
				if (o != null && o != DBNull.Value)
				{
					return Convert.ToInt32(o);
				}
			}
			catch (Exception ex)
			{
				Log.Error("EnsureDefaultSubParty Error:{0}", ex.Message);
			}
			return 0;
		}

		private static void competitionEvent_partyUserInfo(int UserNum, out int SubPartyType, out List<CompetitionPartyUserInfo> CompetitionPartyInfo)
		{
			competitionEvent_partyUserInfo(UserNum, 0, 0, out SubPartyType, out CompetitionPartyInfo);
		}

		private static void competitionEvent_partyUserInfo(
			int UserNum, int preferredPartyType, int activeEventType,
			out int SubPartyType, out List<CompetitionPartyUserInfo> CompetitionPartyInfo)
		{
			SubPartyType = 0;
			CompetitionPartyInfo = new List<CompetitionPartyUserInfo>();
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_competitionEvent_partyUserInfo";
				mySqlCommand.Parameters.Add("userNum", MySqlDbType.Int32).Value = UserNum;
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader();
				while (mySqlDataReader.Read())
				{
					int rowPartyType = Convert.ToInt32(mySqlDataReader["partyType"]);
					int rowEventType = Convert.ToInt32(mySqlDataReader["eventType"]);
					int rowSubPartyType = Convert.ToInt32(mySqlDataReader["SubPartyType"]);
					CompetitionPartyUserInfo item = new CompetitionPartyUserInfo
					{
						point = Convert.ToInt32(mySqlDataReader["point"]),
						accPoint = Convert.ToInt32(mySqlDataReader["accPoint"]),
						rewardLevel = Convert.ToByte(mySqlDataReader["rewardLevel"]),
						eventType = Convert.ToByte(rowEventType),
						ReceivedSeasonPassRewardLevel = Convert.ToByte(mySqlDataReader["ReceivedSeasonPassRewardLevel"])
					};

					// Preserve every event row for the Client collection, but resolve
					// the ACK header SubPartyType only from the active party/event row.
					if (activeEventType <= 0 ||
						(rowEventType == activeEventType &&
							(preferredPartyType <= 0 || rowPartyType == preferredPartyType)))
					{
						SubPartyType = rowSubPartyType;
					}
					CompetitionPartyInfo.Add(item);
				}
			}
			catch (Exception ex)
			{
				Log.Error("usp_competitionEvent_partyUserInfo Error:{0}", ex.Message);
			}
		}

		private static void competitionEvent_partyInfo(out List<CompetitionPartyInfo> CompetitionPartyInfo)
		{
			CompetitionPartyInfo = new List<CompetitionPartyInfo>();
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_competitionEvent_partyInfo";
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader();
				while (mySqlDataReader.Read())
				{
					CompetitionPartyInfo item = new CompetitionPartyInfo
					{
						partyType = Convert.ToInt32(mySqlDataReader["partyType"]),
						point = mySqlDataReader.GetInt64("point"),
						userDiffPercent = mySqlDataReader.GetInt32("userDiffPercent")
					};
					CompetitionPartyInfo.Add(item);
				}
			}
			catch (Exception ex)
			{
				Log.Error("usp_competitionEvent_partyInfo Error:{0}", ex.Message);
			}
		}

		private static void competitionEvent_pointReward(int UserNum, short rewardLevel, bool bUseSeasonPass, out List<ExchangeItemInfo> exinfo, out eCompetitionEventResult result)
		{
			exinfo = new List<ExchangeItemInfo>();
			try
			{
				using MySqlConnection mySqlConnection = new MySqlConnection(Conf.Connstr);
				mySqlConnection.Open();
				using MySqlCommand mySqlCommand = new MySqlCommand(string.Empty, mySqlConnection);
				mySqlCommand.Parameters.Clear();
				mySqlCommand.CommandType = CommandType.StoredProcedure;
				mySqlCommand.CommandText = "usp_competitionEvent_pointReward";
				mySqlCommand.Parameters.Add("userNum", MySqlDbType.Int32).Value = UserNum;
				mySqlCommand.Parameters.Add("eventType", MySqlDbType.Int16).Value = ServerSettingHolder.ServerSettings.useCompetitionEvent;
				mySqlCommand.Parameters.Add("rewardLevel", MySqlDbType.Int16).Value = rewardLevel;
				mySqlCommand.Parameters.Add("useSeasonPass", MySqlDbType.Int32).Value = bUseSeasonPass;
				using MySqlDataReader mySqlDataReader = mySqlCommand.ExecuteReader();
				while (mySqlDataReader.Read())
				{
					ExchangeItemInfo item = new ExchangeItemInfo
					{
						type = Convert.ToInt32(mySqlDataReader["rewardType"]),
						id = Convert.ToInt32(mySqlDataReader["rewardItem"]),
						count = Convert.ToInt32(mySqlDataReader["rewardCount"])
					};
					exinfo.Add(item);
				}
				result = eCompetitionEventResult.eCompetitionEventResult_OK;
			}
			catch (MySqlException ex)
			{
				result = eCompetitionEventResult.eCompetitionEventResult_DBERROR;
				if (ex.Message.Contains("already recv point reward"))
				{
					result = eCompetitionEventResult.eCompetitionEventResult_ALREADY_RECV_POINT_REWARD;
				}
				else if (ex.Message.Contains("not next point reward"))
				{
					result = eCompetitionEventResult.eCompetitionEventResult_NOT_NEXT_POINT_REWARD;
				}
				else if (ex.Message.Contains("not enough point"))
				{
					result = eCompetitionEventResult.eCompetitionEventResult_NOT_ENOUGH_POINT;
				}
				Log.Error("usp_competitionEvent_pointReward Error:{0}", ex.Message);
			}
			catch (Exception ex2)
			{
				result = eCompetitionEventResult.eCompetitionEventResult_DBERROR;
				Log.Error("usp_competitionEvent_pointReward Error:{0}", ex2.Message);
			}
		}
	}
}

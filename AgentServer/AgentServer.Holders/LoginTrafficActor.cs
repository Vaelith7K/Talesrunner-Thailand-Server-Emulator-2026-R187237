using System;
using System.Collections.Generic;
using System.Linq;
using AgentServer.Network.Connections;
using AgentServer.Structuring;
using Akka.Actor;
using LocalCommons.Utilities;

namespace AgentServer.Holders
{
	public class LoginTrafficActor : ActorBase
	{
		private long tLastNoticeLoginWaitTime;

		protected override bool Receive(object message)
		{
			long num = Utility.CurrentTimeMilliseconds();
			if (LoginTrafficManager.canAcceptLogin() && LoginTrafficManager.mapWaitLoginUserList.Count > 0)
			{
				KeyValuePair<int, ReLoginUserInfo> keyValuePair = LoginTrafficManager.mapWaitLoginUserList.FirstOrDefault();
				if (keyValuePair.Value.iServerNum == ServerStatus.MyAgentID && ClientConnection.CurrentAccounts.TryGetValue(keyValuePair.Key, out var value))
				{
					LoginTrafficManager.LoginProcess(value.Connection, 1);
				}
				LoginTrafficManager.mapWaitLoginUserList.TryRemove(keyValuePair.Key, out var _);
				LoginTrafficManager.mapWaitLoginUserIDList.TryRemove(keyValuePair.Key, out var _);
			}
			if (num - tLastNoticeLoginWaitTime >= 3000)
			{
				tLastNoticeLoginWaitTime = num;
				int num2 = 1;
				foreach (KeyValuePair<int, ReLoginUserInfo> mapWaitLoginUser in LoginTrafficManager.mapWaitLoginUserList)
				{
					if (mapWaitLoginUser.Value.iServerNum == ServerStatus.MyAgentID && ClientConnection.CurrentAccounts.TryGetValue(mapWaitLoginUser.Key, out var value4))
					{
						if (value4.isLogin && !value4.isWaitLogin)
						{
							continue;
						}
						int loginWaitUserNum = LoginTrafficManager.getLoginWaitUserNum();
						value4.Connection.SendAsync(new ESTIMATED_REMAIN_TIME_FOR_LOGIN_ACK(num2, loginWaitUserNum, 1));
					}
					num2++;
				}
			}
			long result;
			while (LoginTrafficManager.queueLoginTimeList.Count > 0 && LoginTrafficManager.queueLoginTimeList.First() < num - 60000)
			{
				LoginTrafficManager.queueLoginTimeList.TryDequeue(out result);
			}
			while (LoginTrafficManager.queueLogoutTimeList.Count > 0 && LoginTrafficManager.queueLogoutTimeList.First() < num - 60000)
			{
				LoginTrafficManager.queueLogoutTimeList.TryDequeue(out result);
			}
			return true;
		}
	}
}


namespace AgentServer.Holders
{
	/// <summary>
	/// Broadcasts the R188607 closing-minute time bounds once per local day.
	/// It is intentionally separate from the optional LoginTrafficManager queue actor.
	/// </summary>
	public sealed class R188607ScheduleInfoActor : ActorBase
	{
		private DateTime _lastClosingBroadcastDate = DateTime.MinValue;

		protected override bool Receive(object message)
		{
			DateTime now = GameDate.NowGregorian();
			if (now.Hour != 4 || now.Minute != 59 || _lastClosingBroadcastDate.Date == now.Date)
			{
				return true;
			}

			_lastClosingBroadcastDate = now.Date;
			int sent = 0;
			foreach (Account account in ClientConnection.CurrentAccounts.Values)
			{
				ClientConnection connection = account != null ? account.Connection : null;
				if (account == null || !account.isLogin || connection == null ||
					!string.Equals(connection.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase))
				{
					continue;
				}

				LoginTrafficManager.SendR188607ScheduleInfo(connection, 1);
				sent++;
			}

			Serilog.Log.Information(
				"R188607_NEXT_GAMEINFO closing-window broadcast date={Date:yyyy-MM-dd} clients={ClientCount}",
				now.Date, sent);
			return true;
		}
	}

}

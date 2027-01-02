using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using AgentServer.Holders;
using AgentServer.Structuring.Opcode;
using LocalCommons.Network;
using LocalCommons.Utilities;
using Serilog;

namespace AgentServer.Packet.Send
{
	public sealed class SEASON_CHANNEL_SCHEDULE_ACK : NetPacket
	{
		public SEASON_CHANNEL_SCHEDULE_ACK(byte last)
			: this(last, false)
		{
		}

		/// <summary>
		/// R188607 Client reads each schedule row as an Int32 row id first,
		/// followed by three length-prefixed strings. The wire row order is shared by all profiles.
		/// </summary>
		public SEASON_CHANNEL_SCHEDULE_ACK(byte last, bool useR188607WireLayout)
		{
			ns.WriteOP(Opcodes.eServer_SEASON_CHANNEL_SCHEDULE_ACK);
			// Client wire layout: count + (i32 id + str + str + str). Atelier RoomKind extension remains profile-specific.
			// Wire dates are always Gregorian (2026…). GameDate converts BE→CE if DB/OS gave 2569.
			string kinds = ServerSettingHolder.ServerSettings.competitionEventUsingRoomKind;
			if (string.IsNullOrEmpty(kinds))
			{
				kinds = "381,382,383,384,385,386,310,311,312,313,314,369,370,371,372,373,374";
			}
			int activeEventType = ServerSettingHolder.ServerSettings.useCompetitionEvent;
			bool addR188607AtelierKinds = useR188607WireLayout && activeEventType == 34;
			bool autoAddedAtelierKinds = addR188607AtelierKinds && !ContainsAllAtelierRoomKinds(kinds);
			if (addR188607AtelierKinds)
			{
				// The R188607 Client resource atelier_roominfo.txt defines these exact
				// ten Join buttons. Append them to the ServerSetting-backed default list
				// without changing legacy profiles or rewriting a local schedule override.
				kinds = AppendRoomKinds(kinds, AtelierRoomKinds);
			}
			string start = FormatPeriod("CompetitionEventPeriod_StartDateTime", "2026-01-01 00:00:00");
			string end = FormatPeriod("CompetitionEventPeriod_EndDateTime", "2099-12-31 23:59:59");
			// One line per optional override entry: id|start|end|roomKinds.
			// Override row IDs and their purpose remain an independent operator-owned contract.
			List<ScheduleEntry> entries = LoadOverride();
			string scheduleSource = entries == null ? "ServerSetting" : "Logs/Agent/season_schedule.txt";
			if (entries == null)
			{
				entries = new List<ScheduleEntry>
				{
					new ScheduleEntry { Id = 1, Start = start, End = end, Kinds = kinds }
				};
			}
			ns.Write(entries.Count);
			foreach (ScheduleEntry entry in entries)
			{
				// Client parser 0x1407B3180 reads the Int32 row ID before its three strings.
				ns.Write(entry.Id);
				ns.WriteAnsiFixed_intSize(entry.Start);
				if (useR188607WireLayout)
				{
					// R188607 SelectMode splits string #2 by comma and searches for
					// MapImg{RoomKindID} keys. EndDate belongs in string #3.
					ns.WriteAnsiFixed_intSize(BuildR188607MapImageKeys(entry.Kinds));
					ns.WriteAnsiFixed_intSize(entry.End);
				}
				else
				{
					// Keep the established legacy order unchanged for other profiles.
					ns.WriteAnsiFixed_intSize(entry.End);
					ns.WriteAnsiFixed_intSize(entry.Kinds);
				}
			}
			Log.Information(
				"SeasonChannelSchedule profileLayout={ProfileLayout} activeEventType={EventType} source={Source} entries={Count} first={First} autoAddedAtelierKinds={AutoAdded}",
				useR188607WireLayout ? "R188607" : "Legacy",
				activeEventType,
				scheduleSource,
				entries.Count,
				entries.Count > 0 ? entries[0].Id : -1,
				autoAddedAtelierKinds && scheduleSource == "ServerSetting");
			foreach (ScheduleEntry entry in entries)
			{
				Log.Information(
					"SeasonChannelSchedule row id={Id} start={Start} end={End} roomKinds={RoomKinds} containsAtelierRoomKinds={ContainsAtelier}",
					entry.Id, entry.Start, entry.End, entry.Kinds, ContainsAllAtelierRoomKinds(entry.Kinds));
			}
			_ = last;
		}

		/// <summary>
		/// Returns the ID of the first row that this serializer will emit. The R188607
		/// raw381 NextGameInfo header uses this same key to select the corresponding
		/// raw2117 Schedule row in the Client. Keep override/default resolution shared.
		/// </summary>
		public static int GetR188607PrimaryRowId()
		{
			List<ScheduleEntry> entries = LoadOverride();
			return entries != null && entries.Count > 0 ? entries[0].Id : 1;
		}

		private const string AtelierRoomKinds = "392,393,394,395,396,397,398,399,400,402";

		private static string BuildR188607MapImageKeys(string roomKinds)
		{
			List<string> values = new List<string>();
			HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);
			if (string.IsNullOrWhiteSpace(roomKinds))
			{
				return string.Empty;
			}

			foreach (string token in roomKinds.Split(','))
			{
				string value = token.Trim();
				if (value.Length == 0)
				{
					continue;
				}

				string mapImageKey;
				if (value.StartsWith("MapImg", StringComparison.Ordinal))
				{
					mapImageKey = value;
				}
				else if (int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out int roomKindId))
				{
					mapImageKey = "MapImg" + roomKindId.ToString(CultureInfo.InvariantCulture);
				}
				else
				{
					// Preserve nonnumeric operator tokens; do not silently discard data.
					mapImageKey = value;
				}

				if (seen.Add(mapImageKey))
				{
					values.Add(mapImageKey);
				}
			}
			return string.Join(",", values);
		}

		private static string AppendRoomKinds(string current, string additional)
		{
			List<string> values = new List<string>();
			HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);
			if (!string.IsNullOrWhiteSpace(current))
			{
				foreach (string token in current.Split(','))
				{
					string value = token.Trim();
					if (value.Length > 0 && seen.Add(value))
					{
						values.Add(value);
					}
				}
			}
			if (!string.IsNullOrWhiteSpace(additional))
			{
				foreach (string token in additional.Split(','))
				{
					string value = token.Trim();
					if (value.Length > 0 && seen.Add(value))
					{
						values.Add(value);
					}
				}
			}
			return string.Join(",", values);
		}

		private static bool ContainsAllAtelierRoomKinds(string kinds)
		{
			HashSet<string> values = new HashSet<string>(StringComparer.Ordinal);
			if (!string.IsNullOrWhiteSpace(kinds))
			{
				foreach (string token in kinds.Split(','))
				{
					string value = token.Trim();
					if (value.Length > 0)
					{
						values.Add(value);
					}
				}
			}
			foreach (string token in AtelierRoomKinds.Split(','))
			{
				if (!values.Contains(token))
				{
					return false;
				}
			}
			return true;
		}

		private sealed class ScheduleEntry
		{
			public int Id;
			public string Start;
			public string End;
			public string Kinds;
		}

		private static List<ScheduleEntry> LoadOverride()
		{
			try
			{
				string path = Path.Combine("Logs", "Agent", "season_schedule.txt");
				if (!File.Exists(path))
				{
					return null;
				}
				List<ScheduleEntry> list = new List<ScheduleEntry>();
				foreach (string line in File.ReadAllLines(path))
				{
					string text = line.Trim();
					if (text.Length == 0 || text.StartsWith("#"))
					{
						continue;
					}
					string[] parts = text.Split('|');
					if (parts.Length < 4)
					{
						continue;
					}
					int id;
					if (!int.TryParse(parts[0].Trim(), out id))
					{
						continue;
					}
					list.Add(new ScheduleEntry
					{
						Id = id,
						Start = parts[1].Trim(),
						End = parts[2].Trim(),
						Kinds = parts[3].Trim()
					});
				}
				return list.Count > 0 ? list : null;
			}
			catch (Exception ex)
			{
				Log.Warning("SeasonChannelSchedule override failed: {0}", ex.Message);
				return null;
			}
		}

		private static string FormatPeriod(string key, string fallback)
		{
			string raw = fallback;
			try
			{
				foreach (var item in ServerSettingHolder.ServerSettingList)
				{
					if (item != null && string.Equals(item.Key, key, StringComparison.OrdinalIgnoreCase)
						&& !string.IsNullOrWhiteSpace(item.Value))
					{
						raw = item.Value.Trim();
						break;
					}
				}
			}
			catch
			{
			}
			DateTime dt;
			if (GameDate.TryParse(raw, out dt))
			{
				return GameDate.Format(dt);
			}
			return fallback;
		}
	}
}

using System;
using System.Globalization;
using System.IO;
using System.Text;
using AgentServer;

namespace AgentServer.Network
{
	/// <summary>
	/// Narrow, redacted diagnostic trace for versioned R187237/R188607 GuildMatch and Room entry packets.
	/// RX is called after ClientConnection decrypts the frame; TX is called before encryption.
	/// The trace intentionally records no account name, user id, guild id, IP address, or keys.
	/// </summary>
	public static class GuildMatchProtocolTrace
	{
		private const string DirectoryPath = "Logs\\Agent";
		private static string ProfileSuffix
		{
			get
			{
				return string.Equals(Conf.ClientProfileId, "R188607", StringComparison.OrdinalIgnoreCase) ? "r188607" : "r187237";
			}
		}
		private static string FilePath { get { return "Logs\\Agent\\guildmatch_" + ProfileSuffix + "_trace.tsv"; } }
		private const string Header = "timestamp_utc\tdir\tconnection_id\traw_opcode\tlogical_opcode\tframe_len\tbody_len\tsequence_byte\tframe_hex\tbody_hex\ttruncated";
		private const int MaxFrameBytes = 4096;
		private static readonly object Gate = new object();
		private static string BurstFilePath { get { return "Logs\\Agent\\guildmatch_" + ProfileSuffix + "_burst.tsv"; } }
		private const string BurstHeader = "timestamp_utc\tdir\tconnection_id\traw_opcode\tlogical_opcode\tframe_len";
		private static readonly System.Collections.Generic.Dictionary<string, Tuple<DateTime, int>> BurstWindows =
			new System.Collections.Generic.Dictionary<string, Tuple<DateTime, int>>(StringComparer.Ordinal);

		public static void Rx(ushort rawOpcode, ushort logicalOpcode, byte[] decryptedFrame, string connectionId)
		{
			WriteBurst("C->S", rawOpcode, logicalOpcode, decryptedFrame, connectionId, rawOpcode == 1642 || rawOpcode == 1378);
			if (rawOpcode == 80 || rawOpcode == 1642 || rawOpcode == 1306 || rawOpcode == 1459 || rawOpcode == 1469 || rawOpcode == 295 || rawOpcode == 217 || rawOpcode == 448 || rawOpcode == 920 || rawOpcode == 1151
				|| rawOpcode == 824 || rawOpcode == 561 || rawOpcode == 1378 || rawOpcode == 191 || rawOpcode == 1253 || rawOpcode == 213 || rawOpcode == 846 || rawOpcode == 869 || rawOpcode == 1521 || rawOpcode == 1583 || rawOpcode == 1976)
			{
				// Room envelopes, guild-name search, enter-room strings, and party/rank requests
				// are metadata-only; do not persist their payloads or identifiers.
				bool captureBody = rawOpcode != 295 && rawOpcode != 448 && rawOpcode != 824 && rawOpcode != 561
					&& rawOpcode != 1253 && rawOpcode != 213 && rawOpcode != 846 && rawOpcode != 869
					&& rawOpcode != 1521 && rawOpcode != 1583 && rawOpcode != 1976;
				Write("C->S", rawOpcode, logicalOpcode, decryptedFrame, connectionId, captureBody, true);
			}
		}

		public static void Tx(ushort logicalOpcode, ushort rawOpcode, byte[] plaintextFrame, string connectionId)
		{
			WriteBurst("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, false);
			if (rawOpcode == 646 || rawOpcode == 1518 || rawOpcode == 190 || rawOpcode == 1991 || rawOpcode == 1694 || rawOpcode == 1447)
			{
				// Server-time and GuildInfo ACK bodies are part of the narrow diagnostic allowlist.
				Write("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, true, rawOpcode != 190);
				return;
			}
			if (rawOpcode == 420 || rawOpcode == 280 || rawOpcode == 1781 || rawOpcode == 1771 || rawOpcode == 883 || rawOpcode == 385)
			{
				// Rank and match-list ACKs can contain guild/player names; retain metadata only.
				Write("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, false, true);
				return;
			}

			// Room-inner RMI1 payloads contain opcode + their declared body only;
			// they do not carry the outer packet sequence byte.
			if (rawOpcode == 669 || rawOpcode == 785 || rawOpcode == 823 || rawOpcode == 395 || rawOpcode == 1469 || rawOpcode == 1165)
			{
				Write("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, false, false);
				return;
			}

			// Outer room-entry packets retain the outer sequence byte, except the
			// opcode-only DATA_RECV_BEGIN_ACK (1567).
			if (rawOpcode == 1567)
			{
				Write("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, false, false);
				return;
			}
			if (rawOpcode == 1409 || rawOpcode == 605 || rawOpcode == 1272)
			{
				Write("S->C", rawOpcode, logicalOpcode, plaintextFrame, connectionId, false, true);
			}
		}


		// Capture a short metadata-only window after GET_GUILD_INFO_REQ. This exposes
		// missing/unexpected packet order without recording any packet payload.
		private static void WriteBurst(string direction, ushort rawOpcode, ushort logicalOpcode,
			byte[] frame, string connectionId, bool beginWindow)
		{
			if (!Conf.ProtocolDebug || string.IsNullOrEmpty(connectionId) || frame == null || frame.Length < 2)
			{
				return;
			}
			DateTime now = DateTime.UtcNow;
			bool include;
			lock (Gate)
			{
				if (beginWindow)
				{
					BurstWindows[connectionId] = Tuple.Create(now, 0);
				}
				if (!BurstWindows.TryGetValue(connectionId, out Tuple<DateTime, int> state))
				{
					return;
				}
				if ((now - state.Item1).TotalSeconds > 8 || state.Item2 >= 64)
				{
					BurstWindows.Remove(connectionId);
					return;
				}
				BurstWindows[connectionId] = Tuple.Create(state.Item1, state.Item2 + 1);
				include = true;
			}
			if (!include) return;
			string row = string.Join("\t", new string[] {
				now.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture),
				direction,
				connectionId,
				rawOpcode.ToString(CultureInfo.InvariantCulture),
				logicalOpcode.ToString(CultureInfo.InvariantCulture),
				frame.Length.ToString(CultureInfo.InvariantCulture)
			});
			try
			{
				lock (Gate)
				{
					Directory.CreateDirectory(DirectoryPath);
					if (!File.Exists(BurstFilePath))
					{
						File.WriteAllText(BurstFilePath, BurstHeader + Environment.NewLine, Encoding.UTF8);
					}
					File.AppendAllText(BurstFilePath, row + Environment.NewLine, Encoding.UTF8);
				}
			}
			catch { /* diagnostics must never affect packet processing */ }
		}


		private static string EventFilePath { get { return "Logs\\Agent\\guildmatch_" + ProfileSuffix + "_events.tsv"; } }
		private const string EventHeader = "timestamp_utc\tconnection_id\tevent\traw_opcode\tbody_len\tdetail";

		// Handler milestones are separate from packet frames. Details are fixed labels or numeric
		// mode values only; never pass account data, names, identifiers, or arbitrary packet text.
		public static void Event(string connectionId, string eventName, ushort rawOpcode, int bodyLength, string detail)
		{
			if (!Conf.ProtocolDebug || (rawOpcode != 1642 && rawOpcode != 1306 && rawOpcode != 1266 && rawOpcode != 1348 && rawOpcode != 1459 && rawOpcode != 1885 && rawOpcode != 1469 && rawOpcode != 295 && rawOpcode != 217 && rawOpcode != 448 && rawOpcode != 824 && rawOpcode != 561 && rawOpcode != 1378 && rawOpcode != 191 && rawOpcode != 1326 && rawOpcode != 1909 && rawOpcode != 1253 && rawOpcode != 213 && rawOpcode != 846 && rawOpcode != 869 && rawOpcode != 1521 && rawOpcode != 1583 && rawOpcode != 1976)
				|| CaptureRedactionPolicy.IsSensitive(rawOpcode, rawOpcode))
			{
				return;
			}
			string safeEvent = string.IsNullOrEmpty(eventName) ? "unknown" : eventName.Replace("\t", "_").Replace("\r", "_").Replace("\n", "_");
			string safeDetail = string.IsNullOrEmpty(detail) ? "-" : detail.Replace("\t", "_").Replace("\r", "_").Replace("\n", "_");
			string row = string.Join("\t", new string[] {
				DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture),
				string.IsNullOrEmpty(connectionId) ? "unknown" : connectionId,
				safeEvent,
				rawOpcode.ToString(CultureInfo.InvariantCulture),
				Math.Max(0, bodyLength).ToString(CultureInfo.InvariantCulture),
				safeDetail
			});
			try
			{
				lock (Gate)
				{
					Directory.CreateDirectory(DirectoryPath);
					if (!File.Exists(EventFilePath)) File.WriteAllText(EventFilePath, EventHeader + Environment.NewLine, Encoding.UTF8);
					File.AppendAllText(EventFilePath, row + Environment.NewLine, Encoding.UTF8);
				}
			}
			catch { /* diagnostics must never affect packet processing */ }
		}

		private static void Write(string direction, ushort rawOpcode, ushort logicalOpcode, byte[] frame, string connectionId, bool captureBody = true, bool hasSequenceByte = true)
		{
			if (!Conf.ProtocolDebug || frame == null || frame.Length < (hasSequenceByte ? 3 : 2) || CaptureRedactionPolicy.IsSensitive(rawOpcode, logicalOpcode))
			{
				return;
			}

			// The explicit GuildMatch wire allowlist is non-auth protocol; still fail closed if either numeric basis collides with a sensitive legacy opcode.
			// Frame layout at this call site: 2-byte little-endian opcode, payload, trailing sequence byte.
			int bodyLength = frame.Length - 2 - (hasSequenceByte ? 1 : 0);
			string sequence = hasSequenceByte ? frame[frame.Length - 1].ToString(CultureInfo.InvariantCulture) : "-";
			int capturedLength = Math.Min(frame.Length, MaxFrameBytes);
			string frameHex = captureBody
				? BitConverter.ToString(frame, 0, capturedLength)
				: "REDACTED_ROOM_PASSWORD_OR_CREATE_BODY";
			string bodyHex = !captureBody
				? "REDACTED_ROOM_PASSWORD_OR_CREATE_BODY"
				: (bodyLength == 0 ? "" : BitConverter.ToString(frame, 2, Math.Min(bodyLength, Math.Max(0, capturedLength - (hasSequenceByte ? 3 : 2)))));
			bool truncated = frame.Length > MaxFrameBytes;
			string row = string.Join("\t", new string[]
			{
				DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture),
				direction,
				string.IsNullOrEmpty(connectionId) ? "unknown" : connectionId,
				rawOpcode.ToString(CultureInfo.InvariantCulture),
				logicalOpcode.ToString(CultureInfo.InvariantCulture),
				frame.Length.ToString(CultureInfo.InvariantCulture),
				bodyLength.ToString(CultureInfo.InvariantCulture),
				sequence.ToString(CultureInfo.InvariantCulture),
				frameHex,
				bodyHex,
				truncated ? "yes" : "no"
			});

			try
			{
				lock (Gate)
				{
					Directory.CreateDirectory(DirectoryPath);
					if (!File.Exists(FilePath))
					{
						File.WriteAllText(FilePath, Header + Environment.NewLine, Encoding.UTF8);
					}
					File.AppendAllText(FilePath, row + Environment.NewLine, Encoding.UTF8);
				}
			}
			catch
			{
				// Diagnostics must never affect packet dispatch or disconnect the client.
			}
		}
	}
}

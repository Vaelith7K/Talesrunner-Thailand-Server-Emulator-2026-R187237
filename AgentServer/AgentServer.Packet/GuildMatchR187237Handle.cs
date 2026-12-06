using System;
using AgentServer.Network;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// Raw-wire entry points for R187237 GuildMatch packets that do not share
	/// the legacy outer-opcode namespace. ACK payloads are intentionally not
	/// synthesized until their field meanings and client expectations are verified.
	/// </summary>
	public static class GuildMatchR187237Handle
	{
		public static void Handle_GetGuildInfoRequest(ClientConnection client, byte[] packet)
		{
			int bodyBytes = GetBodyLength(packet);
			if (bodyBytes != 0)
			{
				Log.Warning(
					"R187237 GuildMatch GET_GUILD_INFO_REQ raw=1642 malformedBodyBytes={0} body={1} user={2} guild={3}",
					bodyBytes,
					GetBodyHex(packet),
					GetUserNum(client),
					GetGuildNum(client));
				GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1642_MALFORMED_BODY", 1642, bodyBytes, "request_rejected");
				return;
			}

			Log.Warning(
				"R187237 GuildMatch GET_GUILD_INFO_REQ raw=1642 user={0} guild={1} bodyBytes=0; no ACK sent because the 646/1518 payload contract is not yet verified",
				GetUserNum(client),
				GetGuildNum(client));
			GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1642_HANDLER_REACHED", 1642, bodyBytes, "ack_suppressed_unverified_646_1518_contract");
		}

		public static void Handle_Protocol(ClientConnection client, byte[] packet)
		{
			int bodyBytes = GetBodyLength(packet);
			string bodyWords = bodyBytes == 8 ? GetBodyWordsLE16(packet) : "unavailable";
			string mode = bodyBytes == 8 ? GetProtocolModeName(packet) : "unavailable";
			Log.Warning(
				"R187237 GuildMatch PROTOCOL raw=1306 user={0} guild={1} bodyBytes={2} expectedBodyBytes=8 mode={3} bodyWordsLE16={4} body={5}; legacy TalesKnight dispatch bypassed",
				GetUserNum(client),
				GetGuildNum(client),
				bodyBytes,
				mode,
				bodyWords,
				GetBodyHex(packet));
			string modeValue = bodyBytes == 8 ? GetProtocolModeValue(packet).ToString(System.Globalization.CultureInfo.InvariantCulture) : "invalid";
			GuildMatchProtocolTrace.Event(client != null ? client.ConnectionId : null, "1306_HANDLER_REACHED", 1306, bodyBytes, "mode=" + modeValue + ";dispatch=diagnostic_only");
		}

		private static int GetUserNum(ClientConnection client)
		{
			return client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0;
		}

		private static int GetGuildNum(ClientConnection client)
		{
			return client != null && client.CurrentAccount != null ? client.CurrentAccount.GuildNum : 0;
		}

		private static int GetBodyLength(byte[] packet)
		{
			return packet == null || packet.Length < 3 ? 0 : packet.Length - 3;
		}

		private static string GetBodyHex(byte[] packet)
		{
			int length = GetBodyLength(packet);
			return length == 0 ? "<empty>" : BitConverter.ToString(packet, 2, length);
		}

		// CSV descriptor b8 defines one 8-byte value. User-confirmed values:
		// 4 = Warzone, 9 = Friendly War. Decode the complete LE64 scalar.
		private static ulong GetProtocolModeValue(byte[] packet)
		{
			ulong value = 0;
			for (int i = 0; i < 8; i++)
			{
				value |= (ulong)packet[2 + i] << (8 * i);
			}
			return value;
		}

		private static string GetProtocolModeName(byte[] packet)
		{
			ulong mode = GetProtocolModeValue(packet);
			switch (mode)
			{
				case 4:
					return "Warzone";
				case 9:
					return "FriendlyWar";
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

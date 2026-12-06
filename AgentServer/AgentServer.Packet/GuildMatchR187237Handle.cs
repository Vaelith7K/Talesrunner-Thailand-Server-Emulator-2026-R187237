using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// Raw-wire entry points for R187237 GuildMatch packets that do not share
	/// the legacy outer-opcode namespace. Do not synthesize ACK bodies until
	/// their field meanings and client expectations are established.
	/// </summary>
	public static class GuildMatchR187237Handle
	{
		public static void Handle_GetGuildInfoRequest(ClientConnection client, byte[] packet)
		{
			Log.Warning(
				"R187237 GuildMatch GET_GUILD_INFO_REQ raw=1642 user={0} guild={1} bodyBytes={2} body={3}; no ACK sent because the 646/1518 payload contract is not yet verified",
				client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0,
				client != null && client.CurrentAccount != null ? client.CurrentAccount.GuildNum : 0,
				GetBodyLength(packet),
				GetBodyHex(packet));
		}

		public static void Handle_Protocol(ClientConnection client, byte[] packet)
		{
			Log.Warning(
				"R187237 GuildMatch PROTOCOL raw=1306 user={0} guild={1} bodyBytes={2} body={3}; legacy TalesKnight dispatch bypassed",
				client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0,
				client != null && client.CurrentAccount != null ? client.CurrentAccount.GuildNum : 0,
				GetBodyLength(packet),
				GetBodyHex(packet));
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
	}
}

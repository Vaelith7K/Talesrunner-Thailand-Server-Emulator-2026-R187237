using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// R188181 raw-wire GUILDMATCH_GET_GUILD_INFO_ACK.
	/// CSV body descriptor is b4 b4: match type followed by failed reason.
	/// </summary>
	public sealed class GuildMatchGetGuildInfoAck : NetPacket
	{
		public GuildMatchGetGuildInfoAck(int matchType, int failedReason, byte last)
		{
			ns.WriteOP((short)646);
			ns.Write(matchType);
			ns.Write(failedReason);
			ns.Write(last);
		}
	}
}

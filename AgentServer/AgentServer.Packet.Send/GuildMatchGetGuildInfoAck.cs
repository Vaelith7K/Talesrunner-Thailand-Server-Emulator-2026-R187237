using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// R187237 raw-wire GUILDMATCH_GET_GUILD_INFO_ACK. The two int32 fields are
	/// serialized per the current provisional mapping; client-side semantics remain unverified.
	/// CSV body descriptor is b4 b4: match type followed by failed reason.
	/// </summary>
	public sealed class GuildMatchGetGuildInfoAck : NetPacket
	{
		public GuildMatchGetGuildInfoAck(int matchType, int failedReason, byte last)
		{
			ushort ackOpcode = string.Equals(global::AgentServer.Conf.ClientProfileId, "R188607", System.StringComparison.OrdinalIgnoreCase) ? (ushort)1447 : (ushort)646;
				ns.WriteOP((short)ackOpcode);
			ns.Write(matchType);
			ns.Write(failedReason);
			ns.Write(last);
		}
	}
}

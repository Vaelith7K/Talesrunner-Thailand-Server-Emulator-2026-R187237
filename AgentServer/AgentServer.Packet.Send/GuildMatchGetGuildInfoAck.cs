using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// Profile-selected raw-wire GUILDMATCH_GET_GUILD_INFO_ACK. The caller supplies the
	/// selected profile's wire opcode; the two int32 fields remain provisional and client-side semantics unverified.
	/// CSV body descriptor is b4 b4: match type followed by failed reason.
	/// </summary>
	public sealed class GuildMatchGetGuildInfoAck : NetPacket
	{
		public GuildMatchGetGuildInfoAck(ushort ackOpcode, int matchType, int failedReason, byte last)
		{
			ns.WriteOP((short)ackOpcode);
			ns.Write(matchType);
			ns.Write(failedReason);
			ns.Write(last);
		}
	}
}

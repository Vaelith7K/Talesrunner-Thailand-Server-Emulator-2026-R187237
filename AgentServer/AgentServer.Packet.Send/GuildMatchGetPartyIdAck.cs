using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// R187237 raw-wire GUILDMATCH_GET_PARTY_ID_ACK (1991).
	/// CSV body contract is exactly b8: room ID followed by the success value.
	/// </summary>
	public sealed class GuildMatchGetPartyIdAck : NetPacket
	{
		public GuildMatchGetPartyIdAck(int guildMatchRoomId, int result, byte last)
		{
			ns.WriteOP((short)1991);
			ns.Write(guildMatchRoomId);
			ns.Write(result);
			ns.Write(last);
		}
	}
}
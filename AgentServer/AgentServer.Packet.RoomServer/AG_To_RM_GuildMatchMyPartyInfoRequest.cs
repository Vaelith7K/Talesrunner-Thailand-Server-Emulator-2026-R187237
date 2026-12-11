using LocalCommons.Network;

namespace AgentServer.Packet.RoomServer
{
	/// <summary>
	/// Private AgentServer-to-RoomServer bridge for the Client's outer GuildMatch
	/// MY_PARTYINFO_REQ (wire 920). 0x7FF8 is an internal control opcode, not a
	/// Client packet and is handled only by RoomServer.AgentServer.
	/// </summary>
	public sealed class AG_To_RM_GuildMatchMyPartyInfoRequest : NetPacket
	{
		public AG_To_RM_GuildMatchMyPartyInfoRequest(int session, int roomId, byte last)
		{
			ns.Write((short)0x7FF8);
			ns.Write(session);
			ns.Write(roomId);
			ns.Write(last);
		}
	}
}

using LocalCommons.Network;
using RoomServer.Structuring.Guild;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	/// <summary>R187237 inner wire 74: successful/failed OTHER_PARTYINFO response.</summary>
	public sealed class GameRoom_GuildMatchOtherPartyInfoAck : NetPacket
	{
		public GameRoom_GuildMatchOtherPartyInfoAck(GuildMatchPartyInfoSnapshot partyInfo, byte last)
		{
			WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_OTHER_PARTYINFO_ACK);
			bool success = partyInfo != null;
			ns.Write(success);
			if (success)
			{
				R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);
			}
			_ = last;
		}
	}
}

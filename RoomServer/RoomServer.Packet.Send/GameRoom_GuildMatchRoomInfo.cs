using LocalCommons.Network;
using RoomServer.Structuring;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class GameRoom_GuildMatchRoomInfo : NetPacket
	{
		public GameRoom_GuildMatchRoomInfo(Account User, byte last)
		{
			// R187237 CSV contract for eRoom_GUILDMATCH_MY_PARTYINFO_ACK (wire 669)
			// is exactly b1. The former R186632 multi-field body is not valid here.
			WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_MY_PARTYINFO_ACK);
			ns.Write((byte)1);
			_ = User;
			_ = last;
		}
	}
}

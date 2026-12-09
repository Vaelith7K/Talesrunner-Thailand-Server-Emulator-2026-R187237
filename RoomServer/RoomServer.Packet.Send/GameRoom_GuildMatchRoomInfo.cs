using LocalCommons.Network;
using RoomServer.Structuring;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class GameRoom_GuildMatchRoomInfo : NetPacket
	{
		public GameRoom_GuildMatchRoomInfo(NormalRoom room, byte last)
		{
			// R187237 raw inner 669 and outer 1233 share the same conditional
			// client parser: b1 success, followed by the complete party-info body.
			WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_MY_PARTYINFO_ACK);
			ns.Write((byte)1);
			R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, room);
			_ = last;
		}
	}
}

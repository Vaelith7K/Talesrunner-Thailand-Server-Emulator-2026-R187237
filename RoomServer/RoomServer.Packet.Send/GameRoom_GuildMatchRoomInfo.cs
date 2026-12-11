using RoomServer.Structuring.Guild;
using LocalCommons.Network;
using RoomServer.Structuring;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class GameRoom_GuildMatchRoomInfo : NetPacket
	{
		public GameRoom_GuildMatchRoomInfo(NormalRoom room, byte last)
			: this(GuildMatchPartyInfoSnapshot.FromRoom(room), last)
		{
		}

		public GameRoom_GuildMatchRoomInfo(GuildMatchPartyInfoSnapshot partyInfo, byte last)
		{
			// R187237 raw inner 669 uses a leading success flag and the shared body.
			WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GUILDMATCH_MY_PARTYINFO_ACK);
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

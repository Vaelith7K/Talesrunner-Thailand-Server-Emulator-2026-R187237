using LocalCommons.Network;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class SetWeddingItemACK : NetPacket
	{
		public SetWeddingItemACK(byte last)
		{
			WriteRoomOpcode((ushort)RoomOpcodes.eRoom_WEDDING_CHANGE_AGREE_STATE_ACK);
			ns.Write((byte)0);
			_ = last;
		}
	}
}

using LocalCommons.Network;
using RoomServer.Structuring;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class GameRoom_GameResult2 : NetPacket
	{
		public GameRoom_GameResult2(Account User, byte[] result)
		{
			// GenResult builds a complete Room-inner payload. Re-emit its logical opcode
			// through the marked Room path, then preserve the body byte-for-byte.
			WriteRoomOpcode((ushort)RoomOpcodes.eRoom_GAME_RESULT_RANK, nameof(RoomOpcodes.eRoom_GAME_RESULT_RANK));
			if (result.Length > 2)
			{
				ns.Write(result, 2, result.Length - 2);
			}
		}
	}
}

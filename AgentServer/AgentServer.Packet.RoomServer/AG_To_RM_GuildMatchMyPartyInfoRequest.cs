using LocalCommons.Network;
using NetMsg.Room;

namespace AgentServer.Packet.RoomServer
{
	/// <summary>
	/// Internal control request tunneled through the existing AG_TO_RM_TO_User_OnlyMe
	/// envelope. Session -1 is reserved as a non-user sentinel; payload contains the
	/// authenticated session and original Client sequence byte.
	/// </summary>
	public sealed class AG_To_RM_GuildMatchMyPartyInfoRequest : NetPacket
	{
		public AG_To_RM_GuildMatchMyPartyInfoRequest(int session, int roomId, byte last)
		{
			PacketWriter payloadWriter = PacketWriter.CreateInstance(5, LittleEndian: true);
			payloadWriter.Write(session);
			payloadWriter.Write(last);
			byte[] payload = payloadWriter.ToArray();

			ns.WriteOP(RMProtocol.AG_TO_RM_TO_User_OnlyMe);
			ns.Write(-1);
			ns.Write(roomId);
			ns.Write((ushort)payload.Length);
			ns.Write(payload, 0, payload.Length);
		}
	}
}

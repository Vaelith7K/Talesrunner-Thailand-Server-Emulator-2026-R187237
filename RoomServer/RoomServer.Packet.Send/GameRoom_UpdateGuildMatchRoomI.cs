using LocalCommons.Network;
using RoomServer.Structuring;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class GameRoom_UpdateGuildMatchRoomInfo : NetPacket
	{
		public GameRoom_UpdateGuildMatchRoomInfo(NormalRoom room, byte last)
		{
			// Outer eServer_GUILDMATCH_MY_PARTYINFO_ACK (logical 952 / raw 1233).
			ns.WriteOP(Opcodes.eServer_GUILDMATCH_MY_PARTYINFO_ACK);
			ns.Write((byte)1);
			R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, room);
			_ = last;
		}
	}

	/// <summary>
	/// Shared conditional body consumed by the R187237 client parser for both
	/// eRoom_GUILDMATCH_MY_PARTYINFO_ACK (raw 669) and
	/// eServer_GUILDMATCH_MY_PARTYINFO_ACK (raw 1233).
	/// The caller writes the namespace-specific opcode and leading success byte.
	/// </summary>
	internal static class R187237GuildMatchPartyInfoBodySerializer
	{
		public static void WriteBody(PacketWriter writer, NormalRoom room)
		{
			writer.Write(2);
			Account master = room.PlayerList().Find((Account player) => player.RoomPos == room.RoomMasterIndex);
			writer.WriteAnsiFixed_intSize(master.NickName);
			writer.Write(room.GuildMatchRoomID);
			writer.Write(1);
			writer.WriteAnsiFixed_intSize(room.Name);
			writer.Write(room.GuildInfo.guildNum);
			writer.WriteAnsiFixed_intSize(room.GuildInfo.guildName);
			writer.Write(0);
			writer.Write(room.ID);
			writer.Write(1);
			writer.Write(0);
			writer.Write((short)(-1));
			writer.Write((short)0);
			writer.Write((short)room.GuildInfo.level);
			writer.Write(0);
			writer.Write(-1);
		}
	}
}

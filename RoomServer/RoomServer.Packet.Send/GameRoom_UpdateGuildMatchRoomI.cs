using RoomServer.Structuring.Guild;
using LocalCommons.Network;
using RoomServer.Structuring;
using RoomServer.Structuring.Opcode;

namespace RoomServer.Packet.Send
{
	public sealed class GameRoom_UpdateGuildMatchRoomInfo : NetPacket
	{
		public GameRoom_UpdateGuildMatchRoomInfo(NormalRoom room, byte last)
			: this(GuildMatchPartyInfoSnapshot.FromRoom(room), last)
		{
		}

		public GameRoom_UpdateGuildMatchRoomInfo(GuildMatchPartyInfoSnapshot partyInfo, byte last)
		{
			// Outer eServer_GUILDMATCH_MY_PARTYINFO_ACK (logical 952 / raw 1233).
			ns.WriteOP(Opcodes.eServer_GUILDMATCH_MY_PARTYINFO_ACK);
			bool success = partyInfo != null;
			ns.Write(success);
			if (success)
			{
				R187237GuildMatchPartyInfoBodySerializer.WriteBody(ns, partyInfo);
			}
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
			WriteBody(writer, GuildMatchPartyInfoSnapshot.FromRoom(room));
		}

		public static void WriteBody(PacketWriter writer, GuildMatchPartyInfoSnapshot partyInfo)
		{
			if (partyInfo == null)
			{
				throw new System.ArgumentNullException(nameof(partyInfo));
			}
			writer.Write(2);
			writer.WriteAnsiFixed_intSize(partyInfo.MasterNickName);
			writer.Write(partyInfo.GuildMatchRoomID);
			writer.Write(1);
			writer.WriteAnsiFixed_intSize(partyInfo.RoomName);
			writer.Write(partyInfo.GuildNum);
			writer.WriteAnsiFixed_intSize(partyInfo.GuildName);
			writer.Write(0);
			writer.Write(partyInfo.RoomID);
			writer.Write(1);
			writer.Write(0);
			writer.Write((short)(-1));
			writer.Write((short)0);
			writer.Write((short)partyInfo.GuildLevel);
			writer.Write(0);
			writer.Write(-1);
		}
	}
}

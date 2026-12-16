using RoomServer.Structuring;

namespace RoomServer.Structuring.Guild
{
	/// <summary>
	/// Stable copy of a GuildMatch party's public room identity. A paired RoomKind81
	/// retains this when the rival's original RoomKind79 room is emptied and removed.
	/// </summary>
	public sealed class GuildMatchPartyInfoSnapshot
	{
		public int GuildMatchRoomID { get; set; }
		public string MasterNickName { get; set; }
		public string RoomName { get; set; }
		public int GuildNum { get; set; }
		public string GuildName { get; set; }
		public int RoomID { get; set; }
		public int GuildLevel { get; set; }

		public static GuildMatchPartyInfoSnapshot FromRoom(NormalRoom room)
		{
			if (room == null || room.GuildInfo == null || room.GuildMatchRoomID <= 0 ||
				room.ID <= 0 || string.IsNullOrWhiteSpace(room.Name) ||
				room.GuildInfo.guildNum <= 0 || string.IsNullOrWhiteSpace(room.GuildInfo.guildName))
			{
				return null;
			}
			Account master = room.PlayerList().Find((Account player) => player.RoomPos == room.RoomMasterIndex);
			if (master == null || string.IsNullOrWhiteSpace(master.NickName))
			{
				return null;
			}
			return new GuildMatchPartyInfoSnapshot
			{
				GuildMatchRoomID = room.GuildMatchRoomID,
				MasterNickName = master.NickName,
				RoomName = room.Name,
				GuildNum = room.GuildInfo.guildNum,
				GuildName = room.GuildInfo.guildName,
				RoomID = room.ID,
				GuildLevel = room.GuildInfo.level
			};
		}
	}
}

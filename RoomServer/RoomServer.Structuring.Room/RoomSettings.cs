using RoomServer.Structuring.Farm;

namespace RoomServer.Structuring.Room
{
	public class RoomSettings
	{
		public string Name;

		public string Password;

		public int IsTeamPlay;

		public int ItemType;

		public bool IsStepOn;

		public int MapNum = 1;

		public int RoomKindID;

		/// <summary>Agent-reserved GuildMatchRoomID shared with the Client's pre-room ACK1991 PartyID.</summary>
		public int GuildMatchRoomID;

		public RoomKindInfo roomkindinfo;

		public int FarmIndex;

		public FarmRoomInfo FarmRoomInfo;
	}
}

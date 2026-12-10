using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;

namespace AgentServer.Structuring
{
	public static class Rooms
	{
		public static ConcurrentDictionary<int, NormalRoom> RoomList = new ConcurrentDictionary<int, NormalRoom>();

		// Partition the positive Int32 room-ID space by the AgentID assigned by
		// RoomServer. This prevents two AgentServer processes connected to the same
		// RoomServer from independently allocating the same GuildMatchRoomID.
		private const int GuildMatchSequenceBits = 20;
		private const int GuildMatchSequenceMask = (1 << GuildMatchSequenceBits) - 1;
		private const int MaxGuildMatchAgentID = (1 << (31 - GuildMatchSequenceBits)) - 1;
		private static int GuildMatchRoomSequence;
		public static int GuildMatchRoomID;

		public static int AllocateGuildMatchRoomID()
		{
			int agentId = ServerStatus.MyAgentID;
			if (agentId <= 0 || agentId > MaxGuildMatchAgentID)
			{
				throw new System.InvalidOperationException("GuildMatchRoomID requires a valid RoomServer-assigned AgentID.");
			}
			int sequence = Interlocked.Increment(ref GuildMatchRoomSequence);
			if (sequence <= 0 || sequence > GuildMatchSequenceMask)
			{
				throw new System.InvalidOperationException("GuildMatchRoomID reservation sequence exhausted for this AgentID.");
			}
			int id = (agentId << GuildMatchSequenceBits) | sequence;
			if (id <= 0)
			{
				throw new System.InvalidOperationException("GuildMatchRoomID reservation space exhausted.");
			}
			ObserveGuildMatchRoomID(id);
			return id;
		}

		public static void ObserveGuildMatchRoomID(int id)
		{
			if (id <= 0) return;
			int current;
			do
			{
				current = Volatile.Read(ref GuildMatchRoomID);
				if (current >= id) return;
			}
			while (Interlocked.CompareExchange(ref GuildMatchRoomID, id, current) != current);
		}

		public static ConcurrentDictionary<int, NormalRoom> PublicFarmRoom { get; } = new ConcurrentDictionary<int, NormalRoom>();


		public static void AddRoom(int roomsession, NormalRoom room)
		{
			RoomList.TryAdd(roomsession, room);
		}

		public static void AddOrUpdateRoom(int roomsession, NormalRoom room)
		{
			RoomList.AddOrUpdate(roomsession, room, delegate(int k, NormalRoom v)
			{
				v = room;
				return v;
			});
		}

		public static void AddOrUpdatePublicFarmRoom(int roomsession, NormalRoom room)
		{
			PublicFarmRoom.AddOrUpdate(roomsession, room, delegate(int k, NormalRoom v)
			{
				v = room;
				return v;
			});
		}

		public static bool ExistRoom(int roomsession)
		{
			return RoomList.ContainsKey(roomsession);
		}

		public static NormalRoom GetRoom(int roomsession)
		{
			if (RoomList.TryGetValue(roomsession, out var value))
			{
				return value;
			}
			return null;
		}

		public static NormalRoom GetRoomForGuild(int guildmatchroomid)
		{
			return RoomList.Values.FirstOrDefault((NormalRoom f) => f.GuildMatchRoomID == guildmatchroomid);
		}

		public static bool CheckRoomServer()
		{
			return RoomServer.RoomServerList.Count > 0;
		}

		public static void RemoveRoom(int roomsession)
		{
			RoomList.TryRemove(roomsession, out var _);
		}

		public static void RemoveRoomFromServer(int rmserverid)
		{
			NormalRoom value;
			foreach (KeyValuePair<int, NormalRoom> item in RoomList.Where((KeyValuePair<int, NormalRoom> a) => a.Value.RoomServerID == rmserverid))
			{
				RoomList.TryRemove(item.Key, out value);
			}
			foreach (KeyValuePair<int, NormalRoom> item2 in PublicFarmRoom.Where((KeyValuePair<int, NormalRoom> w) => w.Value.RoomServerID == rmserverid))
			{
				PublicFarmRoom.TryRemove(item2.Key, out value);
			}
		}
	}
}

using System;
using AgentServer;
using AgentServer.Network.Connections;
using AgentServer.Packet.Send;
using MySql.Data.MySqlClient;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 My Atelier CollectionGroup 23 read (ItemCollection raw2169 / inner2).
	/// Client resource maps Group 23 to CollectionType 187. Do not pass the group
	/// number directly to essenitem_collectionrenewal_itemlist.fdType.
	/// </summary>
	public static class MyAtelierGroup23R188607Handle
	{
		private const ushort RawOuterOpcode = 2169;
		private const int RequestInner = 2;
		private const int CollectionGroup = 23;
		private const int CollectionType = 187;
		private const byte RequestFlag = 0;
		private const int ExpectedPacketBytes = 12; // opcode + inner + group + flag + sequence

		public static bool Handles(ushort rawOpcode, byte[] packet)
		{
			return rawOpcode == RawOuterOpcode
				&& packet != null
				&& packet.Length == ExpectedPacketBytes
				&& ReadUInt16LE(packet, 0) == RawOuterOpcode
				&& ReadInt32LE(packet, 2) == RequestInner
				&& ReadInt32LE(packet, 6) == CollectionGroup
				&& packet[10] == RequestFlag;
		}

		public static bool HandleProtocol(ClientConnection client, byte[] packet, byte last)
		{
			if (client == null || client.CurrentAccount == null || client.Profile == null
				|| !string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase)
				|| packet == null || !Handles(RawOuterOpcode, packet))
			{
				return false;
			}

			int userNum = client.CurrentAccount.UserNum;
			int itemCount = CountOwnedCollectionType(userNum, CollectionType);
			Log.Information(
				"R188607 My Atelier collection read connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=2169 logical=2177 inner=2 collectionGroup=23 mappedCollectionType=187 ownedItemCount={OwnedItemCount} ackInner=5 ackQueued=true dataSource=essenitem_collectionrenewal_itemlist.fdType",
				client.ConnectionId, client.session, userNum, itemCount);

			// Preserve the existing ItemCollection theme-value ACK wire layout (inner 5).
			// The only correction is the Client-resource-proven Group 23 -> Type 187 lookup.
			client.SendAsync(new PackedItemCollectionValueAck(itemCount, last));
			return true;
		}

		private static int CountOwnedCollectionType(int userNum, int collectionType)
		{
			try
			{
				using (MySqlConnection connection = new MySqlConnection(Conf.Connstr))
				{
					connection.Open();
					using (MySqlCommand command = new MySqlCommand(
						"SELECT COUNT(*) FROM essenitem_collectionrenewal_itemlist i INNER JOIN tblavataruser u ON u.fdItemDescNum = i.fdItemNum WHERE u.fdUserNum = @u AND i.fdType = @t AND i.fdUse = 1",
						connection))
					{
						command.Parameters.AddWithValue("@u", userNum);
						command.Parameters.AddWithValue("@t", collectionType);
						object value = command.ExecuteScalar();
						return value == null || value == DBNull.Value ? 0 : Convert.ToInt32(value);
					}
				}
			}
			catch (Exception ex)
			{
				Log.Warning(ex, "R188607 My Atelier Group23/CollectionType187 count failed userNum={UserNum}", userNum);
				return 0;
			}
		}

		private static ushort ReadUInt16LE(byte[] packet, int offset)
		{
			return (ushort)(packet[offset] | (packet[offset + 1] << 8));
		}

		private static int ReadInt32LE(byte[] packet, int offset)
		{
			return packet[offset] | (packet[offset + 1] << 8)
				| (packet[offset + 2] << 16) | (packet[offset + 3] << 24);
		}
	}
}
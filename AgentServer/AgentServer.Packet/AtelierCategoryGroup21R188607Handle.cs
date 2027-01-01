using System;
using AgentServer;
using AgentServer.Network.Connections;
using AgentServer.Packet.Send;
using MySql.Data.MySqlClient;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 Atelier Collection Category Group21 refresh (ItemCollection raw2169 / inner2).
	/// Client resource maps CollectionGroup 21 to CollectionType/fdType 175.
	/// Keep this separate from My Atelier Group23 -> CollectionType187.
	/// </summary>
	public static class AtelierCategoryGroup21R188607Handle
	{
		private const ushort RawOuterOpcode = 2169;
		private const int RequestInner = 2;
		private const int CollectionGroup = 21;
		private const int CollectionType = 175;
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
			if (!TryCountOwnedCollectionType(userNum, CollectionType, out int collectionNumCount))
			{
				// Invalid account identity or DB failure is not a legitimate empty collection.
				// Withhold ACK5 instead of returning a false status-zero result.
				Log.Warning(
					"R188607 Atelier Category Group21 read response withheld connectionId={ConnectionId} session={Session} userNum={UserNum} collectionGroup=21 mappedCollectionType=175 ackSent=false reason=collection_count_query_failed",
					client.ConnectionId, client.session, userNum);
				return true;
			}

			// Client inner5 parser reads status:Int32 then value:Int32.
			// Reuse the existing status=0/value ItemCollection ACK serializer.
			client.SendAsync(new PackedItemCollectionValueAck(collectionNumCount, last));
			Log.Information(
				"R188607 Atelier Category Group21 refresh connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=2169 logical=2177 inner=2 collectionGroup=21 mappedCollectionType=175 ownedCollectionIdCount={OwnedCollectionIdCount} ackInner=5 ackStatus=0 ackQueued=true dataSource=essenitem_collectionrenewal_itemlist.fdID",
				client.ConnectionId, client.session, userNum, collectionNumCount);
			return true;
		}

		private static bool TryCountOwnedCollectionType(int userNum, int collectionType, out int collectionNumCount)
		{
			collectionNumCount = 0;
			if (userNum <= 0)
			{
				return false;
			}

			try
			{
				using (MySqlConnection connection = new MySqlConnection(Conf.Connstr))
				{
					connection.Open();
					using (MySqlCommand command = new MySqlCommand(
						"SELECT COUNT(DISTINCT i.fdID) FROM essenitem_collectionrenewal_itemlist i INNER JOIN tblavataruser u ON u.fdItemDescNum = i.fdItemNum WHERE u.fdUserNum = @u AND i.fdType = @t AND i.fdUse = 1",
						connection))
					{
						command.Parameters.AddWithValue("@u", userNum);
						command.Parameters.AddWithValue("@t", collectionType);
						object value = command.ExecuteScalar();
						collectionNumCount = value == null || value == DBNull.Value ? 0 : Convert.ToInt32(value);
						return true;
					}
				}
			}
			catch (Exception ex)
			{
				Log.Warning(ex, "R188607 Atelier Category Group21/CollectionType175 count failed userNum={UserNum}", userNum);
				return false;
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
using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607-only Stock Exchange wire-contract adapter.
	/// Native request selectors and field widths are confirmed, but the persistence and
	/// transaction contract is not. This adapter validates and records requests fail-closed;
	/// it deliberately does not mutate inventory, currency, listings, or send fabricated ACKs.
	/// </summary>
	public static class StockExchangeR188607Handle
	{
		private const ushort OuterWireOpcode = 2168;
		private const int SearchFixedBodyBytes = 14;
		private const int MaximumSearchBytes = 0xFF36;

		public static void HandleProtocol(ClientConnection client, byte[] packet)
		{
			int bodyBytes = GetBodyLength(packet);
			if (!TryHandle(client, packet, bodyBytes))
			{
				return;
			}
		}

		public static bool TryHandle(ClientConnection client, byte[] packet, int bodyBytes)
		{
			if (!IsR188607(client))
			{
				return false;
			}

			if (packet == null || packet.Length < 3 || ReadUInt16LE(packet, 0) != OuterWireOpcode
				|| bodyBytes < 4 || bodyBytes != packet.Length - 3)
			{
				Log.Warning("R188607 StockExchange raw packet rejected connectionId={ConnectionId} session={Session} userNum={UserNum} bodyBytes={BodyBytes} packetBytes={PacketBytes} reason=invalid_outer_frame",
					GetConnectionId(client), GetSession(client), GetUserNum(client), bodyBytes, packet != null ? packet.Length : 0);
				return true;
			}

			uint command = ReadUInt32LE(packet, 2);
			switch (command)
			{
				case 3:
					return HandleSearch(client, packet, bodyBytes);
				case 4:
					return HandleFixedRequest(client, packet, bodyBytes, 12, "ListInfo");
				case 6:
					return HandleFixedRequest(client, packet, bodyBytes, 8, "DetailInfo");
				case 8:
					return HandleFixedRequest(client, packet, bodyBytes, 12, "UserBuyItem");
				case 10:
					return HandleFixedRequest(client, packet, bodyBytes, 16, "UserSellItem");
				case 12:
					return HandleFixedRequest(client, packet, bodyBytes, 4, "UserSellCount");
				case 14:
					return HandleFixedRequest(client, packet, bodyBytes, 4, "UserSellList");
				case 16:
					return HandleFixedRequest(client, packet, bodyBytes, 4, "UserFinishList");
				case 18:
					return HandleFixedRequest(client, packet, bodyBytes, 8, "UserSellCancel");
				case 20:
					return HandleFixedRequest(client, packet, bodyBytes, 12, "UserPointReceive");
				default:
					Log.Warning("R188607 StockExchange request rejected connectionId={ConnectionId} session={Session} userNum={UserNum} command={Command} bodyBytes={BodyBytes} reason=unknown_client_command",
						GetConnectionId(client), GetSession(client), GetUserNum(client), command, bodyBytes);
					return true;
			}
		}

		private static bool HandleSearch(ClientConnection client, byte[] packet, int bodyBytes)
		{
			if (bodyBytes < SearchFixedBodyBytes)
			{
				return Reject(client, 3, bodyBytes, "truncated_search_header");
			}

			uint reserved0 = ReadUInt32LE(packet, 6);
			uint reserved1 = ReadUInt32LE(packet, 10);
			int searchBytes = ReadUInt16LE(packet, 14);
			if (searchBytes > MaximumSearchBytes || bodyBytes != SearchFixedBodyBytes + searchBytes)
			{
				return Reject(client, 3, bodyBytes, "invalid_search_length");
			}

			Log.Warning("R188607 StockExchange request withheld connectionId={ConnectionId} session={Session} userNum={UserNum} operation=Search command=3 reserved0={Reserved0} reserved1={Reserved1} searchBytes={SearchBytes} reason=no_stock_exchange_service",
				GetConnectionId(client), GetSession(client), GetUserNum(client), reserved0, reserved1, searchBytes);
			return true;
		}

		private static bool HandleFixedRequest(ClientConnection client, byte[] packet, int bodyBytes, int expectedBodyBytes, string operation)
		{
			uint command = ReadUInt32LE(packet, 2);
			if (bodyBytes != expectedBodyBytes)
			{
				return Reject(client, command, bodyBytes, "invalid_" + operation + "_body_length");
			}

			string fields = string.Empty;
			switch (command)
			{
				case 4:
					fields = " arg0=" + ReadUInt32LE(packet, 6) + " arg1=" + ReadUInt32LE(packet, 10);
					break;
				case 6:
					fields = " arg0=" + ReadUInt32LE(packet, 6);
					break;
				case 8:
					fields = " listRowKey=" + ReadUInt32LE(packet, 6) + " fdItemNum=" + ReadUInt32LE(packet, 10);
					break;
				case 10:
					fields = " uniqueNumLow32=" + ReadUInt32LE(packet, 6)
						+ " fdItemNum=" + ReadUInt32LE(packet, 10)
						+ " sellingPrice=" + ReadUInt32LE(packet, 14);
					break;
				case 18:
					fields = " piece=" + ReadUInt32LE(packet, 6);
					break;
				case 20:
					fields = " piece=" + ReadUInt32LE(packet, 6) + " index=" + ReadUInt32LE(packet, 10);
					break;
			}

			Log.Warning("R188607 StockExchange request withheld connectionId={ConnectionId} session={Session} userNum={UserNum} operation={Operation} command={Command} bodyBytes={BodyBytes}{Fields} reason=no_stock_exchange_service",
				GetConnectionId(client), GetSession(client), GetUserNum(client), operation, command, bodyBytes, fields);
			return true;
		}

		private static bool Reject(ClientConnection client, uint command, int bodyBytes, string reason)
		{
			Log.Warning("R188607 StockExchange request rejected connectionId={ConnectionId} session={Session} userNum={UserNum} command={Command} bodyBytes={BodyBytes} reason={Reason}",
				GetConnectionId(client), GetSession(client), GetUserNum(client), command, bodyBytes, reason);
			return true;
		}

		private static string GetConnectionId(ClientConnection client)
		{
			return client != null ? client.ConnectionId : string.Empty;
		}

		private static int GetSession(ClientConnection client)
		{
			return client != null ? client.session : 0;
		}

		private static bool IsR188607(ClientConnection client)
		{
			return client != null && client.Profile != null
				&& string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase);
		}

		private static int GetUserNum(ClientConnection client)
		{
			return client != null && client.CurrentAccount != null ? client.CurrentAccount.UserNum : 0;
		}

		private static int GetBodyLength(byte[] packet)
		{
			// A decrypted client frame has a 2-byte outer opcode and a trailing sequence byte.
			return packet == null || packet.Length < 3 ? -1 : packet.Length - 3;
		}

		private static ushort ReadUInt16LE(byte[] packet, int offset)
		{
			return (ushort)(packet[offset] | (packet[offset + 1] << 8));
		}

		private static uint ReadUInt32LE(byte[] packet, int offset)
		{
			return (uint)packet[offset]
				| ((uint)packet[offset + 1] << 8)
				| ((uint)packet[offset + 2] << 16)
				| ((uint)packet[offset + 3] << 24);
		}
	}
}

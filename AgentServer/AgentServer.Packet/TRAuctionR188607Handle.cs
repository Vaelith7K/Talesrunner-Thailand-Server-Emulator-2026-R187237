using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 TR Auction nested protocol capture.
	///
	/// The Client uses raw outer opcode 2170 for TR Auction, which collides with
	/// the Server's legacy logical Thank Offering opcode 2170. The R188607
	/// manifest maps legacy Thank Offering raw 2162 -> logical 2170, so only
	/// raw 2170 is intercepted here. The named Client request/ACK command pairs
	/// are known, but GetAuctionInfo / AttendanceResult semantic payload fields
	/// and the authoritative Atelier Auction DB model are not complete.
	/// Capture without ACK until the response contract is fully implemented.
	/// </summary>
	public static class TRAuctionR188607Handle
	{
		public static bool Handles(ushort rawOpcode)
		{
			return rawOpcode == 2170;
		}

		public static bool HandleProtocol(ClientConnection client, byte[] decryptedPacket)
		{
			if (client == null || client.CurrentAccount == null ||
				!string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase) ||
				decryptedPacket == null || decryptedPacket.Length < 2 ||
				!Handles((ushort)(decryptedPacket[0] | (decryptedPacket[1] << 8))))
			{
				return false;
			}

			int packetBytes = decryptedPacket.Length;
			// The decrypted frame ends with the TCP sequence byte; exclude opcode and sequence.
			int bodyBytes = Math.Max(0, packetBytes - 3);
			int command = bodyBytes >= 4
				? decryptedPacket[2] | (decryptedPacket[3] << 8) |
				  (decryptedPacket[4] << 16) | (decryptedPacket[5] << 24)
				: -1;
			int expectedAckCommand = ExpectedAckCommand(command);
			string expectedAckPayloadShape = ExpectedAckPayloadShape(command);
			int knownArgumentBytes = ExpectedArgumentBytes(command);
			int bytesAfterCommand = Math.Max(0, bodyBytes - 4);
			int argument0 = command == 12 && bytesAfterCommand >= 4 ? ReadInt32LE(decryptedPacket, 6) : int.MinValue;
			int biddingPrice = command == 12 && bytesAfterCommand >= 8 ? ReadInt32LE(decryptedPacket, 10) : int.MinValue;
			string hex = BitConverter.ToString(decryptedPacket);
			int lastByte = decryptedPacket[packetBytes - 1];

			Log.Warning(
				"R188607 TR_Auction request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=2170 command={Command} expectedAckCommand={ExpectedAckCommand} expectedAckPayloadShape={ExpectedAckPayloadShape} knownArgumentBytes={KnownArgumentBytes} bytesAfterCommand={BytesAfterCommand} argument0={Argument0} biddingPrice={BiddingPrice} packetBytes={PacketBytes} bodyBytes={BodyBytes} lastByte={LastByte} ackSent=false reason=auction-server-data-contract-pending packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, command, expectedAckCommand, expectedAckPayloadShape, knownArgumentBytes,
				bytesAfterCommand, argument0, biddingPrice, packetBytes, bodyBytes, lastByte, hex);

			// No ACK is emitted here. In particular, GetAuctionInfo (ACK command 5)
			// has conditional and trailing fields whose semantics are not yet backed
			// by the active R188607 DB model. An empty or guessed ACK can corrupt UI state.
			return true;
		}

		private static string ExpectedAckPayloadShape(int requestCommand)
		{
			switch (requestCommand)
			{
				case 4:
					return "status:int32; optional:int64 when status=1|6; state:int32; time:int64";
				case 6:
					return "status:int32; on-success count:int32; rows[count]{type:int32; take:uint8; bid:int32; item:int32; bidCost:int32; minCost:int32; maxCost:int32}";
				case 8:
				case 10:
				case 12:
				case 14:
					return "status:int32";
				default:
					return "unknown";
			}
		}

		private static int ReadInt32LE(byte[] packet, int offset)
		{
			return packet[offset]
				| (packet[offset + 1] << 8)
				| (packet[offset + 2] << 16)
				| (packet[offset + 3] << 24);
		}

		private static int ExpectedAckCommand(int requestCommand)
		{
			switch (requestCommand)
			{
				case 4: return 5;   // GetAuctionInfo
				case 6: return 7;   // AttendanceResult
				case 8: return 9;   // GetRewarded
				case 10: return 11; // Register
				case 12: return 13; // Join
				case 14: return 15; // Unregister
				default: return -1;
			}
		}

		private static int ExpectedArgumentBytes(int requestCommand)
		{
			// The verified Client builders serialize two Int32 args only for Join.
			return requestCommand == 12 ? 8 : 0;
		}
	}
}

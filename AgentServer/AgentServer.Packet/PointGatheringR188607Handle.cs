using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 outer PointGathering protocol capture.
	///
	/// The Client starts the Atelier Mission/PointGathering panel by submitting
	/// raw outer opcode 2184, nested command 0 and one Int32 argument (observed
	/// value 0). Additional Client builders are confirmed for nested commands
	/// 2, 5, 7 and 9. The nested response dispatcher and parser exist in the
	/// Client, but the active R188607 Server has no verified data/ACK model for
	/// this outer protocol. Capture without inventing response rows or rewards.
	/// </summary>
	public static class PointGatheringR188607Handle
	{
		public static bool Handles(ushort rawOpcode)
		{
			return rawOpcode == 2184;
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
			int argumentBytes = Math.Max(0, bodyBytes - 4);
			int expectedArgumentBytes = ExpectedArgumentBytes(command);
			int expectedResponseCommand = ExpectedResponseCommand(command);
			int firstArgument = argumentBytes >= 4
				? decryptedPacket[6] | (decryptedPacket[7] << 8) |
				  (decryptedPacket[8] << 16) | (decryptedPacket[9] << 24)
				: int.MinValue;
			int secondArgument = argumentBytes >= 8
				? decryptedPacket[10] | (decryptedPacket[11] << 8) |
				  (decryptedPacket[12] << 16) | (decryptedPacket[13] << 24)
				: int.MinValue;
			string shape = expectedArgumentBytes < 0
				? "unknown-command-shape"
				: (argumentBytes == expectedArgumentBytes ? "shape-match" : "shape-mismatch");
			string hex = BitConverter.ToString(decryptedPacket);
			int lastByte = decryptedPacket[packetBytes - 1];

			Log.Warning(
				"R188607 PointGathering request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=2184 command={Command} firstArgument={FirstArgument} secondArgument={SecondArgument} argumentBytes={ArgumentBytes} expectedArgumentBytes={ExpectedArgumentBytes} expectedResponseCommand={ExpectedResponseCommand} shape={Shape} packetBytes={PacketBytes} bodyBytes={BodyBytes} lastByte={LastByte} ackSent=false reason=point-gathering-data-contract-pending packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, command, firstArgument, secondArgument, argumentBytes,
				expectedArgumentBytes, expectedResponseCommand, shape, packetBytes, bodyBytes, lastByte, hex);

			// The Client's ACK-1 parser requires a nontrivial list of records and
			// nested item data. Do not send an empty/guessed ACK or mutate PG progress.
			return true;
		}

		private static int ExpectedResponseCommand(int requestCommand)
		{
			// MissionBtn and LotteryBtn both send command 0; the R188607 Client
			// receive dispatcher handles command 1 with the matching user-info parser.
			// Other request builders do not yet have a proven one-to-one ACK mapping.
			return requestCommand == 0 ? 1 : -1;
		}

		private static int ExpectedArgumentBytes(int command)
		{
			switch (command)
			{
				case 0: return 4;
				case 2: return 8;
				case 5: return 8;
				case 7: return 4;
				case 9: return 8;
				default: return -1;
			}
		}
	}
}

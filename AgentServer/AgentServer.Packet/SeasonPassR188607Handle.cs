using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607-only capture for the Atelier New Season Pass GetBtn request.
	///
	/// The Client submits raw outer opcode 1000 with a 7-byte body:
	/// PassKind Int32, fixed byte 3, GroupIndex byte and trailing zero byte.
	/// The Client consumes the reward result on raw outer opcode 1743. That
	/// ACK has a variable row list plus an additional metadata/subrecord block.
	/// Its data source and claim transaction are not established, so capture
	/// before the legacy logical opcode switch and do not invent a response.
	/// </summary>
	public static class SeasonPassR188607Handle
	{
		private const ushort RawOuterOpcode = 1000;
		private const int ExpectedBodyBytes = 7;

		public static bool Handles(ushort rawOpcode)
		{
			return rawOpcode == RawOuterOpcode;
		}

		public static bool HandleProtocol(ClientConnection client, byte[] packet)
		{
			if (client == null || client.CurrentAccount == null || client.Profile == null
				|| !string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase)
				|| packet == null || packet.Length < 2
				|| ReadUInt16LE(packet, 0) != RawOuterOpcode)
			{
				return false;
			}

			// Decrypted frame: 2-byte outer opcode + body + 1-byte sequence.
			int bodyBytes = Math.Max(0, packet.Length - 3);
			int passKind = bodyBytes >= 4 ? ReadInt32LE(packet, 2) : int.MinValue;
			int protocolByte = bodyBytes >= 5 ? packet[6] : -1;
			int groupIndex = bodyBytes >= 6 ? packet[7] : -1;
			int trailingValue = bodyBytes >= 7 ? packet[8] : -1;
			int lastByte = packet.Length >= 3 ? packet[packet.Length - 1] : -1;
			bool shapeMatches = bodyBytes == ExpectedBodyBytes;
			bool constantsMatch = protocolByte == 3 && trailingValue == 0;

			Log.Warning(
				"R188607 NewSeasonPass GetBtn request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=1000 passKind={PassKind} protocolByte={ProtocolByte} groupIndex={GroupIndex} trailingValue={TrailingValue} expectedResponseRaw=1743 bodyBytes={BodyBytes} expectedBodyBytes={ExpectedBodyBytes} shapeMatch={ShapeMatch} constantsMatch={ConstantsMatch} packetBytes={PacketBytes} lastByte={LastByte} ackSent=false reason=season-pass-reward-data-and-transaction-pending packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, passKind, protocolByte, groupIndex, trailingValue,
				bodyBytes, ExpectedBodyBytes, shapeMatches, constantsMatch, packet.Length,
				lastByte, BitConverter.ToString(packet));

			// The Client's raw-1743 parser expects status + 20-byte rows and a
			// separate variable metadata/subrecord block. Do not use the legacy
			// UserInfo ACK or the logical-1743 TX mapping (raw 1653) as a substitute.
			return true;
		}

		private static ushort ReadUInt16LE(byte[] packet, int offset)
		{
			return (ushort)(packet[offset] | (packet[offset + 1] << 8));
		}

		private static int ReadInt32LE(byte[] packet, int offset)
		{
			return packet[offset]
				| (packet[offset + 1] << 8)
				| (packet[offset + 2] << 16)
				| (packet[offset + 3] << 24);
		}
	}
}

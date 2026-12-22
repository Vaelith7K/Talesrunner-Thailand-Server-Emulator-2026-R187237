using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 Type47 Mission row GetBtn / AllGetBtn raw-370 safety capture.
	/// The Client sends [missionKind=9, rowKey]. The existing logical-733 reward
	/// path calls a legacy stored procedure, while kind-9 hydration and the R188607
	/// reward/ACK contract remain unverified. This guard is capture-only.
	/// </summary>
	public static class Type47MissionRowClaimR188607Handle
	{
		private const ushort RawOuterOpcode = 370;
		private const int MissionKind = 9;
		private const int ExpectedBodyBytes = 8;

		public static bool Handles(ushort rawOpcode, byte[] packet)
		{
			return rawOpcode == RawOuterOpcode && packet != null && packet.Length >= 6
				&& ReadUInt16LE(packet, 0) == RawOuterOpcode
				&& ReadInt32LE(packet, 2) == MissionKind;
		}

		public static bool HandleProtocol(ClientConnection client, byte[] packet)
		{
			if (client == null || client.CurrentAccount == null || client.Profile == null
				|| !string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase)
				|| packet == null || packet.Length < 6
				|| ReadUInt16LE(packet, 0) != RawOuterOpcode
				|| ReadInt32LE(packet, 2) != MissionKind)
			{
				return false;
			}

			// Decrypted frame: outer UInt16 + two Int32 body fields + sequence byte.
			int bodyBytes = Math.Max(0, packet.Length - 3);
			int rowKey = bodyBytes >= ExpectedBodyBytes ? ReadInt32LE(packet, 6) : int.MinValue;
			bool shapeMatches = bodyBytes == ExpectedBodyBytes;
			int lastByte = packet[packet.Length - 1];
			Log.Warning(
				"R188607 Type47 Mission row claim captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=370 missionKind=9 rowKey={RowKey} candidateRawSuccessAck=629 candidateRawFailureAck=66 bodyBytes={BodyBytes} expectedBodyBytes={ExpectedBodyBytes} shapeMatch={ShapeMatch} lastByte={LastByte} ackSent=false dbMutation=false reason=mission-row-claim-contract-pending packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, rowKey, bodyBytes,
				ExpectedBodyBytes, shapeMatches, lastByte, BitConverter.ToString(packet));

			// Do not let kind-9 raw370 enter logical733 / Mission.Handle_MissionGiveReward.
			// raw66/raw629 parser and transaction contracts are still unproven.
			return true;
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
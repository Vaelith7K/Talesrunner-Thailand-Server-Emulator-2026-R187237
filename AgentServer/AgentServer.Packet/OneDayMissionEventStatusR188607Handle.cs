using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 OneDayMission Event Status raw1123 selector-6 capture guard.
	/// The Client sends raw1123 with one Int32 value 6. The response parser for
	/// raw756 has a typed record and a special type-6 UI branch, but authoritative
	/// response values and their Server source are not established. Do not let
	/// the legacy group-plus-zero placeholder become a synthetic type-6 success.
	/// </summary>
	public static class OneDayMissionEventStatusR188607Handle
	{
		private const ushort RawOuterOpcode = 1123;
		private const int ClientSelector = 6;
		private const int ExpectedPacketBytes = 7; // outer UInt16 + selector Int32 + frame sequence byte

		public static bool Handles(ushort rawOpcode, byte[] packet)
		{
			return rawOpcode == RawOuterOpcode
				&& packet != null
				&& packet.Length >= 6
				&& ReadUInt16LE(packet, 0) == RawOuterOpcode
				&& ReadInt32LE(packet, 2) == ClientSelector;
		}

		public static bool HandleProtocol(ClientConnection client, byte[] packet)
		{
			if (client == null || client.CurrentAccount == null || client.Profile == null
				|| !string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase)
				|| packet == null || packet.Length < 6
				|| ReadUInt16LE(packet, 0) != RawOuterOpcode
				|| ReadInt32LE(packet, 2) != ClientSelector)
			{
				return false;
			}

			bool exactFrame = packet.Length == ExpectedPacketBytes;
			int sequenceByte = exactFrame ? packet[packet.Length - 1] : -1;
			Log.Warning(
				"R188607 OneDayMission Event Status request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=1123 selector=6 packetBytes={PacketBytes} expectedPacketBytes={ExpectedPacketBytes} sequenceByte={SequenceByte} expectedAckRaw=756 expectedFailedAckRaw=1625 ackSent=false dbLookup=false reason=event-mission-status-response-values-unproven clientAckSchema=type:Int32,value:Int32,flag:Byte,valueA:Int64,valueB:Int64,stringLength:UInt16,stringBytes;type6HasSpecialUiBranch packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, packet.Length,
				ExpectedPacketBytes, sequenceByte, BitConverter.ToString(packet));

			// Keep raw1123/selector6 away from UnknownHandle.Handle_FF5602, whose
			// legacy serializer echoes 6 as ACK type and fills all remaining fields with zero.
			// The Client accepts type6 and can enter a special UI branch; do not synthesize it.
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
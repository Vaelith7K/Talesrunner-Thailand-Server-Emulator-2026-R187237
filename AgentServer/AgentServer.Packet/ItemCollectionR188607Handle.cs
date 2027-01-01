using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607-only capture for the 2025 Atelier My Atelier individual reward action.
	///
	/// The Client sends raw ItemCollection opcode 2169, nested command 6, two Int32
	/// arguments and a byte flag. The Client response parser has a distinct nested
	/// command 7 EVENT_REWARD_ACK contract (status, count, repeated Int32 pairs).
	/// The active DB transaction/source for these individual Atelier rewards is not
	/// established, so consume this request before the legacy theme-value fallback
	/// can emit an incompatible ACK.
	/// </summary>
	public static class ItemCollectionR188607Handle
	{
		private const ushort RawOuterOpcode = 2169;
		private const int ClaimRequestCommand = 6;
		private const int ExpectedBodyBytes = 13; // command + arg0 + arg1 + flag

		public static bool Handles(ushort rawOpcode, byte[] packet)
		{
			return rawOpcode == RawOuterOpcode
				&& packet != null
				&& packet.Length >= 6
				&& ReadInt32LE(packet, 2) == ClaimRequestCommand;
		}

		public static bool HandleProtocol(ClientConnection client, byte[] packet)
		{
			if (client == null || client.CurrentAccount == null || client.Profile == null
				|| !string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase)
				|| packet == null || packet.Length < 6
				|| ReadUInt16LE(packet, 0) != RawOuterOpcode
				|| ReadInt32LE(packet, 2) != ClaimRequestCommand)
			{
				return false;
			}

			// Decrypted frame: 2-byte outer opcode + command body + trailing sequence byte.
			int bodyBytes = Math.Max(0, packet.Length - 3);
			bool shapeMatches = bodyBytes == ExpectedBodyBytes;
			int arg0 = bodyBytes >= 8 ? ReadInt32LE(packet, 6) : int.MinValue;
			int arg1 = bodyBytes >= 12 ? ReadInt32LE(packet, 10) : int.MinValue;
			int flag = bodyBytes >= 13 ? packet[14] : -1;
			int lastByte = packet[packet.Length - 1];

			Log.Warning(
				"R188607 ItemCollection MyAtelier reward request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawOuter=2169 logical=2177 command=6 expectedAckCommand=7 arg0={Arg0} arg1={Arg1} flag={Flag} bodyBytes={BodyBytes} expectedBodyBytes={ExpectedBodyBytes} shapeMatch={ShapeMatch} lastByte={LastByte} ackSent=false reason=myatelier_individual_reward_db_contract_pending packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, arg0, arg1, flag, bodyBytes, ExpectedBodyBytes,
				shapeMatches, lastByte, BitConverter.ToString(packet));

			// Do not let command 6 fall through to the generic nonzero-theme branch:
			// that branch emits ItemCollection ACK command 5, while this Client action
			// consumes EVENT_REWARD_ACK command 7 with status/count/reward-pair records.
			// No guessed reward grant, DB mutation or ACK is performed here.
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

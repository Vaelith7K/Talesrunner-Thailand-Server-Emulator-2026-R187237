using System;
using AgentServer.Network.Connections;
using Serilog;

namespace AgentServer.Packet
{
	/// <summary>
	/// R188607 EventChannelRenewal first-pass request capture.
	///
	/// The seven Client wire request IDs and their paired ACK IDs are known, but the
	/// request/response payload contracts have not yet been verified in the checked-in
	/// Client trace. This handler deliberately records and consumes requests without
	/// fabricating ACK bodies or mutating persistent state.
	/// </summary>
	public static class EventChannelRenewalR188607Handle
	{
		public static bool Handles(ushort rawOpcode)
		{
			switch (rawOpcode)
			{
				case 726:   // USE_EVENT_PERIOD_POINT_REQ -> ACK 2036
				case 799:   // SCHEDULE_REWARD_GET_USER_INFO_REQ -> ACK 1007
				case 1070:  // USE_DAY_PERIOD_POINT_REQ -> ACK 450
				case 1227:  // GET_TEAM_LUCKYBAG_REQ -> ACK 1237
				case 1579:  // SCHEDULE_REWARD_RECEIVE_REWARD_REQ -> ACK 927
				case 1797:  // GET_TEAM_LUCKYBAG_MATERIAL_REQ -> ACK 748
				case 1811:  // GET_USER_POINT_REQ -> ACK 1277
					return true;
				default:
					return false;
			}
		}

		public static bool Handle(ClientConnection client, ushort rawOpcode, byte[] decryptedPacket, byte last)
		{
			if (client == null || client.CurrentAccount == null ||
				!string.Equals(client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase) ||
				!Handles(rawOpcode))
			{
				return false;
			}

			int packetBytes = decryptedPacket != null ? decryptedPacket.Length : 0;
			// The decrypted frame ends with the TCP sequence byte; exclude opcode and sequence.
			int bodyBytes = Math.Max(0, packetBytes - 3);
			string hex = decryptedPacket == null ? string.Empty : BitConverter.ToString(decryptedPacket);
			ushort expectedAck = ExpectedAck(rawOpcode);

			Log.Warning(
				"R188607 EventChannelRenewal request captured connectionId={ConnectionId} session={Session} userNum={UserNum} rawReq={RawReq} expectedRawAck={ExpectedAck} packetBytes={PacketBytes} bodyBytes={BodyBytes} lastByte={LastByte} ackSent=false reason=payload-contract-pending packet={PacketHex}",
				client.ConnectionId, client.session, client.CurrentAccount.UserNum, rawOpcode, expectedAck, packetBytes, bodyBytes, last, hex);

			// Persist a bounded request sample to the R188607 daily diagnostics file.
			// The existing Serilog warning is separate from this durable low-volume sink.
			int capturedBytes = Math.Min(packetBytes, 256);
			string capturedHex = capturedBytes > 0
				? BitConverter.ToString(decryptedPacket, 0, capturedBytes)
				: string.Empty;
			R188607DiagnosticLog.Write("EVENT_CHANNEL_RENEWAL_CAPTURED",
				string.Format("connection={0} session={1} userNum={2} rawReq={3} expectedRawAck={4} packetBytes={5} bodyBytes={6} lastByte={7} capturedBytes={8} truncated={9} ackSent=false reason=payload-contract-pending packet={10}",
					client.ConnectionId, client.session, client.CurrentAccount.UserNum, rawOpcode, expectedAck,
					packetBytes, bodyBytes, last, capturedBytes, packetBytes > capturedBytes, capturedHex));

			// Intentionally no ACK: ACK opcode identity alone is not enough to construct
			// a Client-acceptable body. The next Client test can now prove the request
			// reaches this route without risking a guessed serializer or DB mutation.
			return true;
		}

		private static ushort ExpectedAck(ushort rawOpcode)
		{
			switch (rawOpcode)
			{
				case 726: return 2036;
				case 799: return 1007;
				case 1070: return 450;
				case 1227: return 1237;
				case 1579: return 927;
				case 1797: return 748;
				case 1811: return 1277;
				default: return 0;
			}
		}
	}
}

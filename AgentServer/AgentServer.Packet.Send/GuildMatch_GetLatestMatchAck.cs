using System.Collections.Generic;
using AgentServer.Structuring.Guild;
using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// R187237 uses raw ACK 1797; R188607 uses raw ACK 420 for eServer_GUILDMATCH_GET_LATEST_MATCH_ACK.
	/// This opcode is not present in the current legacy logical opcode table, so
	/// callers must send this packet through ClientConnection.SendAsyncRaw().
	/// </summary>
	public sealed class GuildMatch_GetLatestMatchAck : NetPacket
	{
		private const ushort R187237ClientWireOpcode = 1797;

		public GuildMatch_GetLatestMatchAck(short matchType, IReadOnlyList<GuildLastMatchInfo> matches, byte last)
		{
			_ = last;
			ushort ackOpcode = string.Equals(global::AgentServer.Conf.ClientProfileId, "R188607", System.StringComparison.OrdinalIgnoreCase) ? (ushort)420 : R187237ClientWireOpcode;
				ns.Write(ackOpcode);
			ns.Write(matchType);
			ns.Write(matches != null ? matches.Count : 0);

			if (matches == null)
			{
				return;
			}

			foreach (GuildLastMatchInfo match in matches)
			{
				ns.WriteAnsiFixed_intSize(match.opponentName ?? string.Empty);
				ns.Write((byte)(match.result ? 1 : 0));
				ns.Write(match.datetime);

				// The R187237 client reads two additional Int32 fields for matchType 3.
				// Its parser initializes these fields to 0 and -1 before the conditional reads.
				// The current DB result model exposes no source columns for them, so preserve
				// those Client defaults rather than fabricate match-specific values.
				if (matchType == 3)
				{
					ns.Write(0);
					ns.Write(-1);
				}
			}
		}
	}
}

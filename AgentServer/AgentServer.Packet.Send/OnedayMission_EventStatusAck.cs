using AgentServer.Structuring.Opcode;
using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// Wire 1985. The server used to answer this request with the FAILED reply, so the
	/// event mission panel stayed empty. Layout not measured yet: send a padded tail and
	/// read Overpop or RemainSize from the client log.
	/// </summary>
	public sealed class OnedayMission_EventStatusAck : NetPacket
	{
		public OnedayMission_EventStatusAck(int group, byte last)
		{
			ns.WriteOP(Opcodes.eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK);
			// Existing provisional body: echoed Int32 group + 23 zero bytes (27 body bytes).
			// Keep this padding explicitly untyped until the R188607 Client parser is traced.
			ns.Write(group);
			ns.Fill(23);
			_ = last;
		}
	}
}

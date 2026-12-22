using AgentServer.Structuring.Opcode;
using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// R188607 logical ACK 1395 maps to raw wire opcode 756 in R188607OpcodeTable.
	/// The payload below is still provisional: the Client parser/body contract has not
	/// been measured. The 23 zero bytes are retained padding, not named ACK fields.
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

using AgentServer.Structuring.Opcode;
using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	/// <summary>
	/// Logical ACK 1395 maps to raw wire opcode 756 in the R188607 profile table.
	/// R188607 Client parser schema is: type:Int32, value:Int32, flag:Byte,
	/// valueA:Int64, valueB:Int64, stringLength:UInt16, stringBytes.
	/// The current group+23-zero body is exactly the 27-byte fixed minimum (empty string),
	/// but its values are not an established Event Status response contract. In particular,
	/// echoing selector 6 as type 6 enters a Client special UI branch; the R188607 raw request
	/// is intercepted before this legacy serializer is reached.
	/// </summary>
	public sealed class OnedayMission_EventStatusAck : NetPacket
	{
		public OnedayMission_EventStatusAck(int group, byte last)
		{
			ns.WriteOP(Opcodes.eServer_ONEDAY_MISSION_GET_EVENT_MISSION_STATUS_ACK);
			// Wire-compatible fixed prefix only: type/value/flag/valueA/valueB/stringLength.
			// The 23 zero bytes encode value=0, flag=false, both Int64=0 and empty string.
			// Do not treat this legacy placeholder as authoritative R188607 Event Status data.
			ns.Write(group);
			ns.Fill(23);
			_ = last;
		}
	}
}

using System;
using AgentServer.Structuring.Opcode;
using LocalCommons.Network;
using LocalCommons.Utilities;

namespace AgentServer.Packet.Send
{
	public sealed class CompetitionEvent_NextGameInfo : NetPacket
	{

		/// <summary>
		/// R188607 success body. Client parser 0x14079D9D0 requires result=0,
		/// then 2/1/1 status bytes, followed by the 0x140762200 schedule structure.
		/// Empty ancillary lists are intentional; the two timestamps are consumed
		/// directly into the ScheduleInfo manager's +0x9708/+0x9710 fields.
		/// </summary>
		public CompetitionEvent_NextGameInfo(byte last, DateTime scheduleStart, DateTime scheduleEnd)
		{
			ns.WriteOP(Opcodes.eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK);
			ns.Write(0);                 // result: success
			ns.Write((short)0);          // reserved/status
			ns.Write((byte)0);           // reserved/status
			ns.Write((byte)0);           // reserved/status
			ns.Write(0);                 // schedule header field 1
			ns.Write(0);                 // schedule header field 2
			ns.Write(0);                 // schedule record count
			ns.Write(Utility.ConvertToTimestamp(scheduleStart));
			ns.Write(Utility.ConvertToTimestamp(scheduleEnd));
			ns.WriteAnsiFixed_intSize(string.Empty);
			ns.Write(0);
			ns.WriteAnsiFixed_intSize(string.Empty);
			ns.Write((byte)0);
			ns.Write(0);                 // nested list count
			_ = last;
		}

		public CompetitionEvent_NextGameInfo(byte last)
		{
			ns.WriteOP(Opcodes.eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK);
			ns.Write(1);
			ns.Write(8);
			ns.Write(56);
			ns.Write(0);
			ns.Write(1);
			ns.Write(0);
			ns.Write((byte)0);
			ns.Write(Utility.ConvertToTimestamp(DateTime.Today));
			ns.Write(Utility.ConvertToTimestamp(DateTime.Today.AddHours(24.0)));
			ns.Write((short)1);
			ns.Write(48);
			ns.Write(0L);
			_ = last;
		}
	}
}

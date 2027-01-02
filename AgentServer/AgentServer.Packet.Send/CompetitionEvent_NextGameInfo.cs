using System;
using AgentServer.Structuring.Opcode;
using LocalCommons.Network;
using LocalCommons.Utilities;

namespace AgentServer.Packet.Send
{
	public sealed class CompetitionEvent_NextGameInfo : NetPacket
	{

		/// <summary>
		/// R188607 raw381 body. The dispatcher calls parser 0x140762200 directly;
		/// there is no result/status preamble. It reads two Int32 header fields,
		/// an Int32 row count, then the two Int64 ScheduleInfo bounds.
		/// Empty ancillary lists are intentional; the timestamps populate manager
		/// offsets +0x9708/+0x9710 consumed by the Atelier ScheduleInfo renderer.
		/// </summary>
		public CompetitionEvent_NextGameInfo(byte last, DateTime scheduleStart, DateTime scheduleEnd)
			: this(last, 0, scheduleStart, scheduleEnd)
		{
		}

		/// <summary>
		/// R188607 per-stage consumer uses the first raw381 DWORD to select the
		/// matching row ID from the raw2117 Schedule list. Caller supplies the ID
		/// from the same Schedule source used by SEASON_CHANNEL_SCHEDULE_ACK.
		/// </summary>
		public CompetitionEvent_NextGameInfo(byte last, int scheduleRowId, DateTime scheduleStart, DateTime scheduleEnd)
		{
			ns.WriteOP(Opcodes.eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK);
			ns.Write(scheduleRowId);     // must match raw2117 row ID at Client row+0x60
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

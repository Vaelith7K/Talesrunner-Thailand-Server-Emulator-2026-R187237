using AgentServer.Holders;
using AgentServer.Structuring;
using AgentServer.Structuring.Opcode;
using LocalCommons.Network;

namespace AgentServer.Packet.Send
{
	public sealed class CollectionMissionInfo_ACK : NetPacket
	{
		public CollectionMissionInfo_ACK(Account account, int type, byte last)
		{
			ns.WriteOP(Opcodes.eServer_COLLECTION_MISSION_GET_USER_MISSION_ACK);
			ns.Write(type);
			if (MissionHolder.CollectionMissionInfo.TryGetValue(type, out var value))
			{
				ns.Write(value.Count);
				foreach (int item in value)
				{
					ns.Write(type);
					ns.Write(item);
					int challengeState = 0;
					if (account != null && account.Mission.MissionInfo.TryGetValue(item, out var userMission))
					{
						challengeState = userMission.challengeState;
					}
					ns.Write(challengeState);
				}
			}
			else
			{
				ns.Write(0);
			}
			_ = last;
		}
	}
}
